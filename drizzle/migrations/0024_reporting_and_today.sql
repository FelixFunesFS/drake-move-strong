CREATE TABLE public.membership_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  membership_id uuid NOT NULL REFERENCES public.memberships(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  environment text NOT NULL CHECK (environment IN ('sandbox', 'live')),
  event text NOT NULL CHECK (event IN ('started', 'plan_changed', 'cancelled', 'past_due', 'recovered')),
  from_plan_id uuid,
  to_plan_id uuid,
  recurring_delta_cents integer NOT NULL DEFAULT 0,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_membership_events_env_time ON public.membership_events (environment, occurred_at);
CREATE INDEX idx_membership_events_membership ON public.membership_events (membership_id);
CREATE INDEX idx_membership_events_user ON public.membership_events (user_id);
REVOKE ALL ON public.membership_events FROM anon, authenticated;
GRANT SELECT ON public.membership_events TO authenticated;
GRANT ALL ON public.membership_events TO service_role;
ALTER TABLE public.membership_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read membership history" ON public.membership_events FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE FUNCTION public.log_membership_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_new_price integer; v_old_price integer; v_recurring boolean; v_live_new boolean; v_live_old boolean := false;
BEGIN
  IF NEW.environment IS NULL OR NEW.stripe_subscription_id IS NULL THEN RETURN NEW; END IF;
  SELECT round(price * 100)::integer, billing_interval = 'four_week' INTO v_new_price, v_recurring FROM public.membership_plans WHERE id = NEW.plan_id;
  IF NOT COALESCE(v_recurring, false) THEN RETURN NEW; END IF;
  v_live_new := NEW.status IN ('active', 'past_due', 'paused');
  IF TG_OP = 'UPDATE' THEN
    v_live_old := OLD.status IN ('active', 'past_due', 'paused');
    SELECT round(price * 100)::integer INTO v_old_price FROM public.membership_plans WHERE id = OLD.plan_id;
  END IF;
  IF v_live_new AND NOT v_live_old THEN
    INSERT INTO public.membership_events (membership_id, user_id, environment, event, to_plan_id, recurring_delta_cents) VALUES (NEW.id, NEW.user_id, NEW.environment, 'started', NEW.plan_id, v_new_price);
  ELSIF v_live_old AND NOT v_live_new THEN
    INSERT INTO public.membership_events (membership_id, user_id, environment, event, from_plan_id, recurring_delta_cents) VALUES (NEW.id, NEW.user_id, NEW.environment, 'cancelled', OLD.plan_id, -COALESCE(v_old_price, 0));
  ELSIF v_live_new AND TG_OP = 'UPDATE' AND NEW.plan_id <> OLD.plan_id THEN
    INSERT INTO public.membership_events (membership_id, user_id, environment, event, from_plan_id, to_plan_id, recurring_delta_cents) VALUES (NEW.id, NEW.user_id, NEW.environment, 'plan_changed', OLD.plan_id, NEW.plan_id, v_new_price - COALESCE(v_old_price, 0));
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.status = 'past_due' AND OLD.status IS DISTINCT FROM 'past_due' THEN
    INSERT INTO public.membership_events (membership_id, user_id, environment, event) VALUES (NEW.id, NEW.user_id, NEW.environment, 'past_due');
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'past_due' AND NEW.status = 'active' THEN
    INSERT INTO public.membership_events (membership_id, user_id, environment, event) VALUES (NEW.id, NEW.user_id, NEW.environment, 'recovered');
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.log_membership_event() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER log_membership_event AFTER INSERT OR UPDATE OF status, plan_id ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.log_membership_event();

INSERT INTO public.membership_events (membership_id, user_id, environment, event, to_plan_id, recurring_delta_cents, occurred_at)
SELECT m.id, m.user_id, m.environment, 'started', m.plan_id, round(p.price * 100)::integer, m.created_at
  FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
 WHERE m.environment IS NOT NULL AND m.stripe_subscription_id IS NOT NULL AND p.billing_interval = 'four_week' AND m.status IN ('active', 'past_due', 'paused', 'cancelled', 'expired');
INSERT INTO public.membership_events (membership_id, user_id, environment, event, from_plan_id, recurring_delta_cents, occurred_at)
SELECT m.id, m.user_id, m.environment, 'cancelled', m.plan_id, -round(p.price * 100)::integer, COALESCE(m.cancelled_at, m.updated_at, now())
  FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
 WHERE m.environment IS NOT NULL AND m.stripe_subscription_id IS NOT NULL AND p.billing_interval = 'four_week' AND m.status IN ('cancelled', 'expired');

-- ---------- Report builders (called only through admin_report) ----------
CREATE FUNCTION public.report_revenue_internal(_env text, _from timestamptz, _to timestamptz)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH tz AS (SELECT timezone AS name FROM public.app_settings WHERE id = 1),
  paid AS (
    SELECT i.*, COALESCE(i.paid_at, i.created_at) AS at FROM public.invoices i
     WHERE i.environment = _env AND i.status = 'paid' AND i.amount_paid > 0 AND COALESCE(i.paid_at, i.created_at) >= _from AND COALESCE(i.paid_at, i.created_at) < _to),
  ev AS (SELECT * FROM public.membership_events e WHERE e.environment = _env AND e.occurred_at >= _from AND e.occurred_at < _to)
  SELECT jsonb_build_object(
    'collected_cents', (SELECT COALESCE(sum(amount_paid), 0) FROM paid),
    'refunded_cents', (SELECT COALESCE(sum(refunded_amount), 0) FROM paid),
    'payments_count', (SELECT count(*) FROM paid),
    'outstanding_cents', (SELECT COALESCE(sum(amount_due - amount_paid), 0) FROM public.invoices WHERE environment = _env AND status = 'open' AND amount_due > amount_paid),
    'open_invoices', (SELECT count(*) FROM public.invoices WHERE environment = _env AND status = 'open' AND amount_due > amount_paid),
    'failed_payments', (SELECT count(*) FROM ev WHERE event = 'past_due'),
    'recovered_payments', (SELECT count(*) FROM ev WHERE event = 'recovered'),
    'recurring_now_cents', (SELECT COALESCE(sum(round(p.price * 100)), 0) FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
                             WHERE m.environment = _env AND p.billing_interval = 'four_week' AND m.stripe_subscription_id IS NOT NULL AND m.status IN ('active', 'past_due', 'paused')),
    'new_cents', (SELECT COALESCE(sum(recurring_delta_cents), 0) FROM ev WHERE event = 'started'),
    'expansion_cents', (SELECT COALESCE(sum(recurring_delta_cents), 0) FROM ev WHERE event = 'plan_changed' AND recurring_delta_cents > 0),
    'contraction_cents', (SELECT COALESCE(sum(-recurring_delta_cents), 0) FROM ev WHERE event = 'plan_changed' AND recurring_delta_cents < 0),
    'churned_cents', (SELECT COALESCE(sum(-recurring_delta_cents), 0) FROM ev WHERE event = 'cancelled'),
    'by_week', COALESCE((SELECT jsonb_agg(to_jsonb(w) ORDER BY w.week) FROM (
        SELECT date_trunc('week', paid.at AT TIME ZONE (SELECT name FROM tz))::date AS week, sum(amount_paid) AS collected_cents, sum(refunded_amount) AS refunded_cents, count(*) AS payments
          FROM paid GROUP BY 1) w), '[]'::jsonb),
    'payments', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.paid_at DESC) FROM (
        SELECT paid.at AS paid_at, trim(COALESCE(pr.first_name, '') || ' ' || COALESCE(pr.last_name, '')) AS member, pr.email, COALESCE(paid.description, 'Payment') AS description,
               paid.amount_paid AS amount_cents, paid.refunded_amount AS refunded_cents
          FROM paid JOIN public.profiles pr ON pr.id = paid.user_id ORDER BY paid.at DESC LIMIT 1000) x), '[]'::jsonb));
$$;

CREATE FUNCTION public.report_memberships_internal(_env text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH tz AS (SELECT timezone AS name FROM public.app_settings WHERE id = 1),
  rec AS (
    SELECT m.*, p.name AS plan_name, round(p.price * 100)::integer AS price_cents,
           EXISTS (SELECT 1 FROM public.membership_holds h WHERE h.membership_id = m.id AND h.status = 'approved' AND now() >= h.starts_at AND now() < h.ends_at) AS on_hold
      FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
     WHERE m.environment = _env AND p.billing_interval = 'four_week' AND m.stripe_subscription_id IS NOT NULL),
  weeks AS (SELECT generate_series(date_trunc('week', now() AT TIME ZONE (SELECT name FROM tz))::date - 77, date_trunc('week', now() AT TIME ZONE (SELECT name FROM tz))::date, interval '7 days')::date AS week)
  SELECT jsonb_build_object(
    'active', (SELECT count(*) FROM rec WHERE status = 'active' AND NOT on_hold),
    'past_due', (SELECT count(*) FROM rec WHERE status = 'past_due'),
    'on_hold', (SELECT count(*) FROM rec WHERE status IN ('active', 'paused') AND (on_hold OR status = 'paused')),
    'ending', (SELECT count(*) FROM rec WHERE status IN ('active', 'past_due') AND COALESCE(cancel_at_period_end, false)),
    'cancelled_30d', (SELECT count(*) FROM rec WHERE status IN ('cancelled', 'expired') AND COALESCE(cancelled_at, updated_at) > now() - interval '30 days'),
    'intro_active', (SELECT count(*) FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id WHERE m.environment = _env AND p.billing_price_key = 'drake_intro_free' AND m.status = 'active'),
    'pack_holders', (SELECT count(DISTINCT cp.user_id) FROM public.credit_packs cp WHERE cp.environment = _env AND cp.expires_at > now() AND (SELECT COALESCE(sum(l.delta), 0) FROM public.credit_ledger l WHERE l.pack_id = cp.id) > 0),
    'by_plan', COALESCE((SELECT jsonb_agg(to_jsonb(b) ORDER BY b.recurring_cents DESC) FROM (
        SELECT plan_name AS plan, count(*) FILTER (WHERE status = 'active') AS active, count(*) FILTER (WHERE status = 'past_due') AS past_due,
               count(*) FILTER (WHERE on_hold OR status = 'paused') AS on_hold, COALESCE(sum(price_cents) FILTER (WHERE status IN ('active', 'past_due', 'paused')), 0) AS recurring_cents
          FROM rec WHERE status IN ('active', 'past_due', 'paused') GROUP BY plan_name) b), '[]'::jsonb),
    'growth', (SELECT jsonb_agg(to_jsonb(g) ORDER BY g.week) FROM (
        SELECT w.week,
               (SELECT count(*) FROM public.membership_events e WHERE e.environment = _env AND e.event = 'started' AND (e.occurred_at AT TIME ZONE (SELECT name FROM tz))::date >= w.week AND (e.occurred_at AT TIME ZONE (SELECT name FROM tz))::date < w.week + 7) AS started,
               (SELECT count(*) FROM public.membership_events e WHERE e.environment = _env AND e.event = 'cancelled' AND (e.occurred_at AT TIME ZONE (SELECT name FROM tz))::date >= w.week AND (e.occurred_at AT TIME ZONE (SELECT name FROM tz))::date < w.week + 7) AS cancelled
          FROM weeks w) g),
    'members', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.member) FROM (
        SELECT trim(COALESCE(pr.first_name, '') || ' ' || COALESCE(pr.last_name, '')) AS member, pr.email, rec.plan_name AS plan,
               CASE WHEN rec.on_hold THEN 'on hold' WHEN COALESCE(rec.cancel_at_period_end, false) THEN 'ending' ELSE rec.status::text END AS status,
               rec.created_at AS since, rec.billing_period_end AS renews
          FROM rec JOIN public.profiles pr ON pr.id = rec.user_id WHERE rec.status IN ('active', 'past_due', 'paused') LIMIT 2000) x), '[]'::jsonb));
$$;

CREATE FUNCTION public.report_intro_funnel_internal(_env text, _from timestamptz, _to timestamptz)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH cohort AS (
    SELECT pr.id, COALESCE(NULLIF(lower(a.utm_source), ''), 'direct') AS source,
           EXISTS (SELECT 1 FROM public.credit_ledger l WHERE l.user_id = pr.id AND l.environment = _env AND l.reason = 'Intro experience') AS intro,
           (SELECT count(*) FROM public.bookings b WHERE b.user_id = pr.id AND b.environment = _env AND (b.checked_in OR b.status = 'completed')) AS attended,
           EXISTS (SELECT 1 FROM public.membership_events e WHERE e.user_id = pr.id AND e.environment = _env AND e.event = 'started') AS paid
      FROM public.profiles pr LEFT JOIN public.signup_attribution a ON a.user_id = pr.id
     WHERE pr.created_at >= _from AND pr.created_at < _to
       AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = pr.id AND r.role IN ('admin', 'coach', 'front_desk'))),
  src AS (
    SELECT source, count(*) AS signups, count(*) FILTER (WHERE intro) AS intro, count(*) FILTER (WHERE intro AND attended >= 1) AS class1,
           count(*) FILTER (WHERE intro AND attended >= 2) AS class2, count(*) FILTER (WHERE intro AND paid) AS paid_from_intro, count(*) FILTER (WHERE paid) AS paid
      FROM cohort GROUP BY source)
  SELECT jsonb_build_object(
    'target_pct', 10,
    'signups', (SELECT COALESCE(sum(signups), 0) FROM src), 'intro', (SELECT COALESCE(sum(intro), 0) FROM src),
    'class1', (SELECT COALESCE(sum(class1), 0) FROM src), 'class2', (SELECT COALESCE(sum(class2), 0) FROM src),
    'paid_from_intro', (SELECT COALESCE(sum(paid_from_intro), 0) FROM src), 'paid', (SELECT COALESCE(sum(paid), 0) FROM src),
    'by_source', COALESCE((SELECT jsonb_agg(to_jsonb(src) ORDER BY src.signups DESC, src.source) FROM src), '[]'::jsonb));
$$;

CREATE FUNCTION public.report_attendance_internal(_env text, _from timestamptz, _to timestamptz)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH cfg AS (SELECT timezone AS tz, late_cancel_hours FROM public.app_settings WHERE id = 1),
  s AS (
    SELECT cs.id, cs.start_time, cs.capacity, COALESCE(NULLIF(trim(cs.instructor_name), ''), 'Unassigned') AS instructor, COALESCE(ct.name, 'Class') AS class_type,
           (cs.start_time AT TIME ZONE (SELECT tz FROM cfg)) AS local_start,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND b.environment = _env AND b.status <> 'cancelled') AS booked,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND b.environment = _env AND (b.checked_in OR b.status = 'completed')) AS attended,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND b.environment = _env AND b.status = 'no_show') AS no_show,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND b.environment = _env AND b.status = 'cancelled'
               AND b.cancelled_at > cs.start_time - make_interval(hours => (SELECT late_cancel_hours FROM cfg))) AS late_cancel
      FROM public.class_schedules cs LEFT JOIN public.classes c ON c.id = cs.class_id LEFT JOIN public.class_types ct ON ct.id = c.class_type_id
     WHERE cs.start_time >= _from AND cs.start_time < LEAST(_to, now()) AND COALESCE(cs.status, 'scheduled') <> 'cancelled'),
  grp AS (
    SELECT 'class_type' AS dim, class_type AS label, 0 AS sort, count(*) AS sessions, sum(capacity) AS capacity, sum(booked) AS booked, sum(attended) AS attended, sum(no_show) AS no_show FROM s GROUP BY class_type
    UNION ALL SELECT 'instructor', instructor, 0, count(*), sum(capacity), sum(booked), sum(attended), sum(no_show) FROM s GROUP BY instructor
    UNION ALL SELECT 'weekday', to_char(local_start, 'FMDay'), extract(isodow FROM local_start)::int, count(*), sum(capacity), sum(booked), sum(attended), sum(no_show) FROM s GROUP BY 2, 3
    UNION ALL SELECT 'time', to_char(date_trunc('hour', local_start), 'FMHH12 AM'), extract(hour FROM local_start)::int, count(*), sum(capacity), sum(booked), sum(attended), sum(no_show) FROM s GROUP BY 2, 3)
  SELECT jsonb_build_object(
    'sessions', (SELECT count(*) FROM s), 'capacity', (SELECT COALESCE(sum(capacity), 0) FROM s), 'booked', (SELECT COALESCE(sum(booked), 0) FROM s),
    'attended', (SELECT COALESCE(sum(attended), 0) FROM s), 'no_show', (SELECT COALESCE(sum(no_show), 0) FROM s), 'late_cancel', (SELECT COALESCE(sum(late_cancel), 0) FROM s),
    'cancelled_sessions', (SELECT count(*) FROM public.class_schedules cs WHERE cs.start_time >= _from AND cs.start_time < _to AND cs.status = 'cancelled'),
    'waitlist_now', (SELECT count(*) FROM public.waitlist w WHERE COALESCE(w.environment, 'live') = _env),
    'waitlist_promoted', (SELECT count(*) FROM public.domain_events e WHERE e.event_type = 'waitlist.promoted' AND e.created_at >= _from AND e.created_at < _to),
    'groups', COALESCE((SELECT jsonb_agg(to_jsonb(grp) ORDER BY grp.dim, grp.sort, grp.booked DESC, grp.label) FROM grp), '[]'::jsonb));
$$;

CREATE FUNCTION public.report_retention_internal(_env text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH tz AS (SELECT timezone AS name FROM public.app_settings WHERE id = 1),
  span AS (
    -- one continuous tenure per member: first start to last end (still a member when any membership is live)
    SELECT m.user_id, min(m.created_at) AS started,
           CASE WHEN bool_or(m.status IN ('active', 'past_due', 'paused')) THEN NULL ELSE max(COALESCE(m.cancelled_at, m.updated_at)) END AS ended
      FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
     WHERE m.environment = _env AND p.billing_interval = 'four_week' AND m.stripe_subscription_id IS NOT NULL AND m.status IN ('active', 'past_due', 'paused', 'cancelled', 'expired')
     GROUP BY m.user_id),
  cohorts AS (
    SELECT to_char(started AT TIME ZONE (SELECT name FROM tz), 'YYYY-MM') AS cohort, count(*) AS members, min(started) AS first_start,
           count(*) FILTER (WHERE ended IS NULL OR ended >= started + interval '30 days') AS kept_30,
           count(*) FILTER (WHERE ended IS NULL OR ended >= started + interval '60 days') AS kept_60,
           count(*) FILTER (WHERE ended IS NULL OR ended >= started + interval '90 days') AS kept_90,
           count(*) FILTER (WHERE ended IS NULL OR ended >= started + interval '180 days') AS kept_180,
           max(started) AS last_start
      FROM span GROUP BY 1),
  pay AS (SELECT i.user_id, sum(i.amount_paid - i.refunded_amount) AS net FROM public.invoices i WHERE i.environment = _env AND i.status = 'paid' GROUP BY i.user_id HAVING sum(i.amount_paid - i.refunded_amount) > 0)
  SELECT jsonb_build_object(
    'members_ever', (SELECT count(*) FROM span),
    'avg_tenure_days', (SELECT COALESCE(round(avg(extract(epoch FROM COALESCE(ended, now()) - started) / 86400)), 0) FROM span),
    'paying_members', (SELECT count(*) FROM pay),
    'lifetime_value_cents', (SELECT COALESCE(round(avg(net)), 0) FROM pay),
    'cohorts', COALESCE((SELECT jsonb_agg(jsonb_build_object('cohort', cohort, 'members', members,
        'pct_30', CASE WHEN last_start <= now() - interval '30 days' THEN round(100.0 * kept_30 / members) END,
        'pct_60', CASE WHEN last_start <= now() - interval '60 days' THEN round(100.0 * kept_60 / members) END,
        'pct_90', CASE WHEN last_start <= now() - interval '90 days' THEN round(100.0 * kept_90 / members) END,
        'pct_180', CASE WHEN last_start <= now() - interval '180 days' THEN round(100.0 * kept_180 / members) END) ORDER BY cohort DESC) FROM cohorts), '[]'::jsonb));
$$;

CREATE FUNCTION public.report_payroll_internal(_env text, _from timestamptz, _to timestamptz)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (
    SELECT cs.id, cs.start_time, COALESCE(NULLIF(trim(cs.instructor_name), ''), 'Unassigned') AS instructor, NULLIF(trim(cs.original_instructor_name), '') AS original_instructor,
           COALESCE(ct.name, 'Class') AS class_type, COALESCE(c.is_online, false) AS online,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND b.environment = _env AND b.status <> 'cancelled') AS booked,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND b.environment = _env AND (b.checked_in OR b.status = 'completed')) AS attended
      FROM public.class_schedules cs LEFT JOIN public.classes c ON c.id = cs.class_id LEFT JOIN public.class_types ct ON ct.id = c.class_type_id
     WHERE cs.start_time >= _from AND cs.start_time < LEAST(_to, now()) AND COALESCE(cs.status, 'scheduled') <> 'cancelled')
  SELECT jsonb_build_object(
    'by_instructor', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.classes DESC, x.instructor) FROM (
        SELECT instructor, count(*) AS classes, sum(attended) AS headcount, sum(booked) AS booked, count(*) FILTER (WHERE original_instructor IS NOT NULL AND original_instructor <> instructor) AS covered_for_others
          FROM s GROUP BY instructor) x), '[]'::jsonb),
    'sessions', COALESCE((SELECT jsonb_agg(to_jsonb(y) ORDER BY y.start_time) FROM (
        SELECT start_time, class_type, online, instructor, original_instructor, booked, attended FROM s ORDER BY start_time LIMIT 2000) y), '[]'::jsonb),
    'substitutions', COALESCE((SELECT jsonb_agg(to_jsonb(z) ORDER BY z.start_time) FROM (
        SELECT start_time, class_type, original_instructor AS scheduled_instructor, instructor AS taught_by FROM s WHERE original_instructor IS NOT NULL AND original_instructor <> instructor) z), '[]'::jsonb));
$$;

CREATE FUNCTION public.report_today_internal(_env text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH cfg AS (SELECT timezone AS tz FROM public.app_settings WHERE id = 1),
  day AS (SELECT ((now() AT TIME ZONE (SELECT tz FROM cfg))::date::timestamp AT TIME ZONE (SELECT tz FROM cfg)) AS starts),
  today AS (
    SELECT cs.id, cs.start_time, cs.end_time, cs.capacity, cs.status, COALESCE(NULLIF(trim(cs.instructor_name), ''), 'Unassigned') AS instructor,
           COALESCE(ct.name, 'Class') AS class_type, COALESCE(c.is_online, false) AS online,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND b.status <> 'cancelled') AS booked,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND (b.checked_in OR b.status = 'completed')) AS checked_in,
           (SELECT count(*) FROM public.waitlist w WHERE w.schedule_id = cs.id) AS waitlist
      FROM public.class_schedules cs LEFT JOIN public.classes c ON c.id = cs.class_id LEFT JOIN public.class_types ct ON ct.id = c.class_type_id
     WHERE cs.start_time >= (SELECT starts FROM day) AND cs.start_time < (SELECT starts FROM day) + interval '1 day')
  SELECT jsonb_build_object(
    'classes', COALESCE((SELECT jsonb_agg(to_jsonb(today) ORDER BY today.start_time) FROM today), '[]'::jsonb),
    'hold_requests', (SELECT count(*) FROM public.membership_holds WHERE status = 'requested'),
    'consultation_requests', (SELECT count(*) FROM public.consultation_requests WHERE status = 'new'),
    'failed_messages', (SELECT count(*) FROM public.domain_events WHERE status = 'failed' AND created_at > now() - interval '48 hours'),
    'outstanding_cents', (SELECT COALESCE(sum(amount_due - amount_paid), 0) FROM public.invoices WHERE environment = _env AND status = 'open' AND amount_due > amount_paid),
    'past_due', COALESCE((SELECT jsonb_agg(jsonb_build_object('user_id', m.user_id, 'member', trim(COALESCE(pr.first_name, '') || ' ' || COALESCE(pr.last_name, '')), 'email', pr.email, 'since', m.past_due_since, 'plan', p.name) ORDER BY m.past_due_since)
                           FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id JOIN public.profiles pr ON pr.id = m.user_id WHERE m.environment = _env AND m.status = 'past_due'), '[]'::jsonb),
    'active_members', (SELECT count(*) FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id WHERE m.environment = _env AND p.billing_interval = 'four_week' AND m.stripe_subscription_id IS NOT NULL AND m.status IN ('active', 'past_due', 'paused')),
    'recurring_cents', (SELECT COALESCE(sum(round(p.price * 100)), 0) FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id WHERE m.environment = _env AND p.billing_interval = 'four_week' AND m.stripe_subscription_id IS NOT NULL AND m.status IN ('active', 'past_due', 'paused')),
    'collected_7d_cents', (SELECT COALESCE(sum(amount_paid - refunded_amount), 0) FROM public.invoices WHERE environment = _env AND status = 'paid' AND COALESCE(paid_at, created_at) > now() - interval '7 days'),
    'signups_7d', (SELECT count(*) FROM public.profiles WHERE created_at > now() - interval '7 days'),
    'checkins_7d', (SELECT count(*) FROM public.bookings b JOIN public.class_schedules cs ON cs.id = b.schedule_id WHERE (b.checked_in OR b.status = 'completed') AND cs.start_time > now() - interval '7 days'),
    'recent_signups', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC) FROM (
        SELECT pr.id, trim(COALESCE(pr.first_name, '') || ' ' || COALESCE(pr.last_name, '')) AS member, pr.email, pr.created_at, COALESCE(NULLIF(a.utm_source, ''), 'direct') AS source
          FROM public.profiles pr LEFT JOIN public.signup_attribution a ON a.user_id = pr.id ORDER BY pr.created_at DESC LIMIT 6) r), '[]'::jsonb));
$$;

CREATE FUNCTION public.admin_report(_kind text, _environment text, _from timestamptz DEFAULT now() - interval '28 days', _to timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN RAISE EXCEPTION 'Admin required'; END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
  IF _from IS NULL OR _to IS NULL OR _to <= _from OR _to - _from > interval '800 days' THEN RAISE EXCEPTION 'Choose a date range of up to two years.'; END IF;
  RETURN CASE _kind
    WHEN 'revenue' THEN public.report_revenue_internal(_environment, _from, _to)
    WHEN 'memberships' THEN public.report_memberships_internal(_environment)
    WHEN 'funnel' THEN public.report_intro_funnel_internal(_environment, _from, _to)
    WHEN 'attendance' THEN public.report_attendance_internal(_environment, _from, _to)
    WHEN 'retention' THEN public.report_retention_internal(_environment)
    WHEN 'payroll' THEN public.report_payroll_internal(_environment, _from, _to)
    WHEN 'today' THEN public.report_today_internal(_environment)
    ELSE NULL END;
END $$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['report_revenue_internal(text, timestamptz, timestamptz)', 'report_memberships_internal(text)', 'report_intro_funnel_internal(text, timestamptz, timestamptz)',
                           'report_attendance_internal(text, timestamptz, timestamptz)', 'report_retention_internal(text)', 'report_payroll_internal(text, timestamptz, timestamptz)', 'report_today_internal(text)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.admin_report(text, text, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_report(text, text, timestamptz, timestamptz) TO authenticated, service_role;
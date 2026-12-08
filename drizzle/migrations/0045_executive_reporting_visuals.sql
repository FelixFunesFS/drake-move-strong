CREATE OR REPLACE FUNCTION public.report_revenue_internal(_env text, _from timestamp with time zone, _to timestamp with time zone)
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
        SELECT date_trunc('week', paid.at AT TIME ZONE (SELECT name FROM tz))::date AS week,
               sum(amount_paid) AS collected_cents,
               sum(refunded_amount) AS refunded_cents,
               count(*) AS payments,
               COALESCE(sum(amount_paid - refunded_amount) FILTER (WHERE membership_id IS NOT NULL), 0) AS recurring_cents,
               COALESCE(sum(amount_paid - refunded_amount) FILTER (WHERE membership_id IS NULL), 0) AS one_time_cents
          FROM paid GROUP BY 1) w), '[]'::jsonb),
    'payments', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.paid_at DESC) FROM (
        SELECT paid.at AS paid_at, trim(COALESCE(pr.first_name, '') || ' ' || COALESCE(pr.last_name, '')) AS member, pr.email, COALESCE(paid.description, 'Payment') AS description,
               paid.amount_paid AS amount_cents, paid.refunded_amount AS refunded_cents
          FROM paid JOIN public.profiles pr ON pr.id = paid.user_id ORDER BY paid.at DESC LIMIT 1000) x), '[]'::jsonb));
$function$;

CREATE OR REPLACE FUNCTION public.report_memberships_internal(_env text)
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
        SELECT rec.user_id, trim(COALESCE(pr.first_name, '') || ' ' || COALESCE(pr.last_name, '')) AS member, pr.email, rec.plan_name AS plan,
               CASE WHEN rec.on_hold THEN 'on hold' WHEN COALESCE(rec.cancel_at_period_end, false) THEN 'ending' ELSE rec.status::text END AS status,
               rec.created_at AS since, rec.billing_period_end AS renews, rec.past_due_since
          FROM rec JOIN public.profiles pr ON pr.id = rec.user_id WHERE rec.status IN ('active', 'past_due', 'paused') LIMIT 2000) x), '[]'::jsonb));
$function$;

CREATE OR REPLACE FUNCTION public.report_attendance_internal(_env text, _from timestamp with time zone, _to timestamp with time zone)
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH cfg AS (SELECT timezone AS tz, late_cancel_hours FROM public.app_settings WHERE id = 1),
  s AS (
    SELECT cs.id, cs.start_time, cs.capacity, COALESCE(NULLIF(trim(cs.instructor_name), ''), 'Unassigned') AS instructor, COALESCE(ct.name, 'Class') AS class_type,
           (cs.start_time AT TIME ZONE (SELECT tz FROM cfg)) AS local_start,
           CASE WHEN _env = 'live' THEN public.class_effective_bookings(cs.capacity,
             (SELECT count(*)::int FROM public.bookings b WHERE b.schedule_id = cs.id AND b.environment = 'live' AND b.status <> 'cancelled'),
             cs.source_spots_remaining)
             ELSE (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND b.environment = _env AND b.status <> 'cancelled') END AS booked,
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
    'groups', COALESCE((SELECT jsonb_agg(to_jsonb(grp) ORDER BY grp.dim, grp.sort, grp.booked DESC, grp.label) FROM grp), '[]'::jsonb),
    'session_details', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'start_time', start_time, 'class_type', class_type, 'instructor', instructor,
        'weekday', to_char(local_start, 'FMDay'), 'time', to_char(date_trunc('hour', local_start), 'FMHH12 AM'),
        'capacity', capacity, 'booked', booked, 'attended', attended, 'no_show', no_show
      ) ORDER BY start_time DESC) FROM s), '[]'::jsonb));
$function$;

CREATE OR REPLACE FUNCTION public.report_executive_internal(_env text, _from timestamp with time zone, _to timestamp with time zone)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  revenue jsonb;
  previous_revenue jsonb;
  memberships jsonb;
  funnel jsonb;
  previous_funnel jsonb;
  attendance jsonb;
  previous_attendance jsonb;
  intro_rate integer;
  previous_intro_rate integer;
  fill_rate integer;
  previous_fill_rate integer;
BEGIN
  revenue := public.report_revenue_internal(_env, _from, _to);
  previous_revenue := public.report_revenue_internal(_env, _from - (_to - _from), _from);
  memberships := public.report_memberships_internal(_env);
  funnel := public.report_intro_funnel_internal(_env, _from, _to);
  previous_funnel := public.report_intro_funnel_internal(_env, _from - (_to - _from), _from);
  attendance := public.report_attendance_internal(_env, _from, _to);
  previous_attendance := public.report_attendance_internal(_env, _from - (_to - _from), _from);

  intro_rate := CASE WHEN COALESCE((funnel->>'intro')::numeric, 0) > 0 THEN round(100.0 * (funnel->>'paid_from_intro')::numeric / (funnel->>'intro')::numeric)::integer ELSE 0 END;
  previous_intro_rate := CASE WHEN COALESCE((previous_funnel->>'intro')::numeric, 0) > 0 THEN round(100.0 * (previous_funnel->>'paid_from_intro')::numeric / (previous_funnel->>'intro')::numeric)::integer ELSE 0 END;
  fill_rate := CASE WHEN COALESCE((attendance->>'capacity')::numeric, 0) > 0 THEN round(100.0 * LEAST((attendance->>'booked')::numeric, (attendance->>'capacity')::numeric) / (attendance->>'capacity')::numeric)::integer ELSE 0 END;
  previous_fill_rate := CASE WHEN COALESCE((previous_attendance->>'capacity')::numeric, 0) > 0 THEN round(100.0 * LEAST((previous_attendance->>'booked')::numeric, (previous_attendance->>'capacity')::numeric) / (previous_attendance->>'capacity')::numeric)::integer ELSE 0 END;

  RETURN jsonb_build_object(
    'recurring_now_cents', revenue->'recurring_now_cents',
    'collected_cents', COALESCE((revenue->>'collected_cents')::bigint, 0) - COALESCE((revenue->>'refunded_cents')::bigint, 0),
    'previous_collected_cents', COALESCE((previous_revenue->>'collected_cents')::bigint, 0) - COALESCE((previous_revenue->>'refunded_cents')::bigint, 0),
    'active_members', memberships->'active',
    'past_due', memberships->'past_due',
    'on_hold', memberships->'on_hold',
    'member_net', (SELECT count(*) FILTER (WHERE event = 'started') - count(*) FILTER (WHERE event = 'cancelled') FROM public.membership_events e WHERE e.environment = _env AND e.occurred_at >= _from AND e.occurred_at < _to),
    'intro_rate', intro_rate,
    'previous_intro_rate', previous_intro_rate,
    'intro_delta', intro_rate - previous_intro_rate,
    'intro_paid', funnel->'paid_from_intro',
    'intro_total', funnel->'intro',
    'target_pct', funnel->'target_pct',
    'fill_rate', fill_rate,
    'previous_fill_rate', previous_fill_rate,
    'fill_delta', fill_rate - previous_fill_rate,
    'booked', attendance->'booked',
    'capacity', attendance->'capacity'
  );
END
$function$;

REVOKE ALL ON FUNCTION public.report_executive_internal(text, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_executive_internal(text, timestamp with time zone, timestamp with time zone) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_report(_kind text, _environment text, _from timestamp with time zone DEFAULT (now() - '28 days'::interval), _to timestamp with time zone DEFAULT now())
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN RAISE EXCEPTION 'Admin required'; END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
  IF _from IS NULL OR _to IS NULL OR _to <= _from OR _to - _from > interval '800 days' THEN RAISE EXCEPTION 'Choose a date range of up to two years.'; END IF;
  RETURN CASE _kind
    WHEN 'executive' THEN public.report_executive_internal(_environment, _from, _to)
    WHEN 'revenue' THEN public.report_revenue_internal(_environment, _from, _to)
    WHEN 'memberships' THEN public.report_memberships_internal(_environment)
    WHEN 'funnel' THEN public.report_intro_funnel_internal(_environment, _from, _to)
    WHEN 'attendance' THEN public.report_attendance_internal(_environment, _from, _to)
    WHEN 'retention' THEN public.report_retention_internal(_environment)
    WHEN 'payroll' THEN public.report_payroll_internal(_environment, _from, _to)
    WHEN 'today' THEN public.report_today_internal(_environment)
    ELSE NULL END;
END
$function$;
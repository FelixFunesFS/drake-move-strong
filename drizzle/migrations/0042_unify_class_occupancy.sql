CREATE OR REPLACE FUNCTION public.class_effective_bookings(_capacity integer, _native_bookings integer, _source_spots_remaining integer)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT GREATEST(0, LEAST(
    GREATEST(COALESCE(_capacity, 0), 0),
    GREATEST(
      COALESCE(_native_bookings, 0),
      CASE WHEN _source_spots_remaining IS NULL THEN 0
           ELSE GREATEST(COALESCE(_capacity, 0) - _source_spots_remaining, 0)
      END
    )
  ));
$$;

CREATE OR REPLACE FUNCTION public.refresh_class_occupancy_internal(_schedule_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.class_schedules cs
     SET booked_count = CASE
       WHEN COALESCE(cs.status, 'scheduled') IN ('cancelled', 'source_removed') THEN 0
       ELSE public.class_effective_bookings(
         cs.capacity,
         (SELECT count(*)::int FROM public.bookings b WHERE b.schedule_id = cs.id AND b.status <> 'cancelled'),
         cs.source_spots_remaining
       )
     END
   WHERE cs.id = _schedule_id;
$$;

CREATE OR REPLACE FUNCTION public.sync_booking_occupancy_internal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.refresh_class_occupancy_internal(OLD.schedule_id);
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.schedule_id IS DISTINCT FROM NEW.schedule_id THEN
    PERFORM public.refresh_class_occupancy_internal(OLD.schedule_id);
  END IF;
  PERFORM public.refresh_class_occupancy_internal(NEW.schedule_id);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_schedule_occupancy_internal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.booked_count := CASE
    WHEN COALESCE(NEW.status, 'scheduled') IN ('cancelled', 'source_removed') THEN 0
    ELSE public.class_effective_bookings(
      NEW.capacity,
      (SELECT count(*)::int FROM public.bookings b WHERE b.schedule_id = NEW.id AND b.status <> 'cancelled'),
      NEW.source_spots_remaining
    )
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_booking_occupancy
AFTER INSERT OR DELETE OR UPDATE OF status, schedule_id ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.sync_booking_occupancy_internal();

CREATE TRIGGER trg_sync_schedule_occupancy
BEFORE INSERT OR UPDATE OF capacity, source_spots_remaining, status ON public.class_schedules
FOR EACH ROW EXECUTE FUNCTION public.sync_schedule_occupancy_internal();

CREATE OR REPLACE FUNCTION public.book_class_atomic(_schedule_id uuid, _environment text DEFAULT 'live'::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_user uuid := auth.uid(); v_cfg record; v_s record; v_ent record; v_count integer; v_need integer := 1; v_pack uuid; v_booking uuid; v_pos integer; v_rank integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN RAISE EXCEPTION 'Invalid environment'; END IF; IF NOT public.environment_access_internal(v_user, _environment) THEN RAISE EXCEPTION 'Test mode is only available to studio test accounts.'; END IF;
  SELECT booking_window_days, booking_cutoff_minutes, pilot_mode INTO v_cfg FROM public.app_settings WHERE id = 1;
  IF _environment = 'live' AND v_cfg.pilot_mode AND NOT public.pilot_access_internal(v_user) THEN
    RAISE EXCEPTION 'Online booking is open to pilot members only right now. Please use the studio schedule to book.';
  END IF;

  SELECT * INTO v_s FROM public.class_schedules WHERE id = _schedule_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class schedule not found'; END IF;
  IF COALESCE(v_s.status, 'scheduled') <> 'scheduled' THEN RAISE EXCEPTION 'Class is not open for booking'; END IF;
  IF v_s.start_time > now() + make_interval(days => v_cfg.booking_window_days) THEN RAISE EXCEPTION 'Bookings open % days before class', v_cfg.booking_window_days; END IF;
  IF v_s.start_time < now() + make_interval(mins => v_cfg.booking_cutoff_minutes) THEN RAISE EXCEPTION 'Booking closes % minutes before class starts', v_cfg.booking_cutoff_minutes; END IF;
  IF NOT public.has_signed_required_contracts(v_user) THEN RAISE EXCEPTION 'Please sign the required studio waiver before booking'; END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE user_id = v_user AND schedule_id = _schedule_id AND status <> 'cancelled') THEN RAISE EXCEPTION 'You are already booked for this class'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text || _environment, 0));
  SELECT * INTO v_ent FROM public.booking_entitlement_internal(v_user, _environment, v_s.start_time);
  IF v_ent.blocked IS NOT NULL THEN RAISE EXCEPTION '%', v_ent.blocked; END IF;
  IF v_ent.unlimited THEN
    v_need := 0;
  ELSIF public.membership_pool_balance_internal(v_user, _environment) < 1 THEN
    v_pack := public.usable_pack_internal(v_user, _environment);
    IF v_pack IS NULL THEN RAISE EXCEPTION 'No available class credits. Choose a membership or class pack in Billing.'; END IF;
  END IF;

  v_count := COALESCE(v_s.booked_count, 0);
  IF v_count >= v_s.capacity THEN
    SELECT position INTO v_pos FROM public.waitlist WHERE user_id = v_user AND schedule_id = _schedule_id;
    IF v_pos IS NULL THEN
      SELECT COALESCE(max(position), 0) + 1 INTO v_pos FROM public.waitlist WHERE schedule_id = _schedule_id;
      INSERT INTO public.waitlist (user_id, schedule_id, position, environment) VALUES (v_user, _schedule_id, v_pos, _environment);
    END IF;
    SELECT count(*)::int INTO v_rank FROM public.waitlist WHERE schedule_id = _schedule_id AND position <= v_pos;
    RETURN jsonb_build_object('outcome', 'waitlisted', 'waitlist_position', v_rank);
  END IF;

  INSERT INTO public.bookings (user_id, schedule_id, status, credits_used, environment)
  VALUES (v_user, _schedule_id, 'confirmed', v_need, _environment) RETURNING id INTO v_booking;
  IF v_need > 0 THEN
    INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, environment, pack_id)
    VALUES (v_user, CASE WHEN v_pack IS NULL THEN v_ent.membership_id END, -v_need, 'use', 'Class booking', 'booking:' || v_booking::text, _environment, v_pack);
    PERFORM public.sync_credit_cache_internal(v_user, _environment);
  END IF;
  DELETE FROM public.waitlist WHERE user_id = v_user AND schedule_id = _schedule_id;
  RETURN jsonb_build_object('outcome', 'booked', 'booking_id', v_booking, 'credits_used', v_need, 'credits_remaining', public.wallet_balance_internal(v_user, _environment));
END $function$;

CREATE OR REPLACE FUNCTION public.promote_waitlist_internal(_schedule_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_s record; v_cutoff integer; v_w record; v_ent record; v_env text; v_pack uuid; v_need integer; v_count integer; v_booking uuid; v_promoted integer := 0;
BEGIN
  SELECT * INTO v_s FROM public.class_schedules WHERE id = _schedule_id;
  SELECT booking_cutoff_minutes INTO v_cutoff FROM public.app_settings WHERE id = 1;
  IF v_s.id IS NOT NULL AND COALESCE(v_s.status, 'scheduled') = 'scheduled' AND v_s.start_time >= now() + make_interval(mins => v_cutoff) THEN
    FOR v_w IN SELECT * FROM public.waitlist WHERE schedule_id = _schedule_id ORDER BY position ASC, created_at ASC FOR UPDATE LOOP
      SELECT booked_count INTO v_count FROM public.class_schedules WHERE id = _schedule_id;
      EXIT WHEN v_count >= v_s.capacity;
      v_env := COALESCE(v_w.environment, 'live');
      CONTINUE WHEN NOT public.has_signed_required_contracts(v_w.user_id);
      CONTINUE WHEN EXISTS (SELECT 1 FROM public.bookings WHERE user_id = v_w.user_id AND schedule_id = _schedule_id AND status <> 'cancelled');
      PERFORM pg_advisory_xact_lock(hashtextextended(v_w.user_id::text || v_env, 0));
      SELECT * INTO v_ent FROM public.booking_entitlement_internal(v_w.user_id, v_env, v_s.start_time);
      CONTINUE WHEN v_ent.blocked IS NOT NULL;
      v_pack := NULL;
      IF v_ent.unlimited THEN
        v_need := 0;
      ELSIF public.membership_pool_balance_internal(v_w.user_id, v_env) >= 1 THEN
        v_need := 1;
      ELSE
        v_pack := public.usable_pack_internal(v_w.user_id, v_env);
        CONTINUE WHEN v_pack IS NULL;
        v_need := 1;
      END IF;
      PERFORM set_config('drake.suppress_booking_event', '1', true);
      INSERT INTO public.bookings (user_id, schedule_id, status, credits_used, environment)
      VALUES (v_w.user_id, _schedule_id, 'confirmed', v_need, v_env) RETURNING id INTO v_booking;
      PERFORM set_config('drake.suppress_booking_event', '', true);
      IF v_need > 0 THEN
        INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, environment, pack_id)
        VALUES (v_w.user_id, CASE WHEN v_pack IS NULL THEN v_ent.membership_id END, -v_need, 'use', 'Waitlist auto-promotion', 'booking:' || v_booking::text, v_env, v_pack);
        PERFORM public.sync_credit_cache_internal(v_w.user_id, v_env);
      END IF;
      INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
      VALUES ('waitlist.promoted', v_w.user_id, 'booking', v_booking, jsonb_build_object('schedule_id', _schedule_id, 'booking_id', v_booking), 'waitlist.promoted:' || v_booking::text)
      ON CONFLICT (idempotency_key) DO NOTHING;
      DELETE FROM public.waitlist WHERE id = v_w.id;
      v_promoted := v_promoted + 1;
    END LOOP;
  END IF;
  RETURN v_promoted;
END $function$;

CREATE OR REPLACE FUNCTION public.update_class_session(_schedule_id uuid, _capacity integer DEFAULT NULL::integer, _instructor_name text DEFAULT NULL::text, _coach_id uuid DEFAULT NULL::uuid, _clear_coach boolean DEFAULT false, _start_time timestamp with time zone DEFAULT NULL::timestamp with time zone, _end_time timestamp with time zone DEFAULT NULL::timestamp with time zone, _notes text DEFAULT NULL::text, _zoom_link text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_actor uuid := auth.uid(); v_s record; v_taken integer; v_new_start timestamptz; v_new_end timestamptz; v_time_changed boolean := false; v_notified integer := 0; v_promoted integer := 0; r record;
BEGIN
  IF v_actor IS NULL OR NOT public.has_role(v_actor, 'admin') THEN RAISE EXCEPTION 'Admin required'; END IF;
  SELECT * INTO v_s FROM public.class_schedules WHERE id = _schedule_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class not found'; END IF;
  IF v_s.status = 'cancelled' THEN RAISE EXCEPTION 'A cancelled class cannot be edited'; END IF;
  v_taken := COALESCE(v_s.booked_count, 0);
  IF _capacity IS NOT NULL THEN
    IF _capacity < 1 OR _capacity > 100 THEN RAISE EXCEPTION 'Capacity must be between 1 and 100'; END IF;
    IF _capacity < v_taken THEN RAISE EXCEPTION 'Capacity cannot be lower than the % members already booked', v_taken; END IF;
  END IF;
  IF _coach_id IS NOT NULL AND NOT (public.has_role(_coach_id, 'coach') OR public.has_role(_coach_id, 'admin')) THEN RAISE EXCEPTION 'Give this account the Coach role before assigning classes'; END IF;
  v_new_start := COALESCE(_start_time, v_s.start_time);
  v_new_end := COALESCE(_end_time, CASE WHEN _start_time IS NOT NULL THEN _start_time + (v_s.end_time - v_s.start_time) ELSE v_s.end_time END);
  IF v_new_end <= v_new_start THEN RAISE EXCEPTION 'End time must be after the start time'; END IF;
  v_time_changed := v_new_start IS DISTINCT FROM v_s.start_time;

  UPDATE public.class_schedules SET
    capacity = COALESCE(_capacity, capacity),
    original_instructor_name = CASE WHEN _instructor_name IS NOT NULL AND btrim(_instructor_name) IS DISTINCT FROM instructor_name THEN COALESCE(original_instructor_name, instructor_name) ELSE original_instructor_name END,
    instructor_name = CASE WHEN _instructor_name IS NOT NULL THEN NULLIF(btrim(_instructor_name), '') ELSE instructor_name END,
    coach_id = CASE WHEN _clear_coach THEN NULL WHEN _coach_id IS NOT NULL THEN _coach_id ELSE coach_id END,
    start_time = v_new_start, end_time = v_new_end,
    notes = CASE WHEN _notes IS NOT NULL THEN NULLIF(btrim(_notes), '') ELSE notes END,
    zoom_link = CASE WHEN _zoom_link IS NOT NULL THEN NULLIF(btrim(_zoom_link), '') ELSE zoom_link END
   WHERE id = _schedule_id;

  IF v_time_changed THEN
    FOR r IN SELECT b.user_id, b.id, 'booking'::text AS kind FROM public.bookings b WHERE b.schedule_id = _schedule_id AND b.status = 'confirmed'
             UNION ALL SELECT w.user_id, w.id, 'waitlist' FROM public.waitlist w WHERE w.schedule_id = _schedule_id LOOP
      INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
      VALUES ('class.changed', r.user_id, r.kind, r.id, jsonb_build_object('schedule_id', _schedule_id, 'previous_start', v_s.start_time, 'new_start', v_new_start, 'waitlisted', r.kind = 'waitlist'),
              'class.changed:' || r.id::text || ':' || extract(epoch FROM v_new_start)::bigint::text)
      ON CONFLICT (idempotency_key) DO NOTHING;
      v_notified := v_notified + 1;
    END LOOP;
  END IF;
  IF _capacity IS NOT NULL AND _capacity > v_s.capacity THEN v_promoted := public.promote_waitlist_internal(_schedule_id); END IF;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_actor, 'class.update', 'class_schedule', _schedule_id::text, jsonb_build_object(
    'before', jsonb_build_object('capacity', v_s.capacity, 'instructor_name', v_s.instructor_name, 'coach_id', v_s.coach_id, 'start_time', v_s.start_time, 'end_time', v_s.end_time),
    'after', jsonb_build_object('capacity', COALESCE(_capacity, v_s.capacity), 'instructor_name', COALESCE(_instructor_name, v_s.instructor_name), 'coach_id', CASE WHEN _clear_coach THEN NULL ELSE COALESCE(_coach_id, v_s.coach_id) END, 'start_time', v_new_start, 'end_time', v_new_end),
    'members_notified', v_notified, 'waitlist_promoted', v_promoted));
  RETURN jsonb_build_object('members_notified', v_notified, 'waitlist_promoted', v_promoted);
END $function$;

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
    'groups', COALESCE((SELECT jsonb_agg(to_jsonb(grp) ORDER BY grp.dim, grp.sort, grp.booked DESC, grp.label) FROM grp), '[]'::jsonb));
$function$;

CREATE OR REPLACE FUNCTION public.report_today_internal(_env text)
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH cfg AS (SELECT timezone AS tz FROM public.app_settings WHERE id = 1),
  day AS (SELECT ((now() AT TIME ZONE (SELECT tz FROM cfg))::date::timestamp AT TIME ZONE (SELECT tz FROM cfg)) AS starts),
  today AS (
    SELECT cs.id, cs.start_time, cs.end_time, cs.capacity, cs.status, COALESCE(NULLIF(trim(cs.instructor_name), ''), 'Unassigned') AS instructor,
           COALESCE(ct.name, 'Class') AS class_type, COALESCE(c.is_online, false) AS online,
           cs.booked_count AS booked,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND (b.checked_in OR b.status = 'completed')) AS checked_in,
           (SELECT count(*) FROM public.bookings w WHERE false) AS unused,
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
$function$;

UPDATE public.class_schedules cs
   SET booked_count = CASE
     WHEN COALESCE(cs.status, 'scheduled') IN ('cancelled', 'source_removed') THEN 0
     ELSE public.class_effective_bookings(
       cs.capacity,
       (SELECT count(*)::int FROM public.bookings b WHERE b.schedule_id = cs.id AND b.status <> 'cancelled'),
       cs.source_spots_remaining
     )
   END;

COMMENT ON COLUMN public.class_schedules.booked_count IS 'Effective occupied spots: maximum of active app reservations and taken spots inferred from the latest PunchPass availability; zero for cancelled or removed sessions.';

REVOKE EXECUTE ON FUNCTION public.class_effective_bookings(integer,integer,integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.refresh_class_occupancy_internal(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_booking_occupancy_internal() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_schedule_occupancy_internal() FROM PUBLIC, anon, authenticated;
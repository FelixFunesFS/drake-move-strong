CREATE OR REPLACE FUNCTION public.wallet_balance_internal(_user_id uuid, _environment text)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(sum(l.delta), 0)::integer
    FROM public.credit_ledger l
    LEFT JOIN public.credit_packs p ON p.id = l.pack_id
   WHERE l.user_id = _user_id AND l.environment = _environment
     AND (l.pack_id IS NULL OR p.expires_at > now());
$$;

CREATE OR REPLACE FUNCTION public.membership_pool_balance_internal(_user_id uuid, _environment text)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(sum(delta), 0)::integer FROM public.credit_ledger
   WHERE user_id = _user_id AND environment = _environment AND pack_id IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.usable_pack_internal(_user_id uuid, _environment text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.id FROM public.credit_packs p
   WHERE p.user_id = _user_id AND p.environment = _environment AND p.expires_at > now()
     AND (SELECT COALESCE(sum(l.delta), 0) FROM public.credit_ledger l WHERE l.pack_id = p.id) >= 1
   ORDER BY p.expires_at ASC, p.created_at ASC LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.pilot_access_internal(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT NOT COALESCE((SELECT pilot_mode FROM public.app_settings WHERE id = 1), false)
      OR public.has_role(_user_id, 'admin') OR public.has_role(_user_id, 'coach')
      OR EXISTS (SELECT 1 FROM public.pilot_members pm JOIN public.profiles pr ON lower(pr.email) = pm.email WHERE pr.id = _user_id);
$$;

CREATE OR REPLACE FUNCTION public.booking_entitlement_internal(_user_id uuid, _environment text)
RETURNS TABLE (membership_id uuid, unlimited boolean, blocked text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE m record; v_grace integer; v_tz text;
BEGIN
  SELECT dunning_grace_days, timezone INTO v_grace, v_tz FROM public.app_settings WHERE id = 1;
  SELECT ms.id, ms.status, ms.past_due_since, ms.paused_until, mp.unlimited_classes
    INTO m
    FROM public.memberships ms JOIN public.membership_plans mp ON mp.id = ms.plan_id
   WHERE ms.user_id = _user_id AND ms.environment = _environment
     AND ms.status IN ('active', 'past_due', 'paused', 'pending')
   ORDER BY (mp.billing_interval = 'four_week') DESC, ms.created_at DESC
   LIMIT 1;
  membership_id := m.id; unlimited := false; blocked := NULL;
  IF m.id IS NOT NULL THEN
    IF m.status = 'paused' THEN
      blocked := 'Your membership is on hold' || COALESCE(' until ' || to_char(m.paused_until AT TIME ZONE v_tz, 'Mon FMDD'), '') || '. Contact the studio to resume early.';
    ELSIF m.status = 'past_due' AND COALESCE(m.past_due_since, now()) + make_interval(days => COALESCE(v_grace, 7)) < now() THEN
      blocked := 'Your membership payment is past due. Update your payment method in Billing to book again.';
    ELSIF m.status IN ('active', 'past_due') AND COALESCE(m.unlimited_classes, false) THEN
      unlimited := true;
    END IF;
  END IF;
  RETURN NEXT;
END $$;

CREATE OR REPLACE FUNCTION public.sync_credit_cache_internal(_user_id uuid, _environment text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  UPDATE public.memberships ms SET remaining_credits = public.membership_pool_balance_internal(_user_id, _environment)
   WHERE ms.id = (
     SELECT m2.id FROM public.memberships m2 JOIN public.membership_plans mp ON mp.id = m2.plan_id
      WHERE m2.user_id = _user_id AND m2.environment = _environment AND NOT COALESCE(mp.unlimited_classes, false)
      ORDER BY m2.created_at DESC LIMIT 1);
$$;

CREATE OR REPLACE FUNCTION public.promote_waitlist_internal(_schedule_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_s record; v_cutoff integer; v_w record; v_ent record; v_env text; v_pack uuid; v_need integer; v_count integer; v_booking uuid; v_promoted integer := 0;
BEGIN
  SELECT * INTO v_s FROM public.class_schedules WHERE id = _schedule_id;
  SELECT booking_cutoff_minutes INTO v_cutoff FROM public.app_settings WHERE id = 1;
  IF v_s.id IS NOT NULL AND COALESCE(v_s.status, 'scheduled') = 'scheduled' AND v_s.start_time >= now() + make_interval(mins => v_cutoff) THEN
    FOR v_w IN SELECT * FROM public.waitlist WHERE schedule_id = _schedule_id ORDER BY position ASC, created_at ASC FOR UPDATE LOOP
      SELECT count(*)::int INTO v_count FROM public.bookings WHERE schedule_id = _schedule_id AND status <> 'cancelled';
      EXIT WHEN v_count >= v_s.capacity;
      v_env := COALESCE(v_w.environment, 'live');
      CONTINUE WHEN NOT public.has_signed_required_contracts(v_w.user_id);
      CONTINUE WHEN EXISTS (SELECT 1 FROM public.bookings WHERE user_id = v_w.user_id AND schedule_id = _schedule_id AND status <> 'cancelled');
      PERFORM pg_advisory_xact_lock(hashtextextended(v_w.user_id::text || v_env, 0));
      SELECT * INTO v_ent FROM public.booking_entitlement_internal(v_w.user_id, v_env);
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
  UPDATE public.class_schedules SET booked_count = (SELECT count(*)::int FROM public.bookings WHERE schedule_id = _schedule_id AND status <> 'cancelled') WHERE id = _schedule_id;
  RETURN v_promoted;
END $$;

CREATE OR REPLACE FUNCTION public.billing_wallet_balance(_user_id uuid, _environment text)
RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _environment NOT IN ('sandbox', 'live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
  IF auth.uid() IS DISTINCT FROM _user_id AND NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) AND auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Forbidden'; END IF;
  RETURN public.wallet_balance_internal(_user_id, _environment);
END $$;

CREATE OR REPLACE FUNCTION public.billing_wallet_breakdown(_user_id uuid, _environment text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_packs jsonb;
BEGIN
  IF _environment NOT IN ('sandbox', 'live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
  IF auth.uid() IS DISTINCT FROM _user_id AND NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) AND auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Forbidden'; END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', x.id, 'product_key', x.product_key, 'name', x.name, 'remaining', x.remaining, 'total', x.credits_total, 'expires_at', x.expires_at) ORDER BY x.expires_at), '[]'::jsonb)
    INTO v_packs
    FROM (
      SELECT p.id, p.product_key, cp.name, p.credits_total, p.expires_at,
             (SELECT COALESCE(sum(l.delta), 0)::int FROM public.credit_ledger l WHERE l.pack_id = p.id) AS remaining
        FROM public.credit_packs p JOIN public.credit_products cp ON cp.product_key = p.product_key
       WHERE p.user_id = _user_id AND p.environment = _environment AND p.expires_at > now()
    ) x WHERE x.remaining > 0;
  RETURN jsonb_build_object(
    'membership', public.membership_pool_balance_internal(_user_id, _environment),
    'packs', v_packs,
    'total', public.wallet_balance_internal(_user_id, _environment));
END $$;

CREATE OR REPLACE FUNCTION public.adjust_billing_credits(_user_id uuid, _environment text, _delta integer, _reason text, _request_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _mid uuid; _pool integer;
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN RAISE EXCEPTION 'Admin required'; END IF;
  IF _environment NOT IN ('sandbox', 'live') OR _delta = 0 OR abs(_delta) > 100 OR length(trim(_reason)) < 5 OR length(_reason) > 500 THEN RAISE EXCEPTION 'Invalid adjustment'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'Member not found'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text || _environment, 0));
  IF EXISTS (SELECT 1 FROM public.credit_ledger WHERE reference_id = _request_id::text AND entry_type = 'manual_adjust') THEN RETURN public.wallet_balance_internal(_user_id, _environment); END IF;
  SELECT id INTO _mid FROM public.memberships WHERE user_id = _user_id AND environment = _environment ORDER BY created_at DESC LIMIT 1;
  _pool := public.membership_pool_balance_internal(_user_id, _environment) + _delta;
  IF _pool < 0 THEN RAISE EXCEPTION 'Adjustment would make balance negative'; END IF;
  INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, created_by, environment)
  VALUES (_user_id, _mid, _delta, 'manual_adjust', _reason, _request_id::text, auth.uid(), _environment);
  PERFORM public.sync_credit_cache_internal(_user_id, _environment);
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, reason, metadata)
  VALUES (auth.uid(), 'credits.adjust', 'member', _user_id::text, _reason, jsonb_build_object('delta', _delta, 'environment', _environment, 'request_id', _request_id));
  RETURN public.wallet_balance_internal(_user_id, _environment);
END $$;

CREATE OR REPLACE FUNCTION public.book_class_atomic(_schedule_id uuid, _environment text DEFAULT 'live')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := auth.uid(); v_cfg record; v_s record; v_ent record; v_count integer; v_need integer := 1; v_pack uuid; v_booking uuid; v_pos integer; v_rank integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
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
  SELECT * INTO v_ent FROM public.booking_entitlement_internal(v_user, _environment);
  IF v_ent.blocked IS NOT NULL THEN RAISE EXCEPTION '%', v_ent.blocked; END IF;
  IF v_ent.unlimited THEN
    v_need := 0;
  ELSIF public.membership_pool_balance_internal(v_user, _environment) < 1 THEN
    v_pack := public.usable_pack_internal(v_user, _environment);
    IF v_pack IS NULL THEN RAISE EXCEPTION 'No available class credits. Choose a membership or class pack in Billing.'; END IF;
  END IF;

  SELECT count(*)::int INTO v_count FROM public.bookings WHERE schedule_id = _schedule_id AND status <> 'cancelled';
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
  UPDATE public.class_schedules SET booked_count = v_count + 1 WHERE id = _schedule_id;
  RETURN jsonb_build_object('outcome', 'booked', 'booking_id', v_booking, 'credits_used', v_need, 'credits_remaining', public.wallet_balance_internal(v_user, _environment));
END $$;

CREATE OR REPLACE FUNCTION public.cancel_booking_atomic(_booking_id uuid, _environment text DEFAULT 'live', _reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_actor uuid := auth.uid(); v_schedule_id uuid; v_b record; v_s record; v_env text; v_use record; v_refund integer := 0; v_staff boolean; v_promoted integer := 0;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
  SELECT schedule_id INTO v_schedule_id FROM public.bookings WHERE id = _booking_id;
  IF v_schedule_id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  SELECT * INTO v_s FROM public.class_schedules WHERE id = v_schedule_id FOR UPDATE;
  SELECT * INTO v_b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  v_staff := public.has_role(v_actor, 'admin') OR public.has_role(v_actor, 'coach');
  IF v_b.user_id <> v_actor AND NOT v_staff THEN RAISE EXCEPTION 'Not authorized to cancel this booking'; END IF;
  IF v_b.status <> 'confirmed' THEN RAISE EXCEPTION 'Only confirmed bookings can be cancelled'; END IF;
  IF NOT v_staff AND v_s.start_time <= now() THEN RAISE EXCEPTION 'This class has already started and can no longer be cancelled'; END IF;
  v_env := COALESCE(v_b.environment, _environment);

  UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), cancellation_reason = left(_reason, 500) WHERE id = _booking_id;

  IF COALESCE(v_b.credits_used, 0) > 0 THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_b.user_id::text || v_env, 0));
    IF NOT EXISTS (SELECT 1 FROM public.credit_ledger WHERE reference_id = 'cancel:' || _booking_id::text AND entry_type = 'refund') THEN
      SELECT pack_id, membership_id INTO v_use FROM public.credit_ledger WHERE reference_id = 'booking:' || _booking_id::text AND entry_type = 'use' ORDER BY created_at DESC LIMIT 1;
      v_refund := v_b.credits_used;
      INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, created_by, environment, pack_id)
      VALUES (v_b.user_id, v_use.membership_id, v_refund, 'refund', 'Class cancellation refund', 'cancel:' || _booking_id::text, v_actor, v_env, v_use.pack_id);
      PERFORM public.sync_credit_cache_internal(v_b.user_id, v_env);
    END IF;
  END IF;

  v_promoted := public.promote_waitlist_internal(v_schedule_id);
  RETURN jsonb_build_object('outcome', 'cancelled', 'refunded_credits', v_refund, 'promoted', v_promoted);
END $$;

CREATE OR REPLACE FUNCTION public.set_booking_attendance(_booking_id uuid, _state text, _method text DEFAULT 'coach')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_actor uuid := auth.uid(); v_admin boolean; v_coach boolean; v_desk boolean; v_b record; v_s record; v_tz text; v_was boolean;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  v_admin := public.has_role(v_actor, 'admin'); v_coach := public.has_role(v_actor, 'coach'); v_desk := public.has_role(v_actor, 'front_desk');
  IF NOT (v_admin OR v_coach OR v_desk) THEN RAISE EXCEPTION 'Staff access required'; END IF;
  IF _state NOT IN ('checked_in', 'no_show', 'reset') THEN RAISE EXCEPTION 'Invalid attendance state'; END IF;
  IF _method NOT IN ('coach', 'kiosk', 'admin') THEN RAISE EXCEPTION 'Invalid check-in method'; END IF;
  SELECT * INTO v_b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF v_b.status = 'cancelled' THEN RAISE EXCEPTION 'Cannot mark attendance on a cancelled booking'; END IF;
  SELECT s.id, s.start_time, s.end_time, s.coach_id, c.coach_id AS class_coach_id INTO v_s
    FROM public.class_schedules s JOIN public.classes c ON c.id = s.class_id WHERE s.id = v_b.schedule_id;
  SELECT timezone INTO v_tz FROM public.app_settings WHERE id = 1;
  IF NOT v_admin THEN
    IF v_coach THEN
      IF v_actor IS DISTINCT FROM v_s.coach_id AND v_actor IS DISTINCT FROM v_s.class_coach_id THEN RAISE EXCEPTION 'This class is assigned to another coach'; END IF;
    ELSE
      IF (v_s.start_time AT TIME ZONE v_tz)::date <> (now() AT TIME ZONE v_tz)::date THEN RAISE EXCEPTION 'The front desk can only check in today''s classes'; END IF;
      IF _state = 'no_show' THEN RAISE EXCEPTION 'Only a coach or admin can mark a no-show'; END IF;
    END IF;
    IF _state = 'checked_in' AND v_s.start_time > now() + interval '2 hours' THEN RAISE EXCEPTION 'Check-in opens 2 hours before class'; END IF;
  END IF;
  IF _state = 'no_show' AND v_s.start_time > now() THEN RAISE EXCEPTION 'A no-show can only be marked after class starts'; END IF;
  v_was := COALESCE(v_b.checked_in, false);
  UPDATE public.bookings SET
    checked_in = (_state = 'checked_in'),
    checked_in_at = CASE WHEN _state = 'checked_in' THEN COALESCE(checked_in_at, now()) ELSE NULL END,
    status = CASE _state WHEN 'checked_in' THEN 'completed'::public.booking_status WHEN 'no_show' THEN 'no_show'::public.booking_status ELSE 'confirmed'::public.booking_status END,
    checkin_method = CASE WHEN _state = 'checked_in' THEN CASE WHEN v_admin AND _method = 'coach' THEN 'admin' ELSE _method END ELSE NULL END,
    attendance_marked_by = v_actor, attendance_marked_at = now()
   WHERE id = _booking_id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_actor, 'booking.attendance', 'booking', _booking_id::text, jsonb_build_object('state', _state, 'method', _method, 'schedule_id', v_b.schedule_id));
  IF _state = 'checked_in' AND NOT v_was THEN
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES ('class.attended', v_b.user_id, 'booking', _booking_id, jsonb_build_object('schedule_id', v_b.schedule_id, 'booking_id', _booking_id, 'environment', v_b.environment), 'class.attended:' || _booking_id::text)
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
  RETURN jsonb_build_object('booking_id', _booking_id, 'state', _state, 'checked_in', _state = 'checked_in');
END $$;

CREATE OR REPLACE FUNCTION public.checkin_booking_atomic(_booking_id uuid, _checked_in boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  RETURN public.set_booking_attendance(_booking_id, CASE WHEN _checked_in THEN 'checked_in' ELSE 'reset' END, 'coach');
END $$;

CREATE OR REPLACE FUNCTION public.self_checkin(_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := auth.uid(); v_code text; v_open integer; v_row record;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT checkin_code INTO v_code FROM public.ops_settings WHERE id = 1;
  IF _code IS NULL OR v_code IS NULL OR btrim(_code) <> v_code THEN RAISE EXCEPTION 'That check-in code is not valid. Scan the QR code posted at the studio.'; END IF;
  SELECT self_checkin_opens_minutes INTO v_open FROM public.app_settings WHERE id = 1;
  SELECT b.id, b.checked_in, b.schedule_id, b.environment, s.start_time, ct.name AS class_name INTO v_row
    FROM public.bookings b
    JOIN public.class_schedules s ON s.id = b.schedule_id
    JOIN public.classes c ON c.id = s.class_id
    JOIN public.class_types ct ON ct.id = c.class_type_id
   WHERE b.user_id = v_user AND b.status IN ('confirmed', 'completed') AND NOT COALESCE(c.is_online, false)
     AND COALESCE(s.status, 'scheduled') = 'scheduled'
     AND now() >= s.start_time - make_interval(mins => v_open) AND now() <= s.end_time
   ORDER BY s.start_time ASC LIMIT 1
   FOR UPDATE OF b;
  IF NOT FOUND THEN RAISE EXCEPTION 'No booked studio class is open for check-in right now. Check-in opens % minutes before class.', v_open; END IF;
  IF COALESCE(v_row.checked_in, false) THEN
    RETURN jsonb_build_object('outcome', 'already_checked_in', 'class_name', v_row.class_name, 'start_time', v_row.start_time);
  END IF;
  UPDATE public.bookings SET checked_in = true, checked_in_at = now(), status = 'completed', checkin_method = 'self', attendance_marked_by = v_user, attendance_marked_at = now() WHERE id = v_row.id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_user, 'booking.attendance', 'booking', v_row.id::text, jsonb_build_object('state', 'checked_in', 'method', 'self', 'schedule_id', v_row.schedule_id));
  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  VALUES ('class.attended', v_user, 'booking', v_row.id, jsonb_build_object('schedule_id', v_row.schedule_id, 'booking_id', v_row.id, 'environment', v_row.environment), 'class.attended:' || v_row.id::text)
  ON CONFLICT (idempotency_key) DO NOTHING;
  RETURN jsonb_build_object('outcome', 'checked_in', 'class_name', v_row.class_name, 'start_time', v_row.start_time);
END $$;

CREATE OR REPLACE FUNCTION public.kiosk_roster()
RETURNS TABLE (schedule_id uuid, class_name text, start_time timestamptz, end_time timestamptz, is_online boolean, instructor_name text, capacity integer, booking_id uuid, display_name text, checked_in boolean, booking_status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_actor uuid := auth.uid(); v_tz text;
BEGIN
  IF v_actor IS NULL OR NOT (public.has_role(v_actor, 'admin') OR public.has_role(v_actor, 'coach') OR public.has_role(v_actor, 'front_desk')) THEN RAISE EXCEPTION 'Staff access required'; END IF;
  SELECT a.timezone INTO v_tz FROM public.app_settings a WHERE a.id = 1;
  RETURN QUERY
  SELECT s.id, ct.name, s.start_time, s.end_time, COALESCE(c.is_online, false), s.instructor_name, s.capacity, b.id,
         CASE WHEN b.id IS NULL THEN NULL ELSE COALESCE(NULLIF(btrim(COALESCE(p.first_name, '') || ' ' || COALESCE(left(p.last_name, 1) || '.', '')), ''), split_part(p.email, '@', 1)) END,
         COALESCE(b.checked_in, false), b.status::text
    FROM public.class_schedules s
    JOIN public.classes c ON c.id = s.class_id
    JOIN public.class_types ct ON ct.id = c.class_type_id
    LEFT JOIN public.bookings b ON b.schedule_id = s.id AND b.status <> 'cancelled'
    LEFT JOIN public.profiles p ON p.id = b.user_id
   WHERE COALESCE(s.status, 'scheduled') = 'scheduled'
     AND (s.start_time AT TIME ZONE v_tz)::date = (now() AT TIME ZONE v_tz)::date
   ORDER BY s.start_time, p.first_name NULLS LAST, p.last_name NULLS LAST;
END $$;

CREATE OR REPLACE FUNCTION public.staff_class_roster(_schedule_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_actor uuid := auth.uid(); v_s record; v_bookings jsonb; v_wait jsonb;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT s.id, s.coach_id, c.coach_id AS class_coach_id INTO v_s FROM public.class_schedules s JOIN public.classes c ON c.id = s.class_id WHERE s.id = _schedule_id;
  IF v_s.id IS NULL THEN RAISE EXCEPTION 'Class not found'; END IF;
  IF NOT public.has_role(v_actor, 'admin') THEN
    IF NOT public.has_role(v_actor, 'coach') THEN RAISE EXCEPTION 'Coach or admin access required'; END IF;
    IF v_actor IS DISTINCT FROM v_s.coach_id AND v_actor IS DISTINCT FROM v_s.class_coach_id THEN RAISE EXCEPTION 'This class is assigned to another coach'; END IF;
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'booking_id', b.id, 'user_id', b.user_id, 'status', b.status, 'checked_in', COALESCE(b.checked_in, false), 'checkin_method', b.checkin_method,
           'name', COALESCE(NULLIF(btrim(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')), ''), p.email),
           'first_class', NOT EXISTS (SELECT 1 FROM public.bookings b2 WHERE b2.user_id = b.user_id AND b2.checked_in AND b2.id <> b.id),
           'has_health_notes', COALESCE(btrim(p.health_notes), '') <> ''
         ) ORDER BY p.first_name NULLS LAST, p.last_name NULLS LAST), '[]'::jsonb)
    INTO v_bookings
    FROM public.bookings b JOIN public.profiles p ON p.id = b.user_id
   WHERE b.schedule_id = _schedule_id AND b.status <> 'cancelled';
  SELECT COALESCE(jsonb_agg(jsonb_build_object('waitlist_id', w.id, 'position', w.position,
           'name', COALESCE(NULLIF(btrim(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')), ''), p.email)) ORDER BY w.position, w.created_at), '[]'::jsonb)
    INTO v_wait
    FROM public.waitlist w JOIN public.profiles p ON p.id = w.user_id WHERE w.schedule_id = _schedule_id;
  RETURN jsonb_build_object('bookings', v_bookings, 'waitlist', v_wait);
END $$;

CREATE OR REPLACE FUNCTION public.cancel_class_session(_schedule_id uuid, _reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_actor uuid := auth.uid(); v_s record; v_class_coach uuid; v_b record; v_w record; v_env text; v_use record; v_cancelled integer := 0; v_refunded integer := 0; v_wait integer := 0; v_reason text := btrim(COALESCE(_reason, ''));
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF length(v_reason) < 3 OR length(v_reason) > 300 THEN RAISE EXCEPTION 'Add a short reason members will see (3-300 characters)'; END IF;
  SELECT * INTO v_s FROM public.class_schedules WHERE id = _schedule_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class not found'; END IF;
  SELECT coach_id INTO v_class_coach FROM public.classes WHERE id = v_s.class_id;
  IF NOT public.has_role(v_actor, 'admin') THEN
    IF NOT public.has_role(v_actor, 'coach') OR (v_actor IS DISTINCT FROM v_s.coach_id AND v_actor IS DISTINCT FROM v_class_coach) THEN RAISE EXCEPTION 'Only an admin or the assigned coach can cancel this class'; END IF;
  END IF;
  IF v_s.status = 'cancelled' THEN RAISE EXCEPTION 'This class is already cancelled'; END IF;

  PERFORM set_config('drake.suppress_booking_event', '1', true);
  FOR v_b IN SELECT * FROM public.bookings WHERE schedule_id = _schedule_id AND status = 'confirmed' FOR UPDATE LOOP
    v_env := COALESCE(v_b.environment, 'live');
    UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), cancellation_reason = 'Class cancelled by studio: ' || v_reason WHERE id = v_b.id;
    IF COALESCE(v_b.credits_used, 0) > 0 THEN
      PERFORM pg_advisory_xact_lock(hashtextextended(v_b.user_id::text || v_env, 0));
      IF NOT EXISTS (SELECT 1 FROM public.credit_ledger WHERE reference_id = 'cancel:' || v_b.id::text AND entry_type = 'refund') THEN
        SELECT pack_id, membership_id INTO v_use FROM public.credit_ledger WHERE reference_id = 'booking:' || v_b.id::text AND entry_type = 'use' ORDER BY created_at DESC LIMIT 1;
        INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, created_by, environment, pack_id)
        VALUES (v_b.user_id, v_use.membership_id, v_b.credits_used, 'refund', 'Class cancelled by studio', 'cancel:' || v_b.id::text, v_actor, v_env, v_use.pack_id);
        PERFORM public.sync_credit_cache_internal(v_b.user_id, v_env);
        v_refunded := v_refunded + v_b.credits_used;
      END IF;
    END IF;
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES ('class.cancelled', v_b.user_id, 'booking', v_b.id, jsonb_build_object('schedule_id', _schedule_id, 'booking_id', v_b.id, 'reason', v_reason, 'refunded_credits', COALESCE(v_b.credits_used, 0)), 'class.cancelled:' || v_b.id::text)
    ON CONFLICT (idempotency_key) DO NOTHING;
    v_cancelled := v_cancelled + 1;
  END LOOP;
  PERFORM set_config('drake.suppress_booking_event', '', true);

  FOR v_w IN SELECT * FROM public.waitlist WHERE schedule_id = _schedule_id LOOP
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES ('class.cancelled', v_w.user_id, 'waitlist', v_w.id, jsonb_build_object('schedule_id', _schedule_id, 'reason', v_reason, 'waitlisted', true), 'class.cancelled:w:' || v_w.id::text)
    ON CONFLICT (idempotency_key) DO NOTHING;
    v_wait := v_wait + 1;
  END LOOP;
  DELETE FROM public.waitlist WHERE schedule_id = _schedule_id;

  UPDATE public.class_schedules SET status = 'cancelled', cancelled_at = now(), cancellation_reason = v_reason,
         booked_count = (SELECT count(*)::int FROM public.bookings WHERE schedule_id = _schedule_id AND status <> 'cancelled')
   WHERE id = _schedule_id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, reason, metadata)
  VALUES (v_actor, 'class.cancel', 'class_schedule', _schedule_id::text, v_reason, jsonb_build_object('cancelled_bookings', v_cancelled, 'refunded_credits', v_refunded, 'waitlist_notified', v_wait, 'start_time', v_s.start_time));
  RETURN jsonb_build_object('cancelled_bookings', v_cancelled, 'refunded_credits', v_refunded, 'waitlist_notified', v_wait);
END $$;

CREATE OR REPLACE FUNCTION public.update_class_session(
  _schedule_id uuid, _capacity integer DEFAULT NULL, _instructor_name text DEFAULT NULL, _coach_id uuid DEFAULT NULL, _clear_coach boolean DEFAULT false,
  _start_time timestamptz DEFAULT NULL, _end_time timestamptz DEFAULT NULL, _notes text DEFAULT NULL, _zoom_link text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_actor uuid := auth.uid(); v_s record; v_taken integer; v_new_start timestamptz; v_new_end timestamptz; v_time_changed boolean := false; v_notified integer := 0; v_promoted integer := 0; r record;
BEGIN
  IF v_actor IS NULL OR NOT public.has_role(v_actor, 'admin') THEN RAISE EXCEPTION 'Admin required'; END IF;
  SELECT * INTO v_s FROM public.class_schedules WHERE id = _schedule_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class not found'; END IF;
  IF v_s.status = 'cancelled' THEN RAISE EXCEPTION 'A cancelled class cannot be edited'; END IF;
  SELECT count(*)::int INTO v_taken FROM public.bookings WHERE schedule_id = _schedule_id AND status <> 'cancelled';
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
END $$;

CREATE OR REPLACE FUNCTION public.generate_class_sessions(_weeks integer DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE cfg record; t record; d date; v_today date; v_weeks integer; v_start timestamptz; v_count integer := 0; v_rows integer;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN RAISE EXCEPTION 'Admin required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('class-session-generator', 0));
  SELECT timezone, session_generation_weeks INTO cfg FROM public.app_settings WHERE id = 1;
  v_weeks := LEAST(GREATEST(COALESCE(_weeks, cfg.session_generation_weeks), 1), 8);
  v_today := (now() AT TIME ZONE cfg.timezone)::date;
  FOR t IN SELECT ct.*, COALESCE(c.is_online, false) AS is_online FROM public.class_templates ct JOIN public.classes c ON c.id = ct.class_id WHERE ct.is_active LOOP
    d := GREATEST(v_today, t.starts_on);
    WHILE d <= v_today + v_weeks * 7 AND (t.ends_on IS NULL OR d <= t.ends_on) LOOP
      IF extract(dow FROM d)::int = t.weekday AND (t.month_week IS NULL OR ((extract(day FROM d)::int - 1) / 7 + 1) = t.month_week) THEN
        v_start := (d + t.start_time) AT TIME ZONE cfg.timezone;
        IF v_start > now() AND NOT EXISTS (
          SELECT 1 FROM public.class_schedules s JOIN public.classes c2 ON c2.id = s.class_id
           WHERE s.start_time = v_start AND COALESCE(c2.is_online, false) = t.is_online AND s.template_id IS DISTINCT FROM t.id) THEN
          INSERT INTO public.class_schedules (class_id, coach_id, start_time, end_time, capacity, booked_count, status, template_id, instructor_name, is_recurring)
          VALUES (t.class_id, t.coach_id, v_start, v_start + make_interval(mins => t.duration_minutes), t.capacity, 0, 'scheduled', t.id, NULLIF(btrim(t.instructor_name), ''), true)
          ON CONFLICT (template_id, start_time) WHERE template_id IS NOT NULL DO NOTHING;
          GET DIAGNOSTICS v_rows = ROW_COUNT;
          v_count := v_count + v_rows;
        END IF;
      END IF;
      d := d + 1;
    END LOOP;
  END LOOP;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.enqueue_booking_domain_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF COALESCE(current_setting('drake.suppress_booking_event', true), '') = '1' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'confirmed' THEN
      INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
      VALUES ('booking.confirmed', NEW.user_id, 'booking', NEW.id, jsonb_build_object('schedule_id', NEW.schedule_id, 'booking_id', NEW.id), 'booking.confirmed:' || NEW.id::text)
      ON CONFLICT (idempotency_key) DO NOTHING;
    END IF;
  ELSIF OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'cancelled' THEN
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES ('booking.cancelled', NEW.user_id, 'booking', NEW.id, jsonb_build_object('schedule_id', NEW.schedule_id, 'booking_id', NEW.id, 'refunded_credits', COALESCE(NEW.credits_used, 0)), 'booking.cancelled:' || NEW.id::text)
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_enqueue_waitlist_promotion_event ON public.credit_ledger;
DROP FUNCTION IF EXISTS public.enqueue_waitlist_promotion_event();

CREATE OR REPLACE FUNCTION public.track_membership_status_dates()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'past_due' THEN NEW.past_due_since := COALESCE(NEW.past_due_since, now()); ELSE NEW.past_due_since := NULL; END IF;
    IF NEW.status = 'cancelled' THEN NEW.cancelled_at := COALESCE(NEW.cancelled_at, now()); END IF;
  ELSE
    IF NEW.status = 'past_due' THEN
      IF OLD.status IS DISTINCT FROM 'past_due' THEN NEW.past_due_since := now(); ELSE NEW.past_due_since := COALESCE(OLD.past_due_since, now()); END IF;
    ELSE
      NEW.past_due_since := NULL;
    END IF;
    IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN NEW.cancelled_at := COALESCE(NEW.cancelled_at, now()); END IF;
  END IF;
  IF NEW.status IS DISTINCT FROM 'paused' THEN NEW.paused_until := NULL; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_track_membership_status_dates ON public.memberships;
CREATE TRIGGER trg_track_membership_status_dates BEFORE INSERT OR UPDATE ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.track_membership_status_dates();

CREATE OR REPLACE FUNCTION public.assign_session_coach()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.coach_id IS NULL AND NEW.instructor_name IS NOT NULL THEN
    SELECT ia.coach_id INTO NEW.coach_id FROM public.instructor_assignments ia WHERE ia.instructor_key = lower(btrim(NEW.instructor_name));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_assign_session_coach ON public.class_schedules;
CREATE TRIGGER trg_assign_session_coach BEFORE INSERT OR UPDATE OF instructor_name ON public.class_schedules FOR EACH ROW EXECUTE FUNCTION public.assign_session_coach();

CREATE OR REPLACE FUNCTION public.apply_instructor_assignment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT (public.has_role(NEW.coach_id, 'coach') OR public.has_role(NEW.coach_id, 'admin')) THEN RAISE EXCEPTION 'Give this account the Coach role before assigning classes'; END IF;
  NEW.created_by := COALESCE(NEW.created_by, auth.uid());
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_validate_instructor_assignment ON public.instructor_assignments;
CREATE TRIGGER trg_validate_instructor_assignment BEFORE INSERT OR UPDATE ON public.instructor_assignments FOR EACH ROW EXECUTE FUNCTION public.apply_instructor_assignment();

CREATE OR REPLACE FUNCTION public.propagate_instructor_assignment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.class_schedules SET coach_id = NULL WHERE start_time >= now() AND coach_id = OLD.coach_id AND lower(btrim(instructor_name)) = OLD.instructor_key;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE public.class_schedules SET coach_id = NEW.coach_id
     WHERE start_time >= now() AND lower(btrim(instructor_name)) = NEW.instructor_key AND (coach_id IS NULL OR coach_id = OLD.coach_id);
  ELSE
    UPDATE public.class_schedules SET coach_id = NEW.coach_id
     WHERE start_time >= now() AND lower(btrim(instructor_name)) = NEW.instructor_key AND coach_id IS NULL;
  END IF;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'instructor.assign', 'instructor', NEW.instructor_key, jsonb_build_object('coach_id', NEW.coach_id));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_propagate_instructor_assignment ON public.instructor_assignments;
CREATE TRIGGER trg_propagate_instructor_assignment AFTER INSERT OR UPDATE OR DELETE ON public.instructor_assignments FOR EACH ROW EXECUTE FUNCTION public.propagate_instructor_assignment();

REVOKE ALL ON FUNCTION public.wallet_balance_internal(uuid, text), public.membership_pool_balance_internal(uuid, text), public.usable_pack_internal(uuid, text),
  public.pilot_access_internal(uuid), public.booking_entitlement_internal(uuid, text), public.sync_credit_cache_internal(uuid, text), public.promote_waitlist_internal(uuid),
  public.enqueue_booking_domain_event(), public.track_membership_status_dates(), public.assign_session_coach(), public.apply_instructor_assignment(), public.propagate_instructor_assignment()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.billing_wallet_breakdown(uuid, text), public.set_booking_attendance(uuid, text, text), public.self_checkin(text), public.kiosk_roster(),
  public.staff_class_roster(uuid), public.cancel_class_session(uuid, text),
  public.update_class_session(uuid, integer, text, uuid, boolean, timestamptz, timestamptz, text, text), public.generate_class_sessions(integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.billing_wallet_breakdown(uuid, text), public.set_booking_attendance(uuid, text, text), public.self_checkin(text), public.kiosk_roster(),
  public.staff_class_roster(uuid), public.cancel_class_session(uuid, text),
  public.update_class_session(uuid, integer, text, uuid, boolean, timestamptz, timestamptz, text, text), public.generate_class_sessions(integer)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wallet_balance_internal(uuid, text), public.membership_pool_balance_internal(uuid, text), public.usable_pack_internal(uuid, text),
  public.pilot_access_internal(uuid), public.booking_entitlement_internal(uuid, text), public.sync_credit_cache_internal(uuid, text), public.promote_waitlist_internal(uuid)
  TO service_role;
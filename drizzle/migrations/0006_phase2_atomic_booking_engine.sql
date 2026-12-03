CREATE OR REPLACE FUNCTION public.book_class_atomic(
  _schedule_id uuid,
  _environment text DEFAULT 'live'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_settings record;
  v_schedule record;
  v_membership record;
  v_balance integer;
  v_confirmed integer;
  v_credits_needed integer := 1;
  v_booking_id uuid;
  v_waitlist_pos integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN
    RAISE EXCEPTION 'Invalid environment';
  END IF;

  SELECT booking_window_days, booking_cutoff_minutes
    INTO v_settings
    FROM public.app_settings
   WHERE id = 1;

  SELECT * INTO v_schedule
    FROM public.class_schedules
   WHERE id = _schedule_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Class schedule not found';
  END IF;
  IF coalesce(v_schedule.status, 'scheduled') <> 'scheduled' THEN
    RAISE EXCEPTION 'Class is not open for booking';
  END IF;

  IF v_schedule.start_time > now() + make_interval(days => v_settings.booking_window_days) THEN
    RAISE EXCEPTION 'Bookings open % days before class', v_settings.booking_window_days;
  END IF;
  IF v_schedule.start_time < now() + make_interval(mins => v_settings.booking_cutoff_minutes) THEN
    RAISE EXCEPTION 'Booking closes % minutes before class starts', v_settings.booking_cutoff_minutes;
  END IF;

  IF NOT public.has_signed_required_contracts(v_user_id) THEN
    RAISE EXCEPTION 'Please sign the required studio waiver before booking';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings
     WHERE user_id = v_user_id
       AND schedule_id = _schedule_id
       AND status = 'confirmed'
  ) THEN
    RAISE EXCEPTION 'You are already booked for this class';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text || ':' || _environment));

  SELECT m.id, m.status, mp.unlimited_classes
    INTO v_membership
    FROM public.memberships m
    JOIN public.membership_plans mp ON mp.id = m.plan_id
   WHERE m.user_id = v_user_id
     AND m.environment = _environment
   ORDER BY m.created_at DESC
   LIMIT 1;

  IF v_membership.id IS NOT NULL AND v_membership.status = 'past_due' THEN
    RAISE EXCEPTION 'Your membership payment is past due. Please update your payment method.';
  END IF;

  IF v_membership.id IS NOT NULL
     AND v_membership.status = 'active'
     AND coalesce(v_membership.unlimited_classes, false) = true THEN
    v_credits_needed := 0;
  ELSE
    v_balance := public.billing_wallet_balance(v_user_id, _environment);
    IF v_balance < 1 THEN
      RAISE EXCEPTION 'No available class credits';
    END IF;
    v_credits_needed := 1;
  END IF;

  SELECT count(*)::int INTO v_confirmed
    FROM public.bookings
   WHERE schedule_id = _schedule_id
     AND status = 'confirmed';

  IF v_confirmed >= v_schedule.capacity THEN
    SELECT position INTO v_waitlist_pos
      FROM public.waitlist
     WHERE user_id = v_user_id AND schedule_id = _schedule_id;

    IF v_waitlist_pos IS NULL THEN
      SELECT coalesce(max(position), 0) + 1 INTO v_waitlist_pos
        FROM public.waitlist
       WHERE schedule_id = _schedule_id;

      INSERT INTO public.waitlist (user_id, schedule_id, position)
      VALUES (v_user_id, _schedule_id, v_waitlist_pos);
    END IF;

    RETURN jsonb_build_object(
      'outcome', 'waitlisted',
      'waitlist_position', v_waitlist_pos
    );
  END IF;

  INSERT INTO public.bookings (user_id, schedule_id, status, credits_used)
  VALUES (v_user_id, _schedule_id, 'confirmed', v_credits_needed)
  RETURNING id INTO v_booking_id;

  IF v_credits_needed > 0 THEN
    INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, environment)
    VALUES (
      v_user_id,
      v_membership.id,
      -v_credits_needed,
      'booking_deduction',
      'Class booking',
      'booking:' || v_booking_id::text,
      _environment
    );
  END IF;

  DELETE FROM public.waitlist
   WHERE user_id = v_user_id AND schedule_id = _schedule_id;

  UPDATE public.class_schedules
     SET booked_count = v_confirmed + 1
   WHERE id = _schedule_id;

  RETURN jsonb_build_object(
    'outcome', 'booked',
    'booking_id', v_booking_id,
    'credits_used', v_credits_needed
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_booking_atomic(
  _booking_id uuid,
  _environment text DEFAULT 'live',
  _reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_booking record;
  v_schedule record;
  v_refund integer := 0;
  v_wait record;
  v_wait_membership record;
  v_wait_credits integer;
  v_promoted_user uuid := NULL;
  v_promoted_booking uuid;
  v_confirmed integer;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN
    RAISE EXCEPTION 'Invalid environment';
  END IF;

  SELECT * INTO v_booking
    FROM public.bookings
   WHERE id = _booking_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_booking.user_id <> v_actor
     AND NOT public.has_role(v_actor, 'admin')
     AND NOT public.has_role(v_actor, 'coach') THEN
    RAISE EXCEPTION 'Not authorized to cancel this booking';
  END IF;

  IF v_booking.status <> 'confirmed' THEN
    RAISE EXCEPTION 'Only confirmed bookings can be cancelled';
  END IF;

  SELECT * INTO v_schedule
    FROM public.class_schedules
   WHERE id = v_booking.schedule_id
   FOR UPDATE;

  UPDATE public.bookings
     SET status = 'cancelled',
         cancelled_at = now(),
         cancellation_reason = _reason
   WHERE id = _booking_id;

  v_refund := coalesce(v_booking.credits_used, 0);
  IF v_refund > 0 THEN
    PERFORM pg_advisory_xact_lock(hashtext(v_booking.user_id::text || ':' || _environment));
    INSERT INTO public.credit_ledger (user_id, delta, entry_type, reason, reference_id, created_by, environment)
    VALUES (
      v_booking.user_id,
      v_refund,
      'booking_refund',
      'Class cancellation refund',
      'cancel:' || _booking_id::text,
      v_actor,
      _environment
    );
  END IF;

  -- Try to auto-promote the first eligible waitlisted member
  FOR v_wait IN
    SELECT * FROM public.waitlist
     WHERE schedule_id = v_booking.schedule_id
     ORDER BY position ASC, created_at ASC
     FOR UPDATE
  LOOP
    IF NOT public.has_signed_required_contracts(v_wait.user_id) THEN
      CONTINUE;
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext(v_wait.user_id::text || ':' || _environment));

    SELECT m.id, m.status, mp.unlimited_classes
      INTO v_wait_membership
      FROM public.memberships m
      JOIN public.membership_plans mp ON mp.id = m.plan_id
     WHERE m.user_id = v_wait.user_id
       AND m.environment = _environment
     ORDER BY m.created_at DESC
     LIMIT 1;

    IF v_wait_membership.id IS NOT NULL AND v_wait_membership.status = 'past_due' THEN
      CONTINUE;
    END IF;

    IF v_wait_membership.id IS NOT NULL
       AND v_wait_membership.status = 'active'
       AND coalesce(v_wait_membership.unlimited_classes, false) = true THEN
      v_wait_credits := 0;
    ELSIF public.billing_wallet_balance(v_wait.user_id, _environment) >= 1 THEN
      v_wait_credits := 1;
    ELSE
      CONTINUE;
    END IF;

    INSERT INTO public.bookings (user_id, schedule_id, status, credits_used)
    VALUES (v_wait.user_id, v_booking.schedule_id, 'confirmed', v_wait_credits)
    RETURNING id INTO v_promoted_booking;

    IF v_wait_credits > 0 THEN
      INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, environment)
      VALUES (
        v_wait.user_id,
        v_wait_membership.id,
        -v_wait_credits,
        'booking_deduction',
        'Waitlist auto-promotion',
        'booking:' || v_promoted_booking::text,
        _environment
      );
    END IF;

    DELETE FROM public.waitlist WHERE id = v_wait.id;
    v_promoted_user := v_wait.user_id;
    EXIT;
  END LOOP;

  SELECT count(*)::int INTO v_confirmed
    FROM public.bookings
   WHERE schedule_id = v_booking.schedule_id
     AND status = 'confirmed';

  UPDATE public.class_schedules
     SET booked_count = v_confirmed
   WHERE id = v_booking.schedule_id;

  RETURN jsonb_build_object(
    'outcome', 'cancelled',
    'refunded_credits', v_refund,
    'promoted_user_id', v_promoted_user
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.checkin_booking_atomic(
  _booking_id uuid,
  _checked_in boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_booking record;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF NOT public.has_role(v_actor, 'admin') AND NOT public.has_role(v_actor, 'coach') THEN
    RAISE EXCEPTION 'Coach or admin access required';
  END IF;

  SELECT * INTO v_booking
    FROM public.bookings
   WHERE id = _booking_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;
  IF v_booking.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot check in a cancelled booking';
  END IF;

  UPDATE public.bookings
     SET checked_in = _checked_in,
         checked_in_at = CASE WHEN _checked_in THEN now() ELSE NULL END,
         status = CASE WHEN _checked_in THEN 'completed'::public.booking_status ELSE 'confirmed'::public.booking_status END
   WHERE id = _booking_id;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (
    v_actor,
    'booking_checkin',
    'booking',
    _booking_id::text,
    jsonb_build_object('checked_in', _checked_in, 'schedule_id', v_booking.schedule_id)
  );

  RETURN jsonb_build_object(
    'booking_id', _booking_id,
    'checked_in', _checked_in
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.book_class_atomic(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.book_class_atomic(uuid, text) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.cancel_booking_atomic(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_booking_atomic(uuid, text, text) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.checkin_booking_atomic(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.checkin_booking_atomic(uuid, boolean) TO authenticated, service_role;
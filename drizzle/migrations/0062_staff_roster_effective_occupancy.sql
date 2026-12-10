CREATE OR REPLACE FUNCTION public.staff_class_roster(_schedule_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_actor uuid := auth.uid(); v_s record; v_bookings jsonb; v_wait jsonb;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT s.id, s.coach_id, s.booked_count, c.coach_id AS class_coach_id INTO v_s FROM public.class_schedules s JOIN public.classes c ON c.id = s.class_id WHERE s.id = _schedule_id;
  IF v_s.id IS NULL THEN RAISE EXCEPTION 'Class not found'; END IF;
  IF NOT public.has_role(v_actor, 'admin') THEN
    IF NOT public.has_role(v_actor, 'coach') THEN RAISE EXCEPTION 'Coach or admin access required'; END IF;
    IF v_actor IS DISTINCT FROM v_s.coach_id AND v_actor IS DISTINCT FROM v_s.class_coach_id THEN RAISE EXCEPTION 'This class is assigned to another coach'; END IF;
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'booking_id', b.id, 'user_id', b.user_id, 'status', b.status, 'checked_in', COALESCE(b.checked_in, false), 'checkin_method', b.checkin_method,
           'name', COALESCE(NULLIF(btrim(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')), ''), p.email),
           'first_class', i.attended_before = 0, 'attended_before', i.attended_before,
           'has_health_notes', i.health_note IS NOT NULL, 'health_note', i.health_note
         ) ORDER BY p.first_name NULLS LAST, p.last_name NULLS LAST), '[]'::jsonb)
    INTO v_bookings FROM public.bookings b JOIN public.profiles p ON p.id = b.user_id
    JOIN public.roster_intel_internal(ARRAY[_schedule_id]) i ON i.booking_id = b.id
   WHERE b.schedule_id = _schedule_id AND b.status <> 'cancelled';
  SELECT COALESCE(jsonb_agg(jsonb_build_object('waitlist_id', w.id, 'position', w.position,
           'name', COALESCE(NULLIF(btrim(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')), ''), p.email)) ORDER BY w.position, w.created_at), '[]'::jsonb)
    INTO v_wait FROM public.waitlist w JOIN public.profiles p ON p.id = w.user_id WHERE w.schedule_id = _schedule_id;
  RETURN jsonb_build_object('bookings', v_bookings, 'waitlist', v_wait, 'booked_count', v_s.booked_count);
END $function$;
REVOKE EXECUTE ON FUNCTION public.staff_class_roster(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_class_roster(uuid) TO authenticated, service_role;
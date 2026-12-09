-- 1. A member's own attendance summary (milestones and weekly streaks are derived from it in the app).
CREATE OR REPLACE FUNCTION public.member_attendance_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_user uuid := auth.uid(); v_tz text; v_week date; v_result jsonb;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT timezone INTO v_tz FROM public.app_settings WHERE id = 1;
  v_tz := COALESCE(v_tz, 'America/New_York');
  v_week := date_trunc('week', now() AT TIME ZONE v_tz)::date;
  WITH attended AS (
    SELECT cs.start_time, date_trunc('week', cs.start_time AT TIME ZONE v_tz)::date AS wk
      FROM public.bookings b JOIN public.class_schedules cs ON cs.id = b.schedule_id
     WHERE b.user_id = v_user AND (b.checked_in OR b.status = 'completed'))
  SELECT jsonb_build_object(
    'attended', (SELECT count(*) FROM attended),
    'this_month', (SELECT count(*) FROM attended WHERE start_time >= (date_trunc('month', now() AT TIME ZONE v_tz) AT TIME ZONE v_tz)),
    'last_attended_at', (SELECT max(start_time) FROM attended),
    'current_week', v_week,
    'weeks', COALESCE((SELECT jsonb_agg(w.wk ORDER BY w.wk DESC) FROM (SELECT DISTINCT wk FROM attended ORDER BY wk DESC LIMIT 104) w), '[]'::jsonb))
    INTO v_result;
  RETURN v_result;
END $function$;
REVOKE ALL ON FUNCTION public.member_attendance_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_attendance_summary() TO authenticated, service_role;

-- 2. One definition of what staff should know about each booked member; never callable from the browser.
CREATE OR REPLACE FUNCTION public.roster_intel_internal(_schedule_ids uuid[])
 RETURNS TABLE(schedule_id uuid, booking_id uuid, user_id uuid, attended_before integer, health_note text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT b.schedule_id, b.id, b.user_id,
         (SELECT count(*)::int FROM public.bookings b2 JOIN public.class_schedules s2 ON s2.id = b2.schedule_id
           WHERE b2.user_id = b.user_id AND b2.id <> b.id AND (b2.checked_in OR b2.status = 'completed') AND s2.start_time < s.start_time),
         NULLIF(btrim(p.health_notes), '')
    FROM public.bookings b
    JOIN public.class_schedules s ON s.id = b.schedule_id
    JOIN public.profiles p ON p.id = b.user_id
   WHERE b.schedule_id = ANY(_schedule_ids) AND b.status <> 'cancelled'
$function$;
REVOKE ALL ON FUNCTION public.roster_intel_internal(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.roster_intel_internal(uuid[]) TO service_role;

-- 3. The roster keeps its existing fields and access rule, and adds the class number and the health note.
CREATE OR REPLACE FUNCTION public.staff_class_roster(_schedule_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
           'first_class', i.attended_before = 0,
           'attended_before', i.attended_before,
           'has_health_notes', i.health_note IS NOT NULL,
           'health_note', i.health_note
         ) ORDER BY p.first_name NULLS LAST, p.last_name NULLS LAST), '[]'::jsonb)
    INTO v_bookings
    FROM public.bookings b
    JOIN public.profiles p ON p.id = b.user_id
    JOIN public.roster_intel_internal(ARRAY[_schedule_id]) i ON i.booking_id = b.id
   WHERE b.schedule_id = _schedule_id AND b.status <> 'cancelled';
  SELECT COALESCE(jsonb_agg(jsonb_build_object('waitlist_id', w.id, 'position', w.position,
           'name', COALESCE(NULLIF(btrim(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')), ''), p.email)) ORDER BY w.position, w.created_at), '[]'::jsonb)
    INTO v_wait
    FROM public.waitlist w JOIN public.profiles p ON p.id = w.user_id WHERE w.schedule_id = _schedule_id;
  RETURN jsonb_build_object('bookings', v_bookings, 'waitlist', v_wait);
END $function$;

-- 4. Counts only, for the classes the caller is allowed to run; other classes are left out rather than revealed.
CREATE OR REPLACE FUNCTION public.staff_roster_flags(_schedule_ids uuid[])
 RETURNS TABLE(schedule_id uuid, first_timers integer, health_notes integer, class_numbers integer[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT i.schedule_id, (count(*) FILTER (WHERE i.attended_before = 0))::int, count(i.health_note)::int, array_agg(i.attended_before + 1)
    FROM public.roster_intel_internal(ARRAY(SELECT ids.id FROM unnest(_schedule_ids[1:60]) AS ids(id) WHERE public.can_run_class(ids.id))) i
   GROUP BY i.schedule_id
$function$;
REVOKE ALL ON FUNCTION public.staff_roster_flags(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_roster_flags(uuid[]) TO authenticated, service_role;

-- 5. Owner's Today numbers: past-due members carry a phone number so the owner can call from the list.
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
           (SELECT count(*) FROM public.waitlist w WHERE w.schedule_id = cs.id) AS waitlist
      FROM public.class_schedules cs LEFT JOIN public.classes c ON c.id = cs.class_id LEFT JOIN public.class_types ct ON ct.id = c.class_type_id
     WHERE cs.start_time >= (SELECT starts FROM day) AND cs.start_time < (SELECT starts FROM day) + interval '1 day')
  SELECT jsonb_build_object(
    'classes', COALESCE((SELECT jsonb_agg(to_jsonb(today) ORDER BY today.start_time) FROM today), '[]'::jsonb),
    'hold_requests', (SELECT count(*) FROM public.membership_holds WHERE status = 'requested'),
    'consultation_requests', (SELECT count(*) FROM public.consultation_requests WHERE status = 'new'),
    'failed_messages', (SELECT count(*) FROM public.domain_events WHERE status = 'failed' AND created_at > now() - interval '48 hours'),
    'outstanding_cents', (SELECT COALESCE(sum(amount_due - amount_paid), 0) FROM public.invoices WHERE environment = _env AND status = 'open' AND amount_due > amount_paid),
    'past_due', COALESCE((SELECT jsonb_agg(jsonb_build_object('user_id', m.user_id, 'member', trim(COALESCE(pr.first_name, '') || ' ' || COALESCE(pr.last_name, '')), 'email', pr.email, 'phone', NULLIF(btrim(pr.phone), ''), 'since', m.past_due_since, 'plan', p.name) ORDER BY m.past_due_since)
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

-- 6. Owners can clear a website enquiry from their list; nothing else about it can change.
ALTER TABLE public.contact_submissions ADD CONSTRAINT contact_submissions_status_check CHECK (status IN ('new', 'handled'));
GRANT UPDATE (status) ON public.contact_submissions TO authenticated;
CREATE POLICY "Admins can update submission status" ON public.contact_submissions FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
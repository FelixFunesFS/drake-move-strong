ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = '';
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = '';
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = '';
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = '';

DROP POLICY "Anyone can view schedules" ON public.class_schedules;

CREATE POLICY "Visitors can view current and upcoming sessions"
  ON public.class_schedules
  FOR SELECT
  TO anon
  USING (start_time >= now() - interval '7 days');

CREATE POLICY "Members can view current sessions and their own history"
  ON public.class_schedules
  FOR SELECT
  TO authenticated
  USING (
    start_time >= now() - interval '7 days'
    OR id IN (SELECT b.schedule_id FROM public.bookings b WHERE b.user_id = (SELECT auth.uid()))
    OR id IN (SELECT w.schedule_id FROM public.waitlist w WHERE w.user_id = (SELECT auth.uid()))
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (SELECT public.has_role((SELECT auth.uid()), 'coach'::public.app_role))
    OR (SELECT public.has_role((SELECT auth.uid()), 'front_desk'::public.app_role))
  );
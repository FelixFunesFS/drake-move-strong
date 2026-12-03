-- The public site only needs to know which schedule to show.
CREATE FUNCTION public.public_schedule_source()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN (SELECT public_schedule_source FROM public.app_settings WHERE id = 1) = 'native' THEN 'native' ELSE 'punchpass' END;
$$;
REVOKE ALL ON FUNCTION public.public_schedule_source() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_schedule_source() TO anon, authenticated, service_role;

DROP POLICY "Anyone can read app settings" ON public.app_settings;
CREATE POLICY "Admins can read app settings" ON public.app_settings FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
REVOKE SELECT ON public.app_settings FROM anon;

-- The assistant's notes are read by its service only.
DROP POLICY "Anyone can view chatbot knowledge" ON public.chatbot_knowledge;
REVOKE SELECT ON public.chatbot_knowledge FROM anon;

-- Contact entries are written by the contact form service after its spam checks.
DROP POLICY "Anyone can submit contact form" ON public.contact_submissions;
REVOKE INSERT ON public.contact_submissions FROM anon, authenticated;
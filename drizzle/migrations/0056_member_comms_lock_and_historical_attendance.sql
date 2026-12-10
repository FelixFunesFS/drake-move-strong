ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS member_communications_locked boolean NOT NULL DEFAULT true;
CREATE TABLE public.historical_attendance (
  email text PRIMARY KEY CHECK (email = lower(email)),
  full_name text,
  classes integer NOT NULL DEFAULT 0 CHECK (classes BETWEEN 0 AND 5000),
  first_attended date,
  last_attended date,
  source text NOT NULL DEFAULT 'punchpass_attendance_export',
  imported_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.historical_attendance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historical_attendance FROM anon, authenticated;
GRANT SELECT ON public.historical_attendance TO authenticated;
CREATE POLICY "Admins read historical attendance" ON public.historical_attendance FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE OR REPLACE FUNCTION public.prior_classes_internal(_user_id uuid)
 RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT GREATEST(
    COALESCE((SELECT max(GREATEST(prior_classes, 0)) FROM public.member_imports WHERE claimed_by = _user_id AND status = 'claimed'), 0),
    COALESCE((SELECT h.classes FROM public.historical_attendance h JOIN auth.users u ON lower(u.email) = h.email WHERE u.id = _user_id AND u.email_confirmed_at IS NOT NULL), 0)
  )::int;
$$;
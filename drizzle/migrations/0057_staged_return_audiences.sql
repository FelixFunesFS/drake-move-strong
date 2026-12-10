CREATE TABLE public.winback_contacts (
 contact_key text PRIMARY KEY,
 email text,
 full_name text NOT NULL DEFAULT '',
 phone text,
 source text NOT NULL,
 last_attended date,
 classes integer NOT NULL DEFAULT 0 CHECK(classes >= 0),
 segment text NOT NULL CHECK(segment IN ('warm','recent','archive','legacy','active')),
 review_status text NOT NULL DEFAULT 'pending' CHECK(review_status IN ('pending','excluded_active','no_email')),
 imported_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.winback_contacts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.winback_contacts TO authenticated;
GRANT ALL ON public.winback_contacts TO service_role;
ALTER TABLE public.winback_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners review staged return audiences" ON public.winback_contacts FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX winback_contacts_segment_idx ON public.winback_contacts(segment,full_name);
COMMENT ON TABLE public.winback_contacts IS 'Private planning audience only. Historical attendance is not marketing consent. No enrollment or send trigger.';
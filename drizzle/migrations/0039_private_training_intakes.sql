CREATE TABLE public.client_intakes (
 id uuid PRIMARY KEY,
 user_id uuid REFERENCES public.profiles(id),
 name text NOT NULL,
 email text NOT NULL,
 phone text NOT NULL DEFAULT '',
 answers jsonb NOT NULL,
 pdf_path text NOT NULL UNIQUE,
 content_hash text NOT NULL,
 schema_version integer NOT NULL DEFAULT 1,
 identity_verified boolean NOT NULL DEFAULT false,
 studio_email_sent boolean NOT NULL DEFAULT false,
 client_email_sent boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.client_intakes FROM anon, authenticated;
GRANT SELECT ON public.client_intakes TO authenticated;
GRANT ALL ON public.client_intakes TO service_role;
ALTER TABLE public.client_intakes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own or assigned intake" ON public.client_intakes FOR SELECT TO authenticated USING (
 user_id = auth.uid() OR public.has_role(auth.uid(), 'admin') OR
 (public.has_role(auth.uid(), 'coach') AND EXISTS (SELECT 1 FROM public.member_workout_plans p WHERE p.user_id = client_intakes.user_id AND p.coach_id = auth.uid() AND p.status = 'active'))
);
CREATE INDEX client_intakes_member_date ON public.client_intakes(user_id, created_at DESC);
CREATE INDEX client_intakes_email ON public.client_intakes(lower(email));
CREATE POLICY "Read authorized intake PDF" ON storage.objects FOR SELECT TO authenticated USING (
 bucket_id = 'client-intakes' AND EXISTS (SELECT 1 FROM public.client_intakes i WHERE i.pdf_path = name)
);
CREATE FUNCTION public.save_client_intake_internal(_id uuid, _name text, _email text, _phone text, _answers jsonb, _hash text, _verified_user uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_existing public.client_intakes%ROWTYPE; v_user uuid; v_verified boolean := false;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service access required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(lower(_email), 71));
 SELECT * INTO v_existing FROM public.client_intakes WHERE id = _id;
 IF FOUND THEN
   IF v_existing.content_hash <> _hash THEN RAISE EXCEPTION 'Submission conflict'; END IF;
   RETURN v_existing.id;
 END IF;
 IF (SELECT count(*) FROM public.client_intakes WHERE lower(email) = lower(_email) AND created_at > now() - interval '1 day') >= 5 THEN RAISE EXCEPTION 'Too many submissions'; END IF;
 SELECT u.id INTO v_user FROM auth.users u JOIN public.profiles p ON p.id = u.id
 WHERE lower(u.email) = lower(_email) AND u.email_confirmed_at IS NOT NULL AND p.email NOT LIKE '%@deleted.invalid' LIMIT 1;
 v_verified := v_user IS NOT NULL AND v_user = _verified_user;
 INSERT INTO public.client_intakes(id, user_id, name, email, phone, answers, pdf_path, content_hash, identity_verified)
 VALUES (_id, v_user, _name, lower(_email), _phone, _answers, _id::text || '/signed.pdf', _hash, v_verified);
 RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.save_client_intake_internal(uuid,text,text,text,jsonb,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_client_intake_internal(uuid,text,text,text,jsonb,text,uuid) TO service_role;
CREATE FUNCTION public.link_client_intakes_on_confirmation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.email_confirmed_at IS NOT NULL AND EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id AND email NOT LIKE '%@deleted.invalid') THEN
 UPDATE public.client_intakes SET user_id = NEW.id WHERE user_id IS NULL AND lower(email) = lower(NEW.email);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.link_client_intakes_on_confirmation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER link_training_intakes AFTER INSERT OR UPDATE OF email_confirmed_at, email ON auth.users FOR EACH ROW EXECUTE FUNCTION public.link_client_intakes_on_confirmation();
CREATE FUNCTION public.remove_intakes_on_anonymization() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.email LIKE '%@deleted.invalid' AND OLD.email NOT LIKE '%@deleted.invalid' THEN
 DELETE FROM public.client_intakes WHERE user_id = OLD.id OR (user_id IS NULL AND lower(email) = lower(OLD.email));
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.remove_intakes_on_anonymization() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER remove_training_intakes AFTER UPDATE OF email ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.remove_intakes_on_anonymization();
DO $$
DECLARE v_definition text;
BEGIN
 SELECT pg_get_functiondef('public.export_member_data(uuid)'::regprocedure) INTO v_definition;
 IF position('RETURN v_result;' in v_definition) = 0 THEN RAISE EXCEPTION 'Export function changed'; END IF;
 v_definition := replace(v_definition, 'RETURN v_result;', 'RETURN v_result || jsonb_build_object(''training_intakes'', COALESCE((SELECT jsonb_agg(jsonb_build_object(''submitted_at'', i.created_at, ''answers'', i.answers, ''schema_version'', i.schema_version) ORDER BY i.created_at) FROM public.client_intakes i WHERE i.user_id = v_target), ''[]''::jsonb));');
 EXECUTE v_definition;
END $$;
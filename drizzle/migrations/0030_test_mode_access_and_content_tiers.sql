-- 1. Accounts that may use test mode (sandbox payments and bookings).
CREATE TABLE public.test_accounts (
  email text PRIMARY KEY CHECK (email = lower(btrim(email)) AND email <> ''),
  note text,
  added_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.test_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.test_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.test_accounts TO authenticated;
GRANT ALL ON public.test_accounts TO service_role;
CREATE POLICY "Admins can manage test accounts" ON public.test_accounts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
INSERT INTO public.test_accounts (email, note) VALUES ('felixfunes2001.ff@gmail.com', 'Demo account') ON CONFLICT (email) DO NOTHING;

-- Live is open to everyone (pilot mode is checked separately); test mode only to staff and listed test accounts.
CREATE FUNCTION public.environment_access_internal(_user_id uuid, _environment text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user_id IS NOT NULL AND (_environment = 'live' OR (_environment = 'sandbox' AND (
    public.has_role(_user_id, 'admin') OR public.has_role(_user_id, 'coach') OR public.has_role(_user_id, 'front_desk')
    OR EXISTS (SELECT 1 FROM auth.users u JOIN public.test_accounts t ON t.email = lower(u.email)
                WHERE u.id = _user_id AND u.email_confirmed_at IS NOT NULL))));
$$;
REVOKE ALL ON FUNCTION public.environment_access_internal(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.environment_access_internal(uuid, text) TO service_role;

-- 2. The pilot list is matched on the confirmed sign-in email, which a member cannot edit.
CREATE OR REPLACE FUNCTION public.pilot_access_internal(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT COALESCE((SELECT pilot_mode FROM public.app_settings WHERE id = 1), false)
      OR public.has_role(_user_id, 'admin') OR public.has_role(_user_id, 'coach')
      OR EXISTS (SELECT 1 FROM auth.users u JOIN public.pilot_members pm ON pm.email = lower(u.email)
                  WHERE u.id = _user_id AND u.email_confirmed_at IS NOT NULL);
$$;

CREATE FUNCTION public.protect_profile_email()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- The profile email is where studio messages go; only an admin or the service may change it.
  IF NEW.email IS DISTINCT FROM OLD.email AND auth.uid() IS NOT NULL AND auth.role() IS DISTINCT FROM 'service_role'
     AND NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN
    NEW.email := OLD.email;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.protect_profile_email() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_profile_email BEFORE UPDATE OF email ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_email();

-- 3. Add the test-mode check to booking, purchase and carry-over, keeping every other line of those functions as it is.
DO $$
DECLARE
  v_def text; v_new text;
  c_anchor constant text := 'IF _environment NOT IN (''sandbox'', ''live'') THEN RAISE EXCEPTION ''Invalid environment''; END IF;';
  c_refuse constant text := 'RAISE EXCEPTION ''Test mode is only available to studio test accounts.'';';
  c_reserve constant text := '(IF\s+_environment\s+=\s+''live''\s+AND\s+NOT\s+public\.pilot_access_internal\(_user_id\)\s+THEN)';
BEGIN
  v_def := pg_get_functiondef('public.book_class_atomic(uuid, text)'::regprocedure);
  IF position('environment_access_internal' IN v_def) = 0 THEN
    IF (length(v_def) - length(replace(v_def, c_anchor, ''))) <> length(c_anchor) THEN RAISE EXCEPTION 'book_class_atomic: expected exactly one environment check'; END IF;
    v_new := replace(v_def, c_anchor, c_anchor || ' IF NOT public.environment_access_internal(v_user, _environment) THEN ' || c_refuse || ' END IF;');
    EXECUTE v_new;
  END IF;

  v_def := pg_get_functiondef('public.claim_member_import(text)'::regprocedure);
  IF position('environment_access_internal' IN v_def) = 0 THEN
    IF (length(v_def) - length(replace(v_def, c_anchor, ''))) <> length(c_anchor) THEN RAISE EXCEPTION 'claim_member_import: expected exactly one environment check'; END IF;
    v_new := replace(v_def, c_anchor, c_anchor || ' IF NOT public.environment_access_internal(v_uid, _environment) THEN RETURN jsonb_build_object(''claimed'', false); END IF;');
    EXECUTE v_new;
  END IF;

  v_def := pg_get_functiondef('public.reserve_billing_checkout(uuid, text, text)'::regprocedure);
  IF position('environment_access_internal' IN v_def) = 0 THEN
    IF regexp_count(v_def, c_reserve) <> 1 THEN RAISE EXCEPTION 'reserve_billing_checkout: expected exactly one pilot check'; END IF;
    v_new := regexp_replace(v_def, c_reserve, 'IF NOT public.environment_access_internal(_user_id, _environment) THEN ' || c_refuse || ' END IF; \1');
    EXECUTE v_new;
  END IF;
END $$;

-- 4. What a plan unlocks is a property of the plan, not of its name.
ALTER TABLE public.membership_plans ADD COLUMN vip_access boolean NOT NULL DEFAULT false;
UPDATE public.membership_plans SET vip_access = true WHERE name = 'VIP Unlimited' OR billing_price_key = 'drake_longevity_four_week';

CREATE OR REPLACE FUNCTION public.can_access_video(_user_id uuid, _access_level public.video_access_level)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_member boolean; v_vip boolean;
BEGIN
  IF _access_level = 'public' THEN RETURN true; END IF;
  IF _user_id IS NULL THEN RETURN false; END IF;
  -- A member may only ask about themselves.
  IF auth.role() IS DISTINCT FROM 'service_role' AND auth.uid() IS DISTINCT FROM _user_id
     AND NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN
    RETURN false;
  END IF;
  SELECT count(*) > 0, COALESCE(bool_or(mp.vip_access), false) INTO v_member, v_vip
    FROM public.memberships m JOIN public.membership_plans mp ON mp.id = m.plan_id
   WHERE m.user_id = _user_id AND m.status IN ('active', 'past_due');
  RETURN v_member AND (_access_level = 'member' OR v_vip);
END $$;

-- 5. Trigger routines are not part of the API.
REVOKE ALL ON FUNCTION public.audit_billing_settings() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enqueue_membership_dunning_event() FROM PUBLIC, anon, authenticated;
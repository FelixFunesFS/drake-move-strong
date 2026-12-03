INSERT INTO public.credit_products (product_key, name, description, credits, valid_days, price_cents, is_active, sort_order)
VALUES ('punchpass_transfer', 'PunchPass balance transfer', 'Classes carried over from PunchPass. Not for sale.', 1, 180, 0, false, 99)
ON CONFLICT (product_key) DO NOTHING;

CREATE TABLE public.member_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL,
  environment text NOT NULL CHECK (environment IN ('sandbox', 'live')),
  email text NOT NULL CHECK (email = lower(btrim(email)) AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  first_name text,
  last_name text,
  phone text,
  plan_key text CHECK (plan_key IN ('drake_foundation_four_week', 'drake_longevity_four_week')),
  credits integer NOT NULL DEFAULT 0 CHECK (credits BETWEEN 0 AND 200),
  next_billing_date date,
  credits_expire_on date,
  source_pass text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'invited', 'claimed')),
  invited_at timestamptz,
  invite_count integer NOT NULL DEFAULT 0,
  claimed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  claimed_at timestamptz,
  pack_id uuid REFERENCES public.credit_packs(id) ON DELETE SET NULL,
  billing_started_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (environment, email),
  CHECK (plan_key IS NULL OR next_billing_date IS NOT NULL)
);
CREATE INDEX member_imports_claimed_by_idx ON public.member_imports (claimed_by);
CREATE INDEX member_imports_pack_id_idx ON public.member_imports (pack_id);
CREATE INDEX member_imports_status_idx ON public.member_imports (environment, status);

REVOKE ALL ON public.member_imports FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.member_imports TO authenticated;
GRANT ALL ON public.member_imports TO service_role;
ALTER TABLE public.member_imports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view member imports" ON public.member_imports FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Members can view their own transferred membership" ON public.member_imports FOR SELECT TO authenticated USING (claimed_by = auth.uid());

CREATE FUNCTION public.admin_import_members(_environment text, _rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_batch uuid := gen_random_uuid(); r jsonb; v_email text; v_plan text; v_credits integer; v_next date; v_exp date;
  v_today date; v_existing record; v_inserted integer := 0; v_updated integer := 0; v_skipped jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
  IF _rows IS NULL OR jsonb_typeof(_rows) <> 'array' OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Import between 1 and 1000 members at a time';
  END IF;
  SELECT (now() AT TIME ZONE COALESCE(timezone, 'America/New_York'))::date INTO v_today FROM public.app_settings WHERE id = 1;
  v_today := COALESCE(v_today, current_date);
  FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP
    v_email := lower(btrim(COALESCE(r->>'email', '')));
    IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' OR length(v_email) > 254 THEN
      v_skipped := v_skipped || jsonb_build_object('email', left(v_email, 254), 'reason', 'Email address is not valid'); CONTINUE;
    END IF;
    v_plan := NULLIF(r->>'plan_key', '');
    IF v_plan IS NOT NULL AND v_plan NOT IN ('drake_foundation_four_week', 'drake_longevity_four_week') THEN
      v_skipped := v_skipped || jsonb_build_object('email', v_email, 'reason', 'Plan is not recognised'); CONTINUE;
    END IF;
    BEGIN
      v_next := NULLIF(r->>'next_billing_date', '')::date;
      v_exp := NULLIF(r->>'credits_expire_on', '')::date;
      v_credits := COALESCE(NULLIF(r->>'credits', '')::integer, 0);
    EXCEPTION WHEN OTHERS THEN
      v_skipped := v_skipped || jsonb_build_object('email', v_email, 'reason', 'A date or class count could not be read'); CONTINUE;
    END;
    IF v_plan = 'drake_longevity_four_week' THEN v_credits := 0; END IF;
    IF v_credits < 0 OR v_credits > 200 THEN
      v_skipped := v_skipped || jsonb_build_object('email', v_email, 'reason', 'Remaining classes must be between 0 and 200'); CONTINUE;
    END IF;
    IF v_plan IS NOT NULL AND v_next IS NULL THEN
      v_skipped := v_skipped || jsonb_build_object('email', v_email, 'reason', 'Renewal date is missing'); CONTINUE;
    END IF;
    IF v_plan IS NOT NULL AND (v_next < v_today OR v_next > v_today + 92) THEN
      v_skipped := v_skipped || jsonb_build_object('email', v_email, 'reason', 'Renewal date must be between today and 3 months from now'); CONTINUE;
    END IF;
    IF v_exp IS NOT NULL AND v_exp < v_today THEN
      v_skipped := v_skipped || jsonb_build_object('email', v_email, 'reason', 'These classes have already expired'); CONTINUE;
    END IF;
    IF v_plan IS NULL AND v_credits = 0 THEN
      v_skipped := v_skipped || jsonb_build_object('email', v_email, 'reason', 'Nothing to carry over'); CONTINUE;
    END IF;
    IF v_plan IS NULL THEN v_next := NULL; END IF;

    SELECT i.id, i.status INTO v_existing FROM public.member_imports i WHERE i.environment = _environment AND i.email = v_email FOR UPDATE;
    IF v_existing.status = 'claimed' THEN
      v_skipped := v_skipped || jsonb_build_object('email', v_email, 'reason', 'Already activated in the new app'); CONTINUE;
    END IF;
    IF v_existing.id IS NOT NULL THEN
      UPDATE public.member_imports
         SET batch_id = v_batch, first_name = NULLIF(left(btrim(COALESCE(r->>'first_name', '')), 80), ''), last_name = NULLIF(left(btrim(COALESCE(r->>'last_name', '')), 80), ''),
             phone = NULLIF(left(btrim(COALESCE(r->>'phone', '')), 30), ''), plan_key = v_plan, credits = v_credits, next_billing_date = v_next,
             credits_expire_on = v_exp, source_pass = NULLIF(left(btrim(COALESCE(r->>'source_pass', '')), 120), ''), updated_at = now()
       WHERE id = v_existing.id;
      v_updated := v_updated + 1;
    ELSE
      INSERT INTO public.member_imports (batch_id, environment, email, first_name, last_name, phone, plan_key, credits, next_billing_date, credits_expire_on, source_pass, created_by)
      VALUES (v_batch, _environment, v_email, NULLIF(left(btrim(COALESCE(r->>'first_name', '')), 80), ''), NULLIF(left(btrim(COALESCE(r->>'last_name', '')), 80), ''),
              NULLIF(left(btrim(COALESCE(r->>'phone', '')), 30), ''), v_plan, v_credits, v_next, v_exp, NULLIF(left(btrim(COALESCE(r->>'source_pass', '')), 120), ''), auth.uid());
      v_inserted := v_inserted + 1;
    END IF;
  END LOOP;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'member_import.batch', 'member_import', v_batch::text,
          jsonb_build_object('environment', _environment, 'imported', v_inserted, 'updated', v_updated, 'skipped', jsonb_array_length(v_skipped)));
  RETURN jsonb_build_object('batch_id', v_batch, 'imported', v_inserted, 'updated', v_updated, 'skipped', v_skipped);
END $$;

CREATE FUNCTION public.admin_remove_member_import(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.member_imports%ROWTYPE;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
  SELECT * INTO v_row FROM public.member_imports WHERE id = _id FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'This person is no longer on the list'; END IF;
  IF v_row.status = 'claimed' THEN RAISE EXCEPTION 'This member has already activated. Adjust their classes from their member page instead.'; END IF;
  DELETE FROM public.member_imports WHERE id = _id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'member_import.removed', 'member_import', _id::text, jsonb_build_object('email', v_row.email, 'environment', v_row.environment));
END $$;

CREATE FUNCTION public.admin_queue_import_invites(_environment text, _ids uuid[] DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_count integer := 0;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
  FOR r IN
    SELECT i.id, i.invite_count FROM public.member_imports i
     WHERE i.environment = _environment AND i.status IN ('pending', 'invited')
       AND ((_ids IS NULL AND i.status = 'pending') OR i.id = ANY(_ids))
       AND (i.invited_at IS NULL OR i.invited_at < now() - interval '20 hours')
     ORDER BY i.created_at LIMIT 500 FOR UPDATE
  LOOP
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES ('migration.invite', NULL, 'member_import', r.id, jsonb_build_object('import_id', r.id, 'environment', _environment),
            'migration.invite:' || r.id::text || ':' || (r.invite_count + 1)::text)
    ON CONFLICT (idempotency_key) DO NOTHING;
    UPDATE public.member_imports SET status = 'invited', invited_at = now(), invite_count = invite_count + 1, updated_at = now() WHERE id = r.id;
    v_count := v_count + 1;
  END LOOP;
  IF v_count > 0 THEN
    INSERT INTO public.audit_log (actor_id, action, target_type, metadata)
    VALUES (auth.uid(), 'member_import.invited', 'member_import', jsonb_build_object('environment', _environment, 'invites', v_count));
  END IF;
  RETURN v_count;
END $$;

CREATE FUNCTION public.claim_member_import(_environment text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid(); v_email text; v_row public.member_imports%ROWTYPE; v_pack uuid; v_until date; v_exp timestamptz; v_tz text; v_granted integer := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
  -- Only a confirmed email address proves the account belongs to the PunchPass member.
  SELECT lower(u.email) INTO v_email FROM auth.users u WHERE u.id = v_uid AND u.email_confirmed_at IS NOT NULL;
  IF v_email IS NULL THEN RETURN jsonb_build_object('claimed', false); END IF;
  -- Same wallet lock as booking and billing, taken before the row so the two can never wait on each other.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_uid::text || _environment, 0));
  SELECT * INTO v_row FROM public.member_imports WHERE environment = _environment AND email = v_email AND status IN ('pending', 'invited') FOR UPDATE;
  IF v_row.id IS NULL THEN RETURN jsonb_build_object('claimed', false); END IF;

  IF v_row.credits > 0 THEN
    SELECT timezone INTO v_tz FROM public.app_settings WHERE id = 1;
    v_until := COALESCE(v_row.credits_expire_on, v_row.next_billing_date);
    v_exp := CASE WHEN v_until IS NULL THEN now() + interval '180 days'
                  ELSE ((v_until + 1)::timestamp AT TIME ZONE COALESCE(v_tz, 'America/New_York')) END;
    IF v_exp > now() THEN
      INSERT INTO public.credit_packs (user_id, environment, product_key, credits_total, expires_at, source_reference)
      VALUES (v_uid, _environment, 'punchpass_transfer', v_row.credits, v_exp, 'import:' || v_row.id::text)
      ON CONFLICT (source_reference) DO NOTHING RETURNING id INTO v_pack;
      IF v_pack IS NOT NULL THEN
        INSERT INTO public.credit_ledger (user_id, delta, entry_type, reason, reference_id, environment, pack_id)
        VALUES (v_uid, v_row.credits, 'grant', 'PunchPass balance transfer', 'pack:' || v_pack::text, _environment, v_pack);
        v_granted := v_row.credits;
      END IF;
    END IF;
  END IF;

  UPDATE public.profiles
     SET first_name = COALESCE(NULLIF(btrim(first_name), ''), v_row.first_name),
         last_name = COALESCE(NULLIF(btrim(last_name), ''), v_row.last_name),
         phone = COALESCE(NULLIF(btrim(phone), ''), v_row.phone)
   WHERE id = v_uid;
  UPDATE public.member_imports SET status = 'claimed', claimed_by = v_uid, claimed_at = now(), pack_id = v_pack, updated_at = now() WHERE id = v_row.id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_uid, 'member_import.claimed', 'member_import', v_row.id::text,
          jsonb_build_object('environment', _environment, 'credits', v_granted, 'plan_key', v_row.plan_key, 'next_billing_date', v_row.next_billing_date));
  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  VALUES ('migration.claimed', v_uid, 'member_import', v_row.id, jsonb_build_object('import_id', v_row.id, 'environment', _environment), 'migration.claimed:' || v_row.id::text)
  ON CONFLICT (idempotency_key) DO NOTHING;
  RETURN jsonb_build_object('claimed', true, 'credits', v_granted, 'plan_key', v_row.plan_key, 'next_billing_date', v_row.next_billing_date);
END $$;

CREATE FUNCTION public.mark_import_billing_started()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.stripe_subscription_id IS NOT NULL THEN
    UPDATE public.member_imports i SET billing_started_at = now(), updated_at = now()
      FROM public.membership_plans p
     WHERE p.id = NEW.plan_id AND i.claimed_by = NEW.user_id AND i.environment = NEW.environment
       AND i.plan_key = p.billing_price_key AND i.billing_started_at IS NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER mark_import_billing_started AFTER INSERT ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.mark_import_billing_started();

REVOKE ALL ON FUNCTION public.admin_import_members(text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_remove_member_import(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_queue_import_invites(text, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_member_import(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_import_billing_started() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_import_members(text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_remove_member_import(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_queue_import_invites(text, uuid[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_member_import(text) TO authenticated, service_role;

INSERT INTO public.message_templates (key, name, category, subject, heading, body, cta_label, cta_path, sms_body, is_active) VALUES
('migration.invite', 'PunchPass move: activation invite', 'essential',
 'Your Drake Fitness membership is moving to our new app',
 'Activate your new member app',
 E'Hi {{first_name}},\n\nWe are moving class booking and memberships from PunchPass to our own Drake Fitness app. Setting up takes about two minutes, and everything you already have comes with you.\n\n{{transfer_line}}\n\n{{billing_line}}\n\nCreate your account with this email address ({{recipient_email}}) so we can match you to your membership. Then book classes, see your schedule and manage your membership in one place.\n\nQuestions? Reply to this email or call (843) 817-5420.',
 'Activate my account', 'activate', NULL, true),
('migration.claimed', 'PunchPass move: activation confirmed', 'essential',
 'You are all set in the new Drake Fitness app',
 'Your membership has moved over',
 E'Hi {{first_name}},\n\nYour new account is active.\n\n{{transfer_line}}\n\n{{billing_line}}\n\nYou can book classes up to 30 days ahead, right up to 15 minutes before class starts.',
 'Open my account', '/member/billing', NULL, true)
ON CONFLICT (key) DO NOTHING;
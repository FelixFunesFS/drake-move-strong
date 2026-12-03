CREATE OR REPLACE FUNCTION public.claim_member_import(_environment text)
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
    -- Good through the last second of that day in studio time, so "use by" names the same day the member was told.
    v_exp := CASE WHEN v_until IS NULL THEN now() + interval '180 days'
                  ELSE ((v_until + 1)::timestamp AT TIME ZONE COALESCE(v_tz, 'America/New_York')) - interval '1 second' END;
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
CREATE OR REPLACE FUNCTION public.admin_import_members(_environment text, _rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_batch uuid := gen_random_uuid(); r jsonb; v_email text; v_plan text; v_credits integer; v_next date; v_exp date; v_prior integer;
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
      v_prior := LEAST(GREATEST(COALESCE(NULLIF(r->>'prior_classes', '')::integer, 0), 0), 5000);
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
             credits_expire_on = v_exp, prior_classes = v_prior, source_pass = NULLIF(left(btrim(COALESCE(r->>'source_pass', '')), 120), ''), updated_at = now()
       WHERE id = v_existing.id;
      v_updated := v_updated + 1;
    ELSE
      INSERT INTO public.member_imports (batch_id, environment, email, first_name, last_name, phone, plan_key, credits, next_billing_date, credits_expire_on, prior_classes, source_pass, created_by)
      VALUES (v_batch, _environment, v_email, NULLIF(left(btrim(COALESCE(r->>'first_name', '')), 80), ''), NULLIF(left(btrim(COALESCE(r->>'last_name', '')), 80), ''),
              NULLIF(left(btrim(COALESCE(r->>'phone', '')), 30), ''), v_plan, v_credits, v_next, v_exp, v_prior, NULLIF(left(btrim(COALESCE(r->>'source_pass', '')), 120), ''), auth.uid());
      v_inserted := v_inserted + 1;
    END IF;
  END LOOP;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'member_import.batch', 'member_import', v_batch::text,
          jsonb_build_object('environment', _environment, 'imported', v_inserted, 'updated', v_updated, 'skipped', jsonb_array_length(v_skipped)));
  RETURN jsonb_build_object('batch_id', v_batch, 'imported', v_inserted, 'updated', v_updated, 'skipped', v_skipped);
END $function$
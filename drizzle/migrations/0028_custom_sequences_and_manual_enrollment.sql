COMMENT ON TABLE public.notification_templates IS 'DEPRECATED: replaced by message_templates (Admin → Messaging)';
COMMENT ON TABLE public.notification_log IS 'DEPRECATED: replaced by message_deliveries (Admin → Messaging → Activity)';

CREATE FUNCTION public.admin_enroll_member(_user_id uuid, _sequence_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_slug text; v_name text; v_status text; v_done boolean;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
  SELECT s.slug, s.name INTO v_slug, v_name FROM public.message_sequences s WHERE s.id = _sequence_id;
  IF v_slug IS NULL THEN RAISE EXCEPTION 'That sequence no longer exists'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.sequence_steps WHERE sequence_id = _sequence_id AND step_order = 0) THEN RAISE EXCEPTION 'Add at least one email to this sequence first'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'Member not found'; END IF;
  SELECT status INTO v_status FROM public.sequence_enrollments WHERE sequence_id = _sequence_id AND user_id = _user_id;
  IF v_status IN ('active', 'paused') THEN RAISE EXCEPTION 'This member is already in that sequence'; END IF;
  v_done := public.enroll_in_sequence_internal(_user_id, v_slug, jsonb_build_object('manual', true), true);
  IF v_done THEN
    INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
    VALUES (auth.uid(), 'sequence.member_added', 'member', _user_id::text, jsonb_build_object('sequence', v_name));
  END IF;
  RETURN v_done;
END $$;

-- One email of a custom sequence: validates the wording, stores it as an editable template, and appends the step.
CREATE FUNCTION public.add_custom_sequence_step_internal(_sequence_id uuid, _step jsonb, _actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_seq public.message_sequences%ROWTYPE; v_order integer; v_last integer; v_delay integer; v_key text; v_id uuid;
  v_subject text := btrim(COALESCE(_step->>'subject', '')); v_heading text := btrim(COALESCE(_step->>'heading', '')); v_body text := btrim(COALESCE(_step->>'body', ''));
  v_label text := NULLIF(btrim(COALESCE(_step->>'cta_label', '')), ''); v_path text := NULLIF(btrim(COALESCE(_step->>'cta_path', '')), '');
BEGIN
  SELECT * INTO v_seq FROM public.message_sequences WHERE id = _sequence_id FOR UPDATE;
  IF v_seq.id IS NULL THEN RAISE EXCEPTION 'That sequence no longer exists'; END IF;
  IF v_seq.slug NOT LIKE 'custom\_%' THEN RAISE EXCEPTION 'Built-in sequences cannot have emails added. Create a new sequence instead.'; END IF;
  BEGIN v_delay := (_step->>'delay_hours')::integer; EXCEPTION WHEN OTHERS THEN v_delay := NULL; END;
  SELECT COALESCE(max(step_order), -1) + 1, max(delay_hours) INTO v_order, v_last FROM public.sequence_steps WHERE sequence_id = _sequence_id;
  IF v_order >= 8 THEN RAISE EXCEPTION 'A sequence can have up to 8 emails'; END IF;
  IF v_delay IS NULL OR v_delay < 0 OR v_delay > 4320 THEN RAISE EXCEPTION 'Each email needs a delay between 0 and 4,320 hours (180 days)'; END IF;
  IF v_last IS NOT NULL AND v_delay <= v_last THEN RAISE EXCEPTION 'Each email must be sent later than the one before it'; END IF;
  IF length(v_subject) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'Each email needs a subject of 3 to 200 characters'; END IF;
  IF length(v_heading) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Each email needs a heading of 2 to 120 characters'; END IF;
  IF length(v_body) NOT BETWEEN 10 AND 4000 THEN RAISE EXCEPTION 'Each email needs 10 to 4,000 characters of text'; END IF;
  IF (v_label IS NULL) <> (v_path IS NULL) THEN RAISE EXCEPTION 'A button needs both a label and a page'; END IF;
  IF v_label IS NOT NULL AND (length(v_label) > 60 OR v_path !~ '^/[A-Za-z0-9/_?=&-]{0,199}$') THEN RAISE EXCEPTION 'The button page must be a page in this app, starting with /'; END IF;
  v_key := 'custom.' || substr(v_seq.slug, 8) || '.' || substr(md5(gen_random_uuid()::text), 1, 8);
  INSERT INTO public.message_templates (key, name, category, subject, heading, body, cta_label, cta_path, is_active, updated_by)
  VALUES (v_key, left(v_seq.name, 90) || ': email ' || (v_order + 1)::text, 'marketing', v_subject, v_heading, v_body, v_label, v_path, true, _actor);
  INSERT INTO public.sequence_steps (sequence_id, step_order, delay_hours, template_key) VALUES (_sequence_id, v_order, v_delay, v_key) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE FUNCTION public.admin_create_sequence(_name text, _description text, _stop_condition text, _steps jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_name text := btrim(COALESCE(_name, '')); v_slug text; v_id uuid; v_step jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
  IF length(v_name) NOT BETWEEN 3 AND 80 THEN RAISE EXCEPTION 'Give the sequence a name of 3 to 80 characters'; END IF;
  IF _stop_condition NOT IN ('none', 'has_booking', 'paid_member') THEN RAISE EXCEPTION 'Choose when the sequence should stop'; END IF;
  IF _steps IS NULL OR jsonb_typeof(_steps) <> 'array' OR jsonb_array_length(_steps) NOT BETWEEN 1 AND 8 THEN RAISE EXCEPTION 'A sequence needs 1 to 8 emails'; END IF;
  IF EXISTS (SELECT 1 FROM public.message_sequences WHERE lower(name) = lower(v_name)) THEN RAISE EXCEPTION 'A sequence with this name already exists'; END IF;
  v_slug := 'custom_' || left(trim(BOTH '_' FROM regexp_replace(lower(v_name), '[^a-z0-9]+', '_', 'g')), 36) || '_' || substr(md5(gen_random_uuid()::text), 1, 6);
  INSERT INTO public.message_sequences (slug, name, description, trigger_label, stop_condition, is_active)
  VALUES (v_slug, v_name, NULLIF(left(btrim(COALESCE(_description, '')), 300), ''), 'Members you add by hand', _stop_condition, true) RETURNING id INTO v_id;
  FOR v_step IN SELECT value FROM jsonb_array_elements(_steps) LOOP
    PERFORM public.add_custom_sequence_step_internal(v_id, v_step, auth.uid());
  END LOOP;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'sequence.created', 'sequence', v_id::text, jsonb_build_object('name', v_name, 'emails', jsonb_array_length(_steps)));
  RETURN v_id;
END $$;

CREATE FUNCTION public.admin_add_sequence_step(_sequence_id uuid, _step jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
  RETURN public.add_custom_sequence_step_internal(_sequence_id, _step, auth.uid());
END $$;

CREATE FUNCTION public.admin_remove_sequence_step(_step_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_step public.sequence_steps%ROWTYPE; v_slug text; v_count integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
  SELECT * INTO v_step FROM public.sequence_steps WHERE id = _step_id;
  IF v_step.id IS NULL THEN RAISE EXCEPTION 'That email was already removed'; END IF;
  SELECT slug INTO v_slug FROM public.message_sequences WHERE id = v_step.sequence_id FOR UPDATE;
  IF v_slug NOT LIKE 'custom\_%' THEN RAISE EXCEPTION 'Emails in built-in sequences cannot be removed. Switch the email off under Emails & texts instead.'; END IF;
  SELECT count(*) INTO v_count FROM public.sequence_steps WHERE sequence_id = v_step.sequence_id;
  IF v_count <= 1 THEN RAISE EXCEPTION 'A sequence needs at least one email. Delete the sequence instead.'; END IF;
  IF v_step.step_order <> v_count - 1 THEN RAISE EXCEPTION 'Remove the last email first, so members part-way through keep their place.'; END IF;
  DELETE FROM public.sequence_steps WHERE id = _step_id;
  DELETE FROM public.message_templates WHERE key = v_step.template_key AND key LIKE 'custom.%';
END $$;

CREATE FUNCTION public.admin_delete_sequence(_sequence_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_seq public.message_sequences%ROWTYPE; v_keys text[];
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
  SELECT * INTO v_seq FROM public.message_sequences WHERE id = _sequence_id FOR UPDATE;
  IF v_seq.id IS NULL THEN RAISE EXCEPTION 'That sequence no longer exists'; END IF;
  IF v_seq.slug NOT LIKE 'custom\_%' THEN RAISE EXCEPTION 'Built-in sequences cannot be deleted. Switch them off instead.'; END IF;
  SELECT array_agg(template_key) INTO v_keys FROM public.sequence_steps WHERE sequence_id = _sequence_id;
  UPDATE public.domain_events SET status = 'skipped', processed_at = now(), locked_at = NULL, last_error = 'sequence_deleted'
   WHERE event_type = ANY(COALESCE(v_keys, '{}')) AND status IN ('pending', 'failed');
  DELETE FROM public.message_sequences WHERE id = _sequence_id;
  DELETE FROM public.message_templates WHERE key = ANY(COALESCE(v_keys, '{}')) AND key LIKE 'custom.%';
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'sequence.deleted', 'sequence', _sequence_id::text, jsonb_build_object('name', v_seq.name));
END $$;

REVOKE ALL ON FUNCTION public.add_custom_sequence_step_internal(uuid, jsonb, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_enroll_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_create_sequence(text, text, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_add_sequence_step(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_remove_sequence_step(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_sequence(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_custom_sequence_step_internal(uuid, jsonb, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_enroll_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_create_sequence(text, text, text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_add_sequence_step(uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_remove_sequence_step(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_delete_sequence(uuid) TO authenticated, service_role;
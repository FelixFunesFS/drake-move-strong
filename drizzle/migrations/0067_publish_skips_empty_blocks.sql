CREATE OR REPLACE FUNCTION public.publish_workout_template(_template_id uuid)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid(); t public.workout_templates; v_id uuid; v_num integer; v_content jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  SELECT * INTO t FROM public.workout_templates WHERE id = _template_id FOR UPDATE;
  IF NOT FOUND OR NOT (public.has_role(uid, 'admin')
       OR (public.has_role(uid, 'coach') AND t.coach_id = uid AND t.visibility <> 'official')) THEN
    RAISE EXCEPTION 'Only the author or an admin can publish this workout' USING ERRCODE = '42501';
  END IF;
  IF t.status = 'archived' THEN RAISE EXCEPTION 'Restore this workout before publishing it'; END IF;
  -- Unused placeholder blocks are left out of the published version.
  v_content := jsonb_set(coalesce(t.content, '{}'::jsonb), '{blocks}', coalesce((
    SELECT jsonb_agg(b ORDER BY ord) FROM jsonb_array_elements(coalesce(t.content -> 'blocks', '[]'::jsonb)) WITH ORDINALITY AS x(b, ord)
    WHERE jsonb_array_length(coalesce(b -> 'steps', '[]'::jsonb)) > 0), '[]'::jsonb));
  IF jsonb_array_length(v_content -> 'blocks') = 0 THEN RAISE EXCEPTION 'Add at least one movement before publishing'; END IF;
  PERFORM public.assert_workout_content(v_content);
  IF t.current_version_id IS NOT NULL AND NOT t.draft_dirty THEN
    RETURN t.current_version_id;
  END IF;
  SELECT coalesce(max(version), 0) + 1 INTO v_num FROM public.workout_template_versions WHERE template_id = t.id;
  INSERT INTO public.workout_template_versions
    (template_id, version, name, description, focus_area, difficulty_level, class_type, estimated_duration_minutes, content, published_by)
  VALUES (t.id, v_num, t.name, t.description, t.focus_area, t.difficulty_level, t.class_type, t.estimated_duration_minutes, v_content, uid)
  RETURNING id INTO v_id;
  UPDATE public.workout_templates SET status = 'published', current_version_id = v_id, draft_dirty = false WHERE id = t.id;
  RETURN v_id;
END $function$;
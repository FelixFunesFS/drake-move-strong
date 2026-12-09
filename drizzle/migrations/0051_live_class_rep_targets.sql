CREATE OR REPLACE FUNCTION public.display_tune_step(_session_id uuid, _seq bigint, _step_id text, _field text, _value integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  uid uuid := auth.uid(); d public.display_sessions; bi integer; si integer; step jsonb; target text; ts timestamptz := clock_timestamp();
BEGIN
  IF NOT public.can_control_display(_session_id) THEN RAISE EXCEPTION 'You do not have access to this display session' USING ERRCODE = '42501'; END IF;
  IF _field IS NULL OR _field NOT IN ('capSeconds','rounds','sets','reps') OR _value IS NULL THEN RAISE EXCEPTION 'That setting cannot be changed live'; END IF;
  IF _field = 'capSeconds' AND (_value < 60 OR _value > 5400) THEN RAISE EXCEPTION 'Time cap must be between 1 and 90 minutes'; END IF;
  IF (_field = 'rounds' AND (_value < 1 OR _value > 100)) OR (_field = 'sets' AND (_value < 1 OR _value > 50)) OR (_field = 'reps' AND (_value < 1 OR _value > 999)) THEN RAISE EXCEPTION 'That count is out of range'; END IF;
  SELECT * INTO d FROM public.display_sessions WHERE id = _session_id FOR UPDATE;
  IF d.seq <> _seq OR d.status = 'ended' THEN RETURN public.display_session_payload(d.id) || jsonb_build_object('stale', true); END IF;
  SELECT (b.ord - 1)::integer, (s.ord - 1)::integer INTO bi, si
    FROM jsonb_array_elements(d.content -> 'blocks') WITH ORDINALITY AS b(val, ord), jsonb_array_elements(b.val -> 'steps') WITH ORDINALITY AS s(val, ord)
    WHERE s.val ->> 'id' = _step_id LIMIT 1;
  IF bi IS NULL THEN RAISE EXCEPTION 'That step is not part of this session'; END IF;
  step := d.content #> ARRAY['blocks', bi::text, 'steps', si::text];
  IF _field = 'capSeconds' AND coalesce((step ->> 'capSeconds')::integer, 0) = 0 THEN RAISE EXCEPTION 'This movement has no time cap to adjust'; END IF;
  IF _field = 'reps' THEN
    target := btrim(coalesce(step ->> 'reps', ''));
    IF coalesce(step ->> 'mode', '') NOT IN ('sets','emom') OR (step -> 'repProgression' IS NOT NULL AND step -> 'repProgression' <> 'null'::jsonb)
       OR coalesce(jsonb_array_length(nullif(step -> 'parts','null'::jsonb)),0) > 0 OR coalesce(jsonb_array_length(nullif(step -> 'roundMatrix','null'::jsonb)),0) > 0
       OR target !~ '^[0-9]{1,3}([[:space:]]+[a-zA-Z][a-zA-Z[:space:]]*)?$' THEN RAISE EXCEPTION 'Only fixed single-movement rep targets can be adjusted here'; END IF;
    IF substring(target FROM '^[0-9]+')::integer < 1 THEN RAISE EXCEPTION 'This movement has no fixed rep target'; END IF;
    step := step || jsonb_build_object('reps', _value::text || regexp_replace(target, '^[0-9]+', ''), 'doseOverride', null);
  ELSE
    step := step || jsonb_build_object(_field, _value);
  END IF;
  UPDATE public.display_sessions SET content = jsonb_set(content, ARRAY['blocks', bi::text, 'steps', si::text], step), seq = seq + 1, last_actor = uid, updated_at = ts WHERE id = d.id;
  INSERT INTO public.display_commands (session_id, seq, actor_id, command, segment_index) VALUES (d.id, d.seq + 1, uid, 'tune_' || _field, d.segment_index);
  RETURN public.display_session_payload(d.id) || jsonb_build_object('stale', false);
END $function$;
REVOKE ALL ON FUNCTION public.display_tune_step(uuid,bigint,text,text,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.display_tune_step(uuid,bigint,text,text,integer) TO authenticated, service_role;
COMMENT ON COLUMN public.display_session_logs.set_log IS 'DEPRECATED: retained private historical set logs; individual tracking is no longer exposed in group class controls.';
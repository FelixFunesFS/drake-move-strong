CREATE OR REPLACE FUNCTION public.display_set_pacing(_session_id uuid, _seq bigint, _step_id text, _cap_seconds integer, _index integer)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid(); d public.display_sessions; bi integer; si integer; step jsonb; ts timestamptz := clock_timestamp(); idx integer;
BEGIN
  IF NOT public.can_control_display(_session_id) THEN
    RAISE EXCEPTION 'You do not have access to this display session' USING ERRCODE = '42501';
  END IF;
  IF _cap_seconds IS NOT NULL AND (_cap_seconds < 60 OR _cap_seconds > 5400) THEN
    RAISE EXCEPTION 'Time cap must be between 1 and 90 minutes';
  END IF;
  SELECT * INTO d FROM public.display_sessions WHERE id = _session_id FOR UPDATE;
  IF d.seq <> _seq OR d.status = 'ended' THEN
    RETURN public.display_session_payload(d.id) || jsonb_build_object('stale', true);
  END IF;
  SELECT (b.ord - 1)::integer, (s.ord - 1)::integer INTO bi, si
    FROM jsonb_array_elements(d.content -> 'blocks') WITH ORDINALITY AS b(val, ord),
         jsonb_array_elements(b.val -> 'steps') WITH ORDINALITY AS s(val, ord)
   WHERE s.val ->> 'id' = _step_id LIMIT 1;
  IF bi IS NULL THEN RAISE EXCEPTION 'That step is not part of this session'; END IF;
  step := d.content #> ARRAY['blocks', bi::text, 'steps', si::text];
  IF step ->> 'mode' <> 'ladder' THEN RAISE EXCEPTION 'Only ladders and pyramids can switch pacing'; END IF;
  step := step || jsonb_build_object('capSeconds', to_jsonb(_cap_seconds));
  idx := least(greatest(coalesce(_index, 0), 0), 5000);
  UPDATE public.display_sessions
     SET content = jsonb_set(content, ARRAY['blocks', bi::text, 'steps', si::text], step),
         segment_index = idx, elapsed_ms = 0,
         anchor_at = CASE WHEN status = 'running' THEN ts ELSE anchor_at END,
         seq = seq + 1, last_actor = uid, updated_at = ts
   WHERE id = d.id;
  INSERT INTO public.display_commands (session_id, seq, actor_id, command, segment_index) VALUES (d.id, d.seq + 1, uid, 'set_pacing', idx);
  RETURN public.display_session_payload(d.id) || jsonb_build_object('stale', false);
END $function$;
REVOKE EXECUTE ON FUNCTION public.display_set_pacing(uuid, bigint, text, integer, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.display_set_pacing(uuid, bigint, text, integer, integer) TO authenticated;
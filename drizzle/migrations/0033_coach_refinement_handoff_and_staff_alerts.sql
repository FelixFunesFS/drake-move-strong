-- ===================================================================
-- 1. Who runs a class: admin, or a coach assigned to the session or its recurring class
-- ===================================================================
CREATE FUNCTION public.can_run_class(_schedule_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'coach') AND EXISTS (
    SELECT 1 FROM public.class_schedules s JOIN public.classes c ON c.id = s.class_id
     WHERE s.id = _schedule_id AND (s.coach_id = auth.uid() OR c.coach_id = auth.uid()))))
$$;

-- ===================================================================
-- 2. Favourite workouts (per staff account)
-- ===================================================================
CREATE TABLE public.workout_favorites (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  template_id uuid NOT NULL REFERENCES public.workout_templates(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, template_id)
);
CREATE INDEX workout_favorites_template_idx ON public.workout_favorites (template_id);
REVOKE ALL ON public.workout_favorites FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.workout_favorites TO authenticated;
GRANT ALL ON public.workout_favorites TO service_role;
ALTER TABLE public.workout_favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read their own favourite workouts" ON public.workout_favorites FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Staff star workouts they can open" ON public.workout_favorites FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid()
    AND (public.has_role(auth.uid(), 'coach') OR public.has_role(auth.uid(), 'admin'))
    AND EXISTS (SELECT 1 FROM public.workout_templates t WHERE t.id = template_id));
CREATE POLICY "Staff remove their own favourite workouts" ON public.workout_favorites FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- ===================================================================
-- 3. Post-class log. Kept apart from display_sessions so nothing private can reach the studio screen payload.
-- ===================================================================
CREATE TABLE public.display_session_logs (
  session_id uuid PRIMARY KEY REFERENCES public.display_sessions(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  feel text CHECK (feel IN ('easy','right','hard')),
  note text CHECK (note IS NULL OR length(note) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (feel IS NOT NULL OR note IS NOT NULL)
);
REVOKE ALL ON public.display_session_logs FROM anon, authenticated;
GRANT SELECT ON public.display_session_logs TO authenticated;
GRANT ALL ON public.display_session_logs TO service_role;
ALTER TABLE public.display_session_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read the logs of sessions they control" ON public.display_session_logs FOR SELECT TO authenticated
  USING (public.can_control_display(session_id));

CREATE FUNCTION public.save_display_session_log(_session_id uuid, _feel text, _note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); v_feel text := nullif(btrim(coalesce(_feel, '')), ''); v_note text := nullif(btrim(coalesce(_note, '')), '');
BEGIN
  IF uid IS NULL OR NOT public.can_control_display(_session_id) THEN
    RAISE EXCEPTION 'You do not have access to this session' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.display_sessions WHERE id = _session_id AND status = 'ended') THEN
    RAISE EXCEPTION 'End the session before adding a note';
  END IF;
  IF v_feel IS NOT NULL AND v_feel NOT IN ('easy','right','hard') THEN RAISE EXCEPTION 'Unknown rating'; END IF;
  IF length(v_note) > 1000 THEN RAISE EXCEPTION 'Keep the note under 1,000 characters'; END IF;
  IF v_feel IS NULL AND v_note IS NULL THEN
    DELETE FROM public.display_session_logs WHERE session_id = _session_id;
    RETURN;
  END IF;
  INSERT INTO public.display_session_logs (session_id, author_id, feel, note) VALUES (_session_id, uid, v_feel, v_note)
  ON CONFLICT (session_id) DO UPDATE SET feel = EXCLUDED.feel, note = EXCLUDED.note, author_id = EXCLUDED.author_id, updated_at = now();
END $$;

-- ===================================================================
-- 4. Planned workout per class, with a handoff note for whoever runs it
-- ===================================================================
CREATE TABLE public.class_workout_plans (
  schedule_id uuid PRIMARY KEY REFERENCES public.class_schedules(id) ON DELETE CASCADE,
  template_id uuid NOT NULL REFERENCES public.workout_templates(id) ON DELETE CASCADE,
  title text NOT NULL,
  minutes integer,
  handoff_note text CHECK (handoff_note IS NULL OR length(handoff_note) BETWEEN 1 AND 500),
  planned_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX class_workout_plans_template_idx ON public.class_workout_plans (template_id);
REVOKE ALL ON public.class_workout_plans FROM anon, authenticated;
GRANT SELECT ON public.class_workout_plans TO authenticated;
GRANT ALL ON public.class_workout_plans TO service_role;
ALTER TABLE public.class_workout_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read the plan of classes they run" ON public.class_workout_plans FOR SELECT TO authenticated
  USING (public.can_run_class(schedule_id));

CREATE FUNCTION public.plan_class_workout(_schedule_id uuid, _template_id uuid, _note text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); t public.workout_templates; v_note text := nullif(btrim(coalesce(_note, '')), '');
BEGIN
  IF uid IS NULL OR NOT public.can_run_class(_schedule_id) THEN
    RAISE EXCEPTION 'That class is not assigned to you' USING ERRCODE = '42501';
  END IF;
  IF _template_id IS NULL THEN
    DELETE FROM public.class_workout_plans WHERE schedule_id = _schedule_id;
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.class_schedules WHERE id = _schedule_id AND status = 'scheduled' AND end_time > now()) THEN
    RAISE EXCEPTION 'Only an upcoming class can have a planned workout';
  END IF;
  IF length(v_note) > 500 THEN RAISE EXCEPTION 'Keep the handoff note under 500 characters'; END IF;
  SELECT * INTO t FROM public.workout_templates WHERE id = _template_id FOR UPDATE;
  IF NOT FOUND OR NOT (public.has_role(uid, 'admin') OR t.coach_id = uid OR (t.visibility IN ('shared','official') AND t.status = 'published')) THEN
    RAISE EXCEPTION 'Workout not found' USING ERRCODE = '42501';
  END IF;
  IF t.status = 'archived' THEN RAISE EXCEPTION 'An archived workout cannot be planned. Restore it first.'; END IF;
  -- Whoever runs the class presents the published version, so a plan needs one.
  IF t.current_version_id IS NULL THEN PERFORM public.publish_workout_template(t.id); END IF;
  INSERT INTO public.class_workout_plans (schedule_id, template_id, title, minutes, handoff_note, planned_by)
  VALUES (_schedule_id, t.id, t.name, t.estimated_duration_minutes, v_note, uid)
  ON CONFLICT (schedule_id) DO UPDATE SET template_id = EXCLUDED.template_id, title = EXCLUDED.title, minutes = EXCLUDED.minutes,
    handoff_note = EXCLUDED.handoff_note, planned_by = EXCLUDED.planned_by, updated_at = now();
END $$;

-- Presenting: the coach running a class may also present the workout planned for it, even when it is another coach's private workout.
CREATE OR REPLACE FUNCTION public.start_display_session(_template_id uuid, _schedule_id uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); is_admin boolean; t public.workout_templates; v public.workout_template_versions; v_id uuid; new_id uuid;
BEGIN
  is_admin := uid IS NOT NULL AND public.has_role(uid, 'admin');
  IF uid IS NULL OR NOT (is_admin OR public.has_role(uid, 'coach')) THEN
    RAISE EXCEPTION 'Only coaches can present a workout' USING ERRCODE = '42501';
  END IF;
  IF _schedule_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.class_schedules s JOIN public.classes c ON c.id = s.class_id
        WHERE s.id = _schedule_id AND s.status = 'scheduled' AND (is_admin OR s.coach_id = uid OR c.coach_id = uid)) THEN
    RAISE EXCEPTION 'That class is cancelled or is not assigned to you';
  END IF;
  SELECT * INTO t FROM public.workout_templates WHERE id = _template_id FOR UPDATE;
  IF NOT FOUND OR NOT (is_admin OR t.coach_id = uid OR (t.visibility IN ('shared','official') AND t.status = 'published')
       OR (_schedule_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.class_workout_plans p WHERE p.schedule_id = _schedule_id AND p.template_id = t.id))) THEN
    RAISE EXCEPTION 'Workout not found' USING ERRCODE = '42501';
  END IF;
  IF t.status = 'archived' THEN RAISE EXCEPTION 'An archived workout cannot be presented. Restore it first.'; END IF;
  -- Presenting freezes the exact version shown. Authors freeze their latest edits; everyone else uses the published version.
  IF (t.current_version_id IS NULL OR t.draft_dirty) AND (is_admin OR (t.coach_id = uid AND t.visibility <> 'official')) THEN
    v_id := public.publish_workout_template(t.id);
  ELSE
    v_id := t.current_version_id;
  END IF;
  SELECT * INTO v FROM public.workout_template_versions WHERE id = v_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'This workout has not been published yet'; END IF;
  UPDATE public.display_sessions
     SET status = 'ended', ended_at = clock_timestamp(), anchor_at = NULL, seq = seq + 1, updated_at = clock_timestamp()
   WHERE owner_id = uid AND status <> 'ended'
     AND (created_at < now() - interval '8 hours' OR (_schedule_id IS NOT NULL AND schedule_id = _schedule_id));
  INSERT INTO public.display_sessions (template_id, version_id, schedule_id, owner_id, title, content, last_actor)
  VALUES (t.id, v.id, _schedule_id, uid, v.name, v.content, uid)
  RETURNING id INTO new_id;
  INSERT INTO public.display_commands (session_id, seq, actor_id, command, segment_index) VALUES (new_id, 0, uid, 'launch', 0);
  RETURN new_id;
END $$;

-- ===================================================================
-- 5. Coach emails: a class assigned by hand, or cancelled by someone else
-- ===================================================================
INSERT INTO public.message_templates (key, name, category, subject, heading, body, cta_label, cta_path) VALUES
('staff.class_assigned', 'Coach: class assigned to you', 'essential',
 $t$You are coaching {{class_name}}, {{class_day}} at {{class_time}}$t$, 'A class was assigned to you',
 $t$Hi {{first_name}},

You have been assigned {{class_name}} on {{class_day}} at {{class_time}} ET.

{{class_location}}

Open your classes to see the roster and any workout planned for this class. If you cannot make it, tell the studio owner as soon as you can.$t$,
 'Open my classes', '/coach/classes'),
('staff.class_cancelled', 'Coach: your class was cancelled', 'essential',
 $t$Cancelled: {{class_name}}, {{class_day}} at {{class_time}}$t$, 'Your class was cancelled',
 $t$Hi {{first_name}},

{{class_name}} on {{class_day}} at {{class_time}} ET was cancelled. {{reason}}

Everyone booked or on the waitlist has been emailed and their credits were returned. Nothing else is needed from you.$t$,
 'Open my classes', '/coach/classes')
ON CONFLICT (key) DO NOTHING;

CREATE FUNCTION public.notify_staff_of_session_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  actor uuid := auth.uid(); target uuid;
BEGIN
  -- Only a change a signed-in person made directly; schedule sync and bulk instructor linking stay silent.
  IF actor IS NULL OR pg_trigger_depth() > 1 OR NEW.start_time <= now() THEN RETURN NULL; END IF;
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
    SELECT COALESCE(NEW.coach_id, c.coach_id) INTO target FROM public.classes c WHERE c.id = NEW.class_id;
    IF target IS NOT NULL AND target <> actor THEN
      INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
      VALUES ('staff.class_cancelled', target, 'class_schedule', NEW.id, jsonb_build_object('schedule_id', NEW.id, 'reason', NEW.cancellation_reason),
              'staff.class_cancelled:' || NEW.id::text || ':' || target::text)
      ON CONFLICT (idempotency_key) DO NOTHING;
    END IF;
  ELSIF NEW.status = 'scheduled' AND NEW.coach_id IS NOT NULL AND NEW.coach_id IS DISTINCT FROM OLD.coach_id AND NEW.coach_id <> actor THEN
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES ('staff.class_assigned', NEW.coach_id, 'class_schedule', NEW.id, jsonb_build_object('schedule_id', NEW.id),
            'staff.class_assigned:' || NEW.id::text || ':' || NEW.coach_id::text || ':' || extract(epoch FROM date_trunc('minute', now()))::bigint::text)
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER notify_staff_of_session_change AFTER UPDATE OF coach_id, instructor_name, status ON public.class_schedules
  FOR EACH ROW EXECUTE FUNCTION public.notify_staff_of_session_change();

-- ===================================================================
-- 6. A coach's own class counts (no money, no other coaches)
-- ===================================================================
CREATE FUNCTION public.coach_class_summary() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); tz text; this_start timestamptz; last_start timestamptz; result jsonb;
BEGIN
  IF uid IS NULL OR NOT (public.has_role(uid, 'coach') OR public.has_role(uid, 'admin')) THEN
    RAISE EXCEPTION 'Coach access required' USING ERRCODE = '42501';
  END IF;
  SELECT timezone INTO tz FROM public.app_settings WHERE id = 1;
  tz := COALESCE(tz, 'America/New_York');
  this_start := date_trunc('month', now() AT TIME ZONE tz) AT TIME ZONE tz;
  last_start := (date_trunc('month', now() AT TIME ZONE tz) - interval '1 month') AT TIME ZONE tz;
  WITH mine AS (
    SELECT cs.start_time,
           (NULLIF(btrim(cs.original_instructor_name), '') IS NOT NULL AND btrim(cs.original_instructor_name) IS DISTINCT FROM btrim(cs.instructor_name)) AS covered,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND (b.checked_in OR b.status = 'completed')) AS attended
      FROM public.class_schedules cs JOIN public.classes c ON c.id = cs.class_id
     WHERE COALESCE(cs.coach_id, c.coach_id) = uid AND COALESCE(cs.status, 'scheduled') <> 'cancelled' AND cs.start_time >= last_start)
  SELECT jsonb_build_object(
    'this_month', jsonb_build_object(
      'classes', count(*) FILTER (WHERE start_time >= this_start AND start_time < now()),
      'covered', count(*) FILTER (WHERE covered AND start_time >= this_start AND start_time < now()),
      'checked_in', COALESCE(sum(attended) FILTER (WHERE start_time >= this_start AND start_time < now()), 0)),
    'last_month', jsonb_build_object(
      'classes', count(*) FILTER (WHERE start_time < this_start),
      'covered', count(*) FILTER (WHERE covered AND start_time < this_start),
      'checked_in', COALESCE(sum(attended) FILTER (WHERE start_time < this_start), 0)),
    'upcoming', count(*) FILTER (WHERE start_time >= now()))
    INTO result FROM mine;
  RETURN result;
END $$;

-- ===================================================================
-- 7. Who may call what
-- ===================================================================
REVOKE EXECUTE ON FUNCTION
  public.can_run_class(uuid), public.save_display_session_log(uuid, text, text), public.plan_class_workout(uuid, uuid, text),
  public.start_display_session(uuid, uuid), public.notify_staff_of_session_change(), public.coach_class_summary()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.can_run_class(uuid), public.save_display_session_log(uuid, text, text), public.plan_class_workout(uuid, uuid, text),
  public.start_display_session(uuid, uuid), public.coach_class_summary()
TO authenticated, service_role;

-- ===================================================================
-- 8. Site image folders: files stay reachable by their public link; only admins can list a folder
-- ===================================================================
DROP POLICY IF EXISTS "Public read access for blog images" ON storage.objects;
DROP POLICY IF EXISTS "Public read access for email assets" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view OG bucket images" ON storage.objects;
CREATE POLICY "Admins list site image folders" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('blog-images', 'og-images', 'email-assets') AND public.has_role(auth.uid(), 'admin'));
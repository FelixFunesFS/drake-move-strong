-- ===================================================================
-- 1. Movement library
-- ===================================================================
ALTER TABLE public.exercises
  ADD COLUMN family text NOT NULL DEFAULT 'other'
    CHECK (family IN ('breathing','rolling_rocking','crawling','ballistics','grinds','carries','other')),
  ADD COLUMN regression text,
  ADD COLUMN progression text,
  ADD COLUMN is_unilateral boolean NOT NULL DEFAULT false,
  ADD COLUMN contraindications text;
CREATE UNIQUE INDEX exercises_name_key ON public.exercises (lower(name));
CREATE INDEX exercises_family_idx ON public.exercises (family, sort_order);

DROP POLICY IF EXISTS "Anyone can view active exercises" ON public.exercises;
DROP POLICY IF EXISTS "Staff can manage exercises" ON public.exercises;
REVOKE ALL ON public.exercises FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exercises TO authenticated;
CREATE POLICY "Staff read the movement library" ON public.exercises FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'coach') AND is_active));
CREATE POLICY "Admins manage the movement library" ON public.exercises FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ===================================================================
-- 2. Workouts: ownership, visibility, draft content
-- ===================================================================
ALTER TABLE public.workout_templates
  ADD COLUMN visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared','official')),
  ADD COLUMN status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  ADD COLUMN content jsonb NOT NULL DEFAULT '{"blocks":[]}'::jsonb,
  ADD COLUMN class_type text,
  ADD COLUMN equipment text[] NOT NULL DEFAULT '{}',
  ADD COLUMN coach_notes text,
  ADD COLUMN duplicated_from uuid REFERENCES public.workout_templates(id) ON DELETE SET NULL,
  ADD COLUMN current_version_id uuid,
  ADD COLUMN draft_dirty boolean NOT NULL DEFAULT true,
  ADD COLUMN updated_by uuid,
  ADD CONSTRAINT workout_templates_content_shape
    CHECK (jsonb_typeof(content -> 'blocks') = 'array' AND octet_length(content::text) <= 200000),
  ADD CONSTRAINT workout_templates_text_limits
    CHECK (char_length(name) BETWEEN 1 AND 120 AND char_length(coalesce(description, '')) <= 600
       AND char_length(coalesce(coach_notes, '')) <= 2000 AND char_length(coalesce(class_type, '')) <= 60);

-- Carry the old flat exercise list over as one block of steps.
UPDATE public.workout_templates t SET
  visibility = CASE WHEN t.is_public THEN 'shared' ELSE 'private' END,
  status = CASE WHEN t.is_active THEN 'published' ELSE 'archived' END,
  content = jsonb_build_object('blocks', jsonb_build_array(jsonb_build_object(
    'id', 'b1', 'kind', 'custom', 'title', 'Session',
    'steps', COALESCE((
      SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', e.id::text, 'exerciseId', e.exercise_id, 'name', x.name,
        'mode', CASE WHEN e.duration_seconds IS NOT NULL THEN 'time' ELSE 'sets' END,
        'sets', COALESCE(e.sets, 1), 'reps', COALESCE(e.reps, ''),
        'rounds', CASE WHEN e.duration_seconds IS NOT NULL THEN COALESCE(e.sets, 1) END,
        'workSeconds', e.duration_seconds, 'restSeconds', COALESCE(e.rest_seconds, 0),
        'sides', 'none', 'cues', to_jsonb(COALESCE(x.cues, '{}'::text[])), 'videoId', x.video_id
      )) ORDER BY e.order_index)
      FROM public.workout_template_exercises e JOIN public.exercises x ON x.id = e.exercise_id
      WHERE e.template_id = t.id), '[]'::jsonb))));

DROP POLICY IF EXISTS "Anyone can view public active templates" ON public.workout_templates;
DROP POLICY IF EXISTS "Staff can manage templates" ON public.workout_templates;
DROP POLICY IF EXISTS "Staff can view all templates" ON public.workout_templates;

-- Retired, kept read-only for staff until the published site no longer reads them.
COMMENT ON COLUMN public.workout_templates.is_public IS 'DEPRECATED: replaced by visibility';
COMMENT ON COLUMN public.workout_templates.is_active IS 'DEPRECATED: replaced by status';
COMMENT ON TABLE public.workout_template_exercises IS 'DEPRECATED: replaced by workout_templates.content and workout_template_versions';
DROP POLICY IF EXISTS "Anyone can view exercises for public templates" ON public.workout_template_exercises;
DROP POLICY IF EXISTS "Staff can manage template exercises" ON public.workout_template_exercises;
REVOKE ALL ON public.workout_template_exercises FROM anon, authenticated;
GRANT SELECT ON public.workout_template_exercises TO authenticated;

CREATE INDEX workout_templates_owner_idx ON public.workout_templates (coach_id, status);
CREATE INDEX workout_templates_library_idx ON public.workout_templates (visibility, status);
CREATE INDEX workout_templates_duplicated_from_idx ON public.workout_templates (duplicated_from);

-- ===================================================================
-- 3. Immutable published versions
-- ===================================================================
CREATE TABLE public.workout_template_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.workout_templates(id) ON DELETE RESTRICT,
  version integer NOT NULL CHECK (version > 0),
  name text NOT NULL,
  description text,
  focus_area public.focus_area,
  difficulty_level public.difficulty_level,
  class_type text,
  estimated_duration_minutes integer,
  content jsonb NOT NULL,
  published_by uuid,
  published_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (template_id, version)
);
REVOKE ALL ON public.workout_template_versions FROM anon, authenticated;
GRANT SELECT ON public.workout_template_versions TO authenticated;
GRANT ALL ON public.workout_template_versions TO service_role;
ALTER TABLE public.workout_template_versions ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.forbid_workout_version_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'A published workout version cannot be changed or removed';
END $$;
CREATE TRIGGER forbid_workout_version_change BEFORE UPDATE OR DELETE ON public.workout_template_versions
  FOR EACH ROW EXECUTE FUNCTION public.forbid_workout_version_change();

INSERT INTO public.workout_template_versions
  (template_id, version, name, description, focus_area, difficulty_level, class_type, estimated_duration_minutes, content, published_by, published_at)
SELECT t.id, 1, t.name, t.description, t.focus_area, t.difficulty_level, t.class_type, t.estimated_duration_minutes, t.content, t.coach_id, t.updated_at
  FROM public.workout_templates t
 WHERE jsonb_array_length(t.content #> '{blocks,0,steps}') > 0;
UPDATE public.workout_templates t SET current_version_id = v.id, draft_dirty = false
  FROM public.workout_template_versions v WHERE v.template_id = t.id;
UPDATE public.workout_templates SET status = 'draft' WHERE current_version_id IS NULL AND status = 'published';

ALTER TABLE public.member_workout_plans
  ADD COLUMN version_id uuid REFERENCES public.workout_template_versions(id) ON DELETE RESTRICT;
UPDATE public.member_workout_plans p SET version_id = t.current_version_id
  FROM public.workout_templates t WHERE t.id = p.template_id;
ALTER TABLE public.member_workout_plans ALTER COLUMN version_id SET NOT NULL;
CREATE INDEX member_workout_plans_version_idx ON public.member_workout_plans (version_id);

-- ===================================================================
-- 4. Access rules for workouts and versions
-- ===================================================================
REVOKE ALL ON public.workout_templates FROM anon, authenticated;
GRANT SELECT, DELETE ON public.workout_templates TO authenticated;
GRANT INSERT (name, description, focus_area, difficulty_level, estimated_duration_minutes, tags, class_type, equipment, coach_notes, content, visibility, coach_id)
  ON public.workout_templates TO authenticated;
GRANT UPDATE (name, description, focus_area, difficulty_level, estimated_duration_minutes, tags, class_type, equipment, coach_notes, content, visibility)
  ON public.workout_templates TO authenticated;

CREATE POLICY "Staff read their own, shared and official workouts" ON public.workout_templates FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin')
     OR (public.has_role(auth.uid(), 'coach') AND (coach_id = auth.uid() OR (visibility IN ('shared','official') AND status = 'published'))));
CREATE POLICY "Coaches create their own workouts" ON public.workout_templates FOR INSERT TO authenticated
  WITH CHECK (coach_id = auth.uid()
     AND (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'coach') AND visibility <> 'official')));
CREATE POLICY "Authors and admins edit workouts" ON public.workout_templates FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')
     OR (public.has_role(auth.uid(), 'coach') AND coach_id = auth.uid() AND visibility <> 'official'))
  WITH CHECK (public.has_role(auth.uid(), 'admin')
     OR (public.has_role(auth.uid(), 'coach') AND coach_id = auth.uid() AND visibility <> 'official'));
CREATE POLICY "Authors and admins delete unpublished drafts" ON public.workout_templates FOR DELETE TO authenticated
  USING (current_version_id IS NULL
     AND (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'coach') AND coach_id = auth.uid())));

CREATE POLICY "Staff read versions of workouts they can open" ON public.workout_template_versions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin')
     OR (public.has_role(auth.uid(), 'coach') AND EXISTS (
          SELECT 1 FROM public.workout_templates t
           WHERE t.id = workout_template_versions.template_id
             AND (t.coach_id = auth.uid() OR t.visibility IN ('shared','official')))));
CREATE POLICY "Members read the version assigned to them" ON public.workout_template_versions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.member_workout_plans p
                  WHERE p.version_id = workout_template_versions.id AND p.user_id = auth.uid()));

CREATE FUNCTION public.stamp_workout_template() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  IF TG_OP = 'UPDATE' AND (NEW.content, NEW.name, NEW.description, NEW.focus_area, NEW.difficulty_level, NEW.class_type, NEW.estimated_duration_minutes)
       IS DISTINCT FROM (OLD.content, OLD.name, OLD.description, OLD.focus_area, OLD.difficulty_level, OLD.class_type, OLD.estimated_duration_minutes) THEN
    NEW.draft_dirty := true;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_workout_template BEFORE INSERT OR UPDATE ON public.workout_templates
  FOR EACH ROW EXECUTE FUNCTION public.stamp_workout_template();

-- Server-side copy of the publish rules in src/lib/workoutProgram.ts.
CREATE FUNCTION public.assert_workout_content(_content jsonb) RETURNS void
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  b jsonb; s jsonb; c jsonb; n text; lim record;
BEGIN
  IF jsonb_typeof(_content -> 'blocks') IS DISTINCT FROM 'array' OR jsonb_array_length(_content -> 'blocks') = 0 THEN
    RAISE EXCEPTION 'Add at least one block before publishing';
  END IF;
  IF jsonb_array_length(_content -> 'blocks') > 12 THEN
    RAISE EXCEPTION 'A workout can have at most 12 blocks';
  END IF;
  FOR b IN SELECT value FROM jsonb_array_elements(_content -> 'blocks') LOOP
    IF coalesce(btrim(b ->> 'title'), '') = '' OR char_length(b ->> 'title') > 60 THEN
      RAISE EXCEPTION 'Every block needs a title of up to 60 characters';
    END IF;
    IF jsonb_typeof(b -> 'steps') IS DISTINCT FROM 'array' OR jsonb_array_length(b -> 'steps') = 0 THEN
      RAISE EXCEPTION 'Block "%" has no movements yet', b ->> 'title';
    END IF;
    IF jsonb_array_length(b -> 'steps') > 30 THEN
      RAISE EXCEPTION 'Block "%" has more than 30 movements', b ->> 'title';
    END IF;
    FOR s IN SELECT value FROM jsonb_array_elements(b -> 'steps') LOOP
      n := coalesce(btrim(s ->> 'name'), '');
      IF n = '' OR char_length(n) > 80 THEN
        RAISE EXCEPTION 'Every step needs a movement name of up to 80 characters';
      END IF;
      IF coalesce(s ->> 'id', '') = '' THEN
        RAISE EXCEPTION '"%" is missing its step id', n;
      END IF;
      IF coalesce(s ->> 'mode', '') NOT IN ('sets','ladder','emom','time','open') THEN
        RAISE EXCEPTION '"%" has an unknown timer type', n;
      END IF;
      FOR lim IN SELECT * FROM (VALUES ('sets',1,50), ('rounds',1,100), ('workSeconds',0,3600), ('restSeconds',0,3600),
                                       ('prepSeconds',0,120), ('switchSeconds',0,120), ('capSeconds',0,7200)) AS l(k, lo, hi) LOOP
        IF s ? lim.k AND jsonb_typeof(s -> lim.k) <> 'null' THEN
          IF jsonb_typeof(s -> lim.k) <> 'number' THEN
            RAISE EXCEPTION '"%": % must be a number', n, lim.k;
          END IF;
          IF (s ->> lim.k)::numeric NOT BETWEEN lim.lo AND lim.hi THEN
            RAISE EXCEPTION '"%": % must be between % and %', n, lim.k, lim.lo, lim.hi;
          END IF;
        END IF;
      END LOOP;
      IF s ->> 'mode' IN ('time','emom') AND coalesce((s ->> 'workSeconds')::numeric, 0) < 1 THEN
        RAISE EXCEPTION '"%" needs a work time of at least 1 second', n;
      END IF;
      IF s ->> 'mode' = 'ladder' AND coalesce(s ->> 'ladder', '') !~ '^\s*\d{1,2}(\s*,\s*\d{1,2}){0,9}\s*$' THEN
        RAISE EXCEPTION '"%" needs ladder rungs such as 1, 2, 3', n;
      END IF;
      IF s ? 'cues' AND jsonb_typeof(s -> 'cues') <> 'null' THEN
        IF jsonb_typeof(s -> 'cues') <> 'array' OR jsonb_array_length(s -> 'cues') > 4 THEN
          RAISE EXCEPTION '"%" can show at most 4 cues', n;
        END IF;
        FOR c IN SELECT value FROM jsonb_array_elements(s -> 'cues') LOOP
          IF jsonb_typeof(c) <> 'string' OR char_length(c #>> '{}') > 80 THEN
            RAISE EXCEPTION '"%": each cue is up to 80 characters', n;
          END IF;
        END LOOP;
      END IF;
    END LOOP;
  END LOOP;
END $$;

CREATE FUNCTION public.publish_workout_template(_template_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); t public.workout_templates; v_id uuid; v_num integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  SELECT * INTO t FROM public.workout_templates WHERE id = _template_id FOR UPDATE;
  IF NOT FOUND OR NOT (public.has_role(uid, 'admin')
       OR (public.has_role(uid, 'coach') AND t.coach_id = uid AND t.visibility <> 'official')) THEN
    RAISE EXCEPTION 'Only the author or an admin can publish this workout' USING ERRCODE = '42501';
  END IF;
  IF t.status = 'archived' THEN RAISE EXCEPTION 'Restore this workout before publishing it'; END IF;
  PERFORM public.assert_workout_content(t.content);
  IF t.current_version_id IS NOT NULL AND NOT t.draft_dirty THEN
    RETURN t.current_version_id;
  END IF;
  SELECT coalesce(max(version), 0) + 1 INTO v_num FROM public.workout_template_versions WHERE template_id = t.id;
  INSERT INTO public.workout_template_versions
    (template_id, version, name, description, focus_area, difficulty_level, class_type, estimated_duration_minutes, content, published_by)
  VALUES (t.id, v_num, t.name, t.description, t.focus_area, t.difficulty_level, t.class_type, t.estimated_duration_minutes, t.content, uid)
  RETURNING id INTO v_id;
  UPDATE public.workout_templates SET status = 'published', current_version_id = v_id, draft_dirty = false WHERE id = t.id;
  RETURN v_id;
END $$;

CREATE FUNCTION public.duplicate_workout_template(_template_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); t public.workout_templates; v public.workout_template_versions; own boolean; new_id uuid;
BEGIN
  IF uid IS NULL OR NOT (public.has_role(uid, 'admin') OR public.has_role(uid, 'coach')) THEN
    RAISE EXCEPTION 'Only coaches can copy workouts' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO t FROM public.workout_templates WHERE id = _template_id;
  own := FOUND AND (public.has_role(uid, 'admin') OR t.coach_id = uid);
  IF NOT FOUND OR NOT (own OR (t.visibility IN ('shared','official') AND t.status = 'published')) THEN
    RAISE EXCEPTION 'Workout not found' USING ERRCODE = '42501';
  END IF;
  IF NOT own THEN
    -- Someone else's workout: copy what they published, never their unpublished edits or private notes.
    SELECT * INTO v FROM public.workout_template_versions WHERE id = t.current_version_id;
    t.name := v.name; t.description := v.description; t.focus_area := v.focus_area; t.difficulty_level := v.difficulty_level;
    t.class_type := v.class_type; t.estimated_duration_minutes := v.estimated_duration_minutes; t.content := v.content; t.coach_notes := NULL;
  END IF;
  INSERT INTO public.workout_templates
    (name, description, coach_id, focus_area, difficulty_level, estimated_duration_minutes, tags, class_type, equipment, coach_notes, content, visibility, status, duplicated_from)
  VALUES (left(t.name, 113) || ' (copy)', t.description, uid, t.focus_area, t.difficulty_level, t.estimated_duration_minutes, t.tags, t.class_type, t.equipment,
          t.coach_notes, t.content, 'private', 'draft', t.id)
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE FUNCTION public.set_workout_template_archived(_template_id uuid, _archived boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); t public.workout_templates;
BEGIN
  SELECT * INTO t FROM public.workout_templates WHERE id = _template_id FOR UPDATE;
  IF uid IS NULL OR NOT FOUND OR NOT (public.has_role(uid, 'admin')
       OR (public.has_role(uid, 'coach') AND t.coach_id = uid AND t.visibility <> 'official')) THEN
    RAISE EXCEPTION 'Only the author or an admin can archive this workout' USING ERRCODE = '42501';
  END IF;
  UPDATE public.workout_templates
     SET status = CASE WHEN _archived THEN 'archived' WHEN current_version_id IS NULL THEN 'draft' ELSE 'published' END
   WHERE id = t.id;
END $$;

-- An assignment always points at the exact published version the member was given.
CREATE FUNCTION public.pin_workout_plan_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v uuid; st text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.template_id = OLD.template_id THEN
    NEW.version_id := OLD.version_id;
    RETURN NEW;
  END IF;
  SELECT current_version_id, status INTO v, st FROM public.workout_templates WHERE id = NEW.template_id;
  IF v IS NULL OR st = 'archived' THEN
    RAISE EXCEPTION 'Publish this workout before assigning it to a member';
  END IF;
  NEW.version_id := v;
  RETURN NEW;
END $$;
CREATE TRIGGER pin_workout_plan_version BEFORE INSERT OR UPDATE OF template_id, version_id ON public.member_workout_plans
  FOR EACH ROW EXECUTE FUNCTION public.pin_workout_plan_version();

-- ===================================================================
-- 5. Studio display sessions
-- ===================================================================
CREATE TABLE public.display_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.workout_templates(id) ON DELETE RESTRICT,
  version_id uuid NOT NULL REFERENCES public.workout_template_versions(id) ON DELETE RESTRICT,
  schedule_id uuid REFERENCES public.class_schedules(id) ON DELETE SET NULL,
  owner_id uuid NOT NULL,
  title text NOT NULL,
  content jsonb NOT NULL,
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('ready','running','paused','ended')),
  segment_index integer NOT NULL DEFAULT 0 CHECK (segment_index BETWEEN 0 AND 5000),
  elapsed_ms integer NOT NULL DEFAULT 0 CHECK (elapsed_ms BETWEEN 0 AND 86400000),
  anchor_at timestamptz,
  sound boolean NOT NULL DEFAULT false,
  seq bigint NOT NULL DEFAULT 0,
  last_actor uuid,
  display_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  ended_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX display_sessions_owner_idx ON public.display_sessions (owner_id, created_at DESC);
CREATE INDEX display_sessions_schedule_idx ON public.display_sessions (schedule_id) WHERE schedule_id IS NOT NULL;
CREATE INDEX display_sessions_template_idx ON public.display_sessions (template_id);
CREATE INDEX display_sessions_version_idx ON public.display_sessions (version_id);
REVOKE ALL ON public.display_sessions FROM anon, authenticated;
GRANT SELECT ON public.display_sessions TO authenticated;
GRANT ALL ON public.display_sessions TO service_role;
ALTER TABLE public.display_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.display_commands (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES public.display_sessions(id) ON DELETE CASCADE,
  seq bigint NOT NULL,
  actor_id uuid,
  command text NOT NULL,
  segment_index integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX display_commands_session_idx ON public.display_commands (session_id, seq);
REVOKE ALL ON public.display_commands FROM anon, authenticated;
GRANT SELECT ON public.display_commands TO authenticated;
GRANT ALL ON public.display_commands TO service_role;
ALTER TABLE public.display_commands ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.can_control_display(_session_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.display_sessions d
     WHERE d.id = _session_id
       AND (public.has_role(auth.uid(), 'admin')
        OR (public.has_role(auth.uid(), 'coach') AND (d.owner_id = auth.uid() OR EXISTS (
              SELECT 1 FROM public.class_schedules s JOIN public.classes c ON c.id = s.class_id
               WHERE s.id = d.schedule_id AND (s.coach_id = auth.uid() OR c.coach_id = auth.uid()))))))
$$;

CREATE POLICY "Staff see the display sessions they control" ON public.display_sessions FOR SELECT TO authenticated
  USING (public.can_control_display(id));
CREATE POLICY "Staff see the control log of their display sessions" ON public.display_commands FOR SELECT TO authenticated
  USING (public.can_control_display(session_id));

CREATE FUNCTION public.display_session_payload(_session_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'server_now', clock_timestamp(),
    'session', to_jsonb(d) || jsonb_build_object(
      'version', v.version,
      'class_name', ct.name,
      'class_start', s.start_time))
    FROM public.display_sessions d
    JOIN public.workout_template_versions v ON v.id = d.version_id
    LEFT JOIN public.class_schedules s ON s.id = d.schedule_id
    LEFT JOIN public.classes c ON c.id = s.class_id
    LEFT JOIN public.class_types ct ON ct.id = c.class_type_id
   WHERE d.id = _session_id
$$;

CREATE FUNCTION public.start_display_session(_template_id uuid, _schedule_id uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); is_admin boolean; t public.workout_templates; v public.workout_template_versions; v_id uuid; new_id uuid;
BEGIN
  is_admin := uid IS NOT NULL AND public.has_role(uid, 'admin');
  IF uid IS NULL OR NOT (is_admin OR public.has_role(uid, 'coach')) THEN
    RAISE EXCEPTION 'Only coaches can present a workout' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO t FROM public.workout_templates WHERE id = _template_id FOR UPDATE;
  IF NOT FOUND OR NOT (is_admin OR t.coach_id = uid OR (t.visibility IN ('shared','official') AND t.status = 'published')) THEN
    RAISE EXCEPTION 'Workout not found' USING ERRCODE = '42501';
  END IF;
  IF t.status = 'archived' THEN RAISE EXCEPTION 'An archived workout cannot be presented. Restore it first.'; END IF;
  IF _schedule_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.class_schedules s JOIN public.classes c ON c.id = s.class_id
        WHERE s.id = _schedule_id AND s.status = 'scheduled' AND (is_admin OR s.coach_id = uid OR c.coach_id = uid)) THEN
    RAISE EXCEPTION 'That class is cancelled or is not assigned to you';
  END IF;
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

CREATE FUNCTION public.get_display_session(_session_id uuid, _known_seq bigint DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  cur bigint; seen timestamptz;
BEGIN
  IF NOT public.can_control_display(_session_id) THEN
    RAISE EXCEPTION 'You do not have access to this display session' USING ERRCODE = '42501';
  END IF;
  SELECT seq, display_seen_at INTO cur, seen FROM public.display_sessions WHERE id = _session_id;
  IF _known_seq IS NOT NULL AND cur = _known_seq THEN
    RETURN jsonb_build_object('server_now', clock_timestamp(), 'unchanged', true, 'display_seen_at', seen);
  END IF;
  RETURN public.display_session_payload(_session_id);
END $$;

CREATE FUNCTION public.display_command(_session_id uuid, _seq bigint, _command text, _index integer DEFAULT NULL, _elapsed_ms integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); d public.display_sessions; ts timestamptz := clock_timestamp(); idx integer; ms integer;
BEGIN
  IF NOT public.can_control_display(_session_id) THEN
    RAISE EXCEPTION 'You do not have access to this display session' USING ERRCODE = '42501';
  END IF;
  IF _command NOT IN ('start','pause','seek','sound_on','sound_off','end') THEN
    RAISE EXCEPTION 'Unknown display command';
  END IF;
  SELECT * INTO d FROM public.display_sessions WHERE id = _session_id FOR UPDATE;
  -- A command built on an older state (or sent twice) is ignored; the caller gets the current state back.
  IF d.seq <> _seq OR d.status = 'ended' THEN
    RETURN public.display_session_payload(d.id) || jsonb_build_object('stale', true);
  END IF;
  idx := least(greatest(coalesce(_index, d.segment_index), 0), 5000);
  ms := least(greatest(coalesce(_elapsed_ms, d.elapsed_ms), 0), 86400000);
  UPDATE public.display_sessions SET
    status = CASE _command WHEN 'start' THEN 'running' WHEN 'pause' THEN 'paused' WHEN 'end' THEN 'ended' ELSE status END,
    segment_index = CASE WHEN _command IN ('start','pause','seek','end') THEN idx ELSE segment_index END,
    elapsed_ms = CASE WHEN _command IN ('start','pause','seek','end') THEN ms ELSE elapsed_ms END,
    anchor_at = CASE _command WHEN 'start' THEN ts WHEN 'pause' THEN NULL WHEN 'end' THEN NULL
                  WHEN 'seek' THEN CASE WHEN status = 'running' THEN ts END ELSE anchor_at END,
    sound = CASE _command WHEN 'sound_on' THEN true WHEN 'sound_off' THEN false ELSE sound END,
    started_at = CASE WHEN _command = 'start' THEN coalesce(started_at, ts) ELSE started_at END,
    ended_at = CASE WHEN _command = 'end' THEN ts ELSE ended_at END,
    seq = seq + 1, last_actor = uid, updated_at = ts
  WHERE id = d.id;
  INSERT INTO public.display_commands (session_id, seq, actor_id, command, segment_index) VALUES (d.id, d.seq + 1, uid, _command, idx);
  RETURN public.display_session_payload(d.id) || jsonb_build_object('stale', false);
END $$;

-- Live coaching change: swap the wording of one step for this session only. Timing never changes.
CREATE FUNCTION public.display_override_step(_session_id uuid, _seq bigint, _step_id text, _name text, _dose text, _cues text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); d public.display_sessions; bi integer; si integer; step jsonb; cue_list jsonb;
BEGIN
  IF NOT public.can_control_display(_session_id) THEN
    RAISE EXCEPTION 'You do not have access to this display session' USING ERRCODE = '42501';
  END IF;
  IF coalesce(btrim(_name), '') = '' THEN RAISE EXCEPTION 'A movement name is required'; END IF;
  SELECT * INTO d FROM public.display_sessions WHERE id = _session_id FOR UPDATE;
  IF d.seq <> _seq OR d.status = 'ended' THEN
    RETURN public.display_session_payload(d.id) || jsonb_build_object('stale', true);
  END IF;
  SELECT (b.ord - 1)::integer, (s.ord - 1)::integer INTO bi, si
    FROM jsonb_array_elements(d.content -> 'blocks') WITH ORDINALITY AS b(val, ord),
         jsonb_array_elements(b.val -> 'steps') WITH ORDINALITY AS s(val, ord)
   WHERE s.val ->> 'id' = _step_id LIMIT 1;
  IF bi IS NULL THEN RAISE EXCEPTION 'That step is not part of this session'; END IF;
  SELECT coalesce(jsonb_agg(left(btrim(x.c), 80) ORDER BY x.o), '[]'::jsonb) INTO cue_list
    FROM (SELECT c, o FROM unnest(coalesce(_cues, '{}'::text[])) WITH ORDINALITY AS u(c, o) WHERE btrim(c) <> '' ORDER BY o LIMIT 4) x;
  step := (d.content #> ARRAY['blocks', bi::text, 'steps', si::text])
          || jsonb_build_object('name', left(btrim(_name), 80), 'doseOverride', nullif(left(btrim(coalesce(_dose, '')), 60), ''), 'cues', cue_list);
  UPDATE public.display_sessions
     SET content = jsonb_set(content, ARRAY['blocks', bi::text, 'steps', si::text], step),
         seq = seq + 1, last_actor = uid, updated_at = clock_timestamp()
   WHERE id = d.id;
  INSERT INTO public.display_commands (session_id, seq, actor_id, command, segment_index) VALUES (d.id, d.seq + 1, uid, 'edit_step', d.segment_index);
  RETURN public.display_session_payload(d.id) || jsonb_build_object('stale', false);
END $$;

CREATE FUNCTION public.display_heartbeat(_session_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.display_sessions SET display_seen_at = clock_timestamp()
   WHERE id = _session_id AND status <> 'ended' AND public.can_control_display(_session_id)
$$;

-- Cancelling a class ends the display session that was prepared for it.
CREATE FUNCTION public.end_display_for_cancelled_class() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.display_sessions
     SET status = 'ended', ended_at = clock_timestamp(), anchor_at = NULL, seq = seq + 1, updated_at = clock_timestamp()
   WHERE schedule_id = NEW.id AND status <> 'ended';
  RETURN NULL;
END $$;
CREATE TRIGGER end_display_for_cancelled_class AFTER UPDATE OF status ON public.class_schedules
  FOR EACH ROW WHEN (NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.end_display_for_cancelled_class();

-- ===================================================================
-- 6. Live updates: a data-free ring on a private per-session topic
-- ===================================================================
CREATE FUNCTION public.ring_display_session() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  BEGIN
    PERFORM realtime.send(jsonb_build_object('seq', NEW.seq), 'changed', 'display:' || NEW.id::text, true);
  EXCEPTION WHEN OTHERS THEN
    NULL; -- Live updates are an optimisation; devices also re-check on a timer.
  END;
  RETURN NULL;
END $$;
CREATE TRIGGER ring_display_session AFTER UPDATE ON public.display_sessions
  FOR EACH ROW WHEN (NEW.seq IS DISTINCT FROM OLD.seq) EXECUTE FUNCTION public.ring_display_session();

CREATE FUNCTION public.can_listen_display(_topic text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN _topic ~ '^display:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              THEN public.can_control_display(substring(_topic FROM 9)::uuid) ELSE false END
$$;
CREATE POLICY "Staff listen to the display sessions they control" ON realtime.messages FOR SELECT TO authenticated
  USING (realtime.topic() LIKE 'display:%' AND public.can_listen_display(realtime.topic()));

-- ===================================================================
-- 7. Who may call what
-- ===================================================================
REVOKE EXECUTE ON FUNCTION
  public.forbid_workout_version_change(), public.stamp_workout_template(), public.assert_workout_content(jsonb),
  public.pin_workout_plan_version(), public.display_session_payload(uuid), public.end_display_for_cancelled_class(),
  public.ring_display_session(),
  public.publish_workout_template(uuid), public.duplicate_workout_template(uuid), public.set_workout_template_archived(uuid, boolean),
  public.can_control_display(uuid), public.can_listen_display(text), public.start_display_session(uuid, uuid),
  public.get_display_session(uuid, bigint), public.display_command(uuid, bigint, text, integer, integer),
  public.display_override_step(uuid, bigint, text, text, text, text[]), public.display_heartbeat(uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.publish_workout_template(uuid), public.duplicate_workout_template(uuid), public.set_workout_template_archived(uuid, boolean),
  public.can_control_display(uuid), public.can_listen_display(text), public.start_display_session(uuid, uuid),
  public.get_display_session(uuid, bigint), public.display_command(uuid, bigint, text, integer, integer),
  public.display_override_step(uuid, bigint, text, text, text, text[]), public.display_heartbeat(uuid)
TO authenticated, service_role;
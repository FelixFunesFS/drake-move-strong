CREATE OR REPLACE FUNCTION public.assert_workout_content(_content jsonb)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  b jsonb; s jsonb; c jsonb; n text; lim record;
  p jsonb; rung numeric; start_reps numeric; rep_step numeric; last_reps numeric; interval_count numeric;
  m_row jsonb; m_rep jsonb; m_count integer; m_len integer; has_matrix boolean;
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

      has_matrix := false;
      IF s ? 'roundMatrix' AND jsonb_typeof(s -> 'roundMatrix') IS DISTINCT FROM 'null' THEN
        IF jsonb_typeof(s -> 'roundMatrix') IS DISTINCT FROM 'array' THEN
          RAISE EXCEPTION '"%": round matrix must be a list of movements', n;
        END IF;
        IF jsonb_array_length(s -> 'roundMatrix') > 6 THEN
          RAISE EXCEPTION '"%": a round matrix lists at most 6 movements', n;
        END IF;
        IF jsonb_array_length(s -> 'roundMatrix') > 0 THEN
          has_matrix := true;
          m_count := null;
          FOR m_row IN SELECT value FROM jsonb_array_elements(s -> 'roundMatrix') LOOP
            IF jsonb_typeof(m_row) IS DISTINCT FROM 'object' THEN
              RAISE EXCEPTION '"%": each round matrix row must be an object', n;
            END IF;
            IF coalesce(btrim(m_row ->> 'name'), '') = '' OR char_length(m_row ->> 'name') > 40 THEN
              RAISE EXCEPTION '"%": each movement in a round matrix is 1 to 40 characters', n;
            END IF;
            IF jsonb_typeof(m_row -> 'reps') IS DISTINCT FROM 'array' THEN
              RAISE EXCEPTION '"%": each movement needs round reps', n;
            END IF;
            m_len := jsonb_array_length(m_row -> 'reps');
            IF m_len < 1 OR m_len > 10 THEN
              RAISE EXCEPTION '"%": a round matrix has 1 to 10 rounds', n;
            END IF;
            IF m_count IS NULL THEN
              m_count := m_len;
            ELSIF m_len <> m_count THEN
              RAISE EXCEPTION '"%": every movement in the round matrix needs the same number of rounds', n;
            END IF;
            FOR m_rep IN SELECT value FROM jsonb_array_elements(m_row -> 'reps') LOOP
              IF jsonb_typeof(m_rep) IS DISTINCT FROM 'string' OR coalesce(btrim(m_rep #>> '{}'), '') = '' OR char_length(m_rep #>> '{}') > 12 THEN
                RAISE EXCEPTION '"%": each round rep target is 1 to 12 characters', n;
              END IF;
            END LOOP;
          END LOOP;
        END IF;
      END IF;

      IF s ->> 'mode' = 'ladder' AND NOT has_matrix THEN
        IF coalesce(s ->> 'ladder', '') !~ '^\s*\d{1,2}(\s*,\s*\d{1,2}){0,9}\s*$' THEN
          RAISE EXCEPTION '"%" needs ladder rungs such as 1, 2, 3', n;
        END IF;
        FOR rung IN SELECT trim(value)::numeric FROM regexp_split_to_table(s ->> 'ladder', '\s*,\s*') AS value LOOP
          IF rung < 1 THEN
            RAISE EXCEPTION '"%": every ladder rung must be at least 1 rep', n;
          END IF;
        END LOOP;
      END IF;
      IF s ->> 'mode' = 'emom' AND s ? 'repProgression' AND jsonb_typeof(s -> 'repProgression') IS DISTINCT FROM 'null' THEN
        p := s -> 'repProgression';
        IF jsonb_typeof(p) IS DISTINCT FROM 'object' THEN
          RAISE EXCEPTION '"%": rep progression must be an object', n;
        END IF;
        IF jsonb_typeof(p -> 'start') IS DISTINCT FROM 'number' OR jsonb_typeof(p -> 'step') IS DISTINCT FROM 'number' THEN
          RAISE EXCEPTION '"%": starting reps and rep change must be numbers', n;
        END IF;
        start_reps := (p ->> 'start')::numeric;
        rep_step := (p ->> 'step')::numeric;
        IF start_reps <> trunc(start_reps) OR start_reps NOT BETWEEN 1 AND 99 THEN
          RAISE EXCEPTION '"%": starting reps must be a whole number from 1 to 99', n;
        END IF;
        IF rep_step <> trunc(rep_step) OR rep_step = 0 OR rep_step NOT BETWEEN -50 AND 50 THEN
          RAISE EXCEPTION '"%": rep change must be a non-zero whole number from -50 to 50', n;
        END IF;
        IF coalesce(btrim(p ->> 'unit'), '') = '' OR char_length(p ->> 'unit') > 24 THEN
          RAISE EXCEPTION '"%": reps label must be 1 to 24 characters', n;
        END IF;
        interval_count := greatest(1, coalesce((s ->> 'rounds')::numeric, 1));
        last_reps := start_reps + (interval_count - 1) * rep_step;
        IF least(start_reps, last_reps) < 1 OR greatest(start_reps, last_reps) > 99 THEN
          RAISE EXCEPTION '"%": progression must stay between 1 and 99 reps across all % intervals', n, interval_count;
        END IF;
      END IF;
      IF s ? 'loadSequence' AND jsonb_typeof(s -> 'loadSequence') IS DISTINCT FROM 'null' THEN
        IF jsonb_typeof(s -> 'loadSequence') IS DISTINCT FROM 'array' OR jsonb_array_length(s -> 'loadSequence') > 100 THEN
          RAISE EXCEPTION '"%": use at most 100 round loads', n;
        END IF;
        FOR c IN SELECT value FROM jsonb_array_elements(s -> 'loadSequence') LOOP
          IF jsonb_typeof(c) IS DISTINCT FROM 'string' OR char_length(c #>> '{}') > 60 THEN
            RAISE EXCEPTION '"%": each round load is up to 60 characters', n;
          END IF;
        END LOOP;
      END IF;
      IF s ? 'parts' AND jsonb_typeof(s -> 'parts') IS DISTINCT FROM 'null' THEN
        IF jsonb_typeof(s -> 'parts') IS DISTINCT FROM 'array' OR jsonb_array_length(s -> 'parts') > 6 THEN
          RAISE EXCEPTION '"%": a complex lists at most 6 movements', n;
        END IF;
        FOR c IN SELECT value FROM jsonb_array_elements(s -> 'parts') LOOP
          IF jsonb_typeof(c) IS DISTINCT FROM 'string' OR coalesce(btrim(c #>> '{}'), '') = '' OR char_length(c #>> '{}') > 40 THEN
            RAISE EXCEPTION '"%": each movement in a complex is 1 to 40 characters', n;
          END IF;
        END LOOP;
      END IF;
      IF char_length(coalesce(s ->> 'load', '')) > 60 THEN
        RAISE EXCEPTION '"%": load guidance is up to 60 characters', n;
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
END $function$;
CREATE OR REPLACE FUNCTION public.challenge_member_internal(_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT _user IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = _user AND r.role IN ('admin', 'coach', 'front_desk'))
    OR EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = _user AND m.status IN ('active', 'past_due', 'paused')));
$$;

CREATE OR REPLACE FUNCTION public.challenge_amount_internal(_value numeric)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT CASE WHEN _value = trunc(_value) THEN to_char(_value, 'FM999,999,999,990')
              ELSE rtrim(to_char(_value, 'FM999,999,999,990.00'), '0') END;
$$;

-- One challenge with its studio numbers and, when _user has joined, their own progress.
CREATE OR REPLACE FUNCTION public.challenge_card_internal(_challenge uuid, _user uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', c.id, 'title', c.title, 'tagline', c.tagline, 'description', c.description, 'kind', c.kind,
    'unit_one', c.unit_one, 'unit_many', c.unit_many, 'decimals', c.decimals, 'target', c.target,
    'quick_add', to_jsonb(c.quick_add), 'max_per_day', c.max_per_day, 'starts_on', c.starts_on, 'ends_on', c.ends_on,
    'reward', c.reward, 'show_board', c.show_board, 'status', c.status,
    'participants', agg.participants, 'finishers', agg.finishers, 'studio_total', agg.studio_total,
    'me', CASE WHEN me.id IS NULL THEN NULL ELSE jsonb_build_object(
      'total', me.total, 'on_board', me.on_board,
      'joined_on', (me.joined_at AT TIME ZONE 'America/New_York')::date,
      'completed_at', me.completed_at,
      'today_total', COALESCE((SELECT sum(l.amount) FROM public.challenge_logs l
                                WHERE l.enrollment_id = me.id AND l.logged_for = (now() AT TIME ZONE 'America/New_York')::date), 0),
      'rank', (SELECT 1 + count(*) FROM public.challenge_enrollments o WHERE o.challenge_id = c.id AND o.total > me.total),
      'finish_place', CASE WHEN me.completed_at IS NULL THEN NULL ELSE
        (SELECT count(*) FROM public.challenge_enrollments o WHERE o.challenge_id = c.id AND o.completed_at <= me.completed_at) END
    ) END)
  FROM public.challenges c
  LEFT JOIN public.challenge_enrollments me ON me.challenge_id = c.id AND me.user_id = _user
  CROSS JOIN LATERAL (
    SELECT count(*) AS participants, count(e.completed_at) AS finishers, COALESCE(sum(e.total), 0) AS studio_total
      FROM public.challenge_enrollments e WHERE e.challenge_id = c.id) agg
  WHERE c.id = _challenge;
$$;

-- Open challenges plus every challenge the caller has taken part in. Entries stay open 3 days after the end date.
CREATE OR REPLACE FUNCTION public.challenge_overview()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user uuid := auth.uid(); v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  RETURN jsonb_build_object(
    'eligible', public.challenge_member_internal(v_user),
    'today', v_today,
    'challenges', COALESCE((
      SELECT jsonb_agg(public.challenge_card_internal(c.id, v_user) ORDER BY c.starts_on DESC, c.created_at DESC)
        FROM public.challenges c
       WHERE (c.status = 'published' AND c.ends_on + 3 >= v_today)
          OR (c.status IN ('published', 'archived')
              AND EXISTS (SELECT 1 FROM public.challenge_enrollments e WHERE e.challenge_id = c.id AND e.user_id = v_user))), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.challenge_detail(_challenge uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_c public.challenges%ROWTYPE;
  v_me public.challenge_enrollments%ROWTYPE;
  v_eligible boolean;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  SELECT * INTO v_c FROM public.challenges WHERE id = _challenge;
  SELECT * INTO v_me FROM public.challenge_enrollments WHERE challenge_id = _challenge AND user_id = v_user;
  IF v_c.id IS NULL
     OR ((v_c.status = 'draft' OR (v_c.status = 'archived' AND v_me.id IS NULL)) AND NOT public.has_role(v_user, 'admin')) THEN
    RAISE EXCEPTION 'This challenge is not available.';
  END IF;
  v_eligible := public.challenge_member_internal(v_user);

  RETURN jsonb_build_object(
    'eligible', v_eligible,
    'today', (now() AT TIME ZONE 'America/New_York')::date,
    'challenge', public.challenge_card_internal(_challenge, v_user),
    'entries', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', l.id, 'amount', l.amount, 'day', l.logged_for, 'note', l.note, 'at', l.created_at)
                       ORDER BY l.logged_for DESC, l.created_at DESC)
        FROM (SELECT * FROM public.challenge_logs WHERE enrollment_id = v_me.id ORDER BY logged_for DESC, created_at DESC LIMIT 200) l), '[]'::jsonb),
    'days', COALESCE((
      SELECT jsonb_object_agg(d.logged_for, d.total)
        FROM (SELECT logged_for, sum(amount) AS total FROM public.challenge_logs WHERE enrollment_id = v_me.id GROUP BY logged_for) d), '{}'::jsonb),
    -- Names appear only for members who chose to be shown, and only to members and staff.
    'board', CASE WHEN v_c.show_board AND v_eligible THEN COALESCE((
      SELECT jsonb_agg(jsonb_build_object('place', b.place, 'name', b.name, 'total', b.total, 'finished', b.finished, 'me', b.me, 'hidden', b.hidden)
                       ORDER BY b.place, b.name)
        FROM (
          SELECT rank() OVER (ORDER BY e.total DESC) AS place,
                 COALESCE(NULLIF(btrim(p.first_name), ''), 'Member')
                   || CASE WHEN NULLIF(btrim(p.last_name), '') IS NULL THEN '' ELSE ' ' || upper(left(btrim(p.last_name), 1)) || '.' END AS name,
                 e.total, e.completed_at IS NOT NULL AS finished, e.user_id = v_user AS me, NOT e.on_board AS hidden, e.on_board
            FROM public.challenge_enrollments e JOIN public.profiles p ON p.id = e.user_id
           WHERE e.challenge_id = _challenge) b
       WHERE (b.on_board AND b.place <= 50) OR b.me), '[]'::jsonb) ELSE NULL END);
END $$;

CREATE OR REPLACE FUNCTION public.join_challenge(_challenge uuid, _on_board boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user uuid := auth.uid(); v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_c public.challenges%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  IF NOT public.challenge_member_internal(v_user) THEN
    RAISE EXCEPTION 'Challenges are included with every membership. Start or resume your membership to join.';
  END IF;
  SELECT * INTO v_c FROM public.challenges WHERE id = _challenge AND status = 'published';
  IF NOT FOUND THEN RAISE EXCEPTION 'This challenge is not open.'; END IF;
  IF v_today > v_c.ends_on THEN RAISE EXCEPTION 'This challenge has ended.'; END IF;
  INSERT INTO public.challenge_enrollments (challenge_id, user_id, on_board)
  VALUES (_challenge, v_user, COALESCE(_on_board, true))
  ON CONFLICT (challenge_id, user_id) DO NOTHING;
  RETURN public.challenge_card_internal(_challenge, v_user);
END $$;

CREATE OR REPLACE FUNCTION public.log_challenge_progress(_challenge uuid, _amount numeric, _day date DEFAULT NULL, _note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'America/New_York')::date;
  v_c public.challenges%ROWTYPE;
  v_me public.challenge_enrollments%ROWTYPE;
  v_day date;
  v_amount numeric;
  v_day_total numeric;
  v_day_entries integer;
  v_total numeric;
  v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  IF NOT public.challenge_member_internal(v_user) THEN
    RAISE EXCEPTION 'Challenges are included with every membership. Start or resume your membership to keep logging.';
  END IF;
  SELECT * INTO v_c FROM public.challenges WHERE id = _challenge AND status = 'published';
  IF NOT FOUND THEN RAISE EXCEPTION 'This challenge is not open.'; END IF;
  SELECT * INTO v_me FROM public.challenge_enrollments WHERE challenge_id = _challenge AND user_id = v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Join this challenge first.'; END IF;

  IF v_today < v_c.starts_on THEN
    RAISE EXCEPTION 'This challenge starts on %.', to_char(v_c.starts_on, 'FMMonth FMDD');
  END IF;
  IF v_today > v_c.ends_on + 3 THEN RAISE EXCEPTION 'This challenge has closed.'; END IF;
  v_day := COALESCE(_day, LEAST(v_today, v_c.ends_on));
  IF v_day < v_c.starts_on OR v_day > LEAST(v_today, v_c.ends_on) THEN
    RAISE EXCEPTION 'Pick a day from % to %.', to_char(v_c.starts_on, 'FMMon FMDD'), to_char(LEAST(v_today, v_c.ends_on), 'FMMon FMDD');
  END IF;

  v_amount := round(_amount, v_c.decimals);
  IF v_amount IS NULL OR v_amount <= 0 THEN RAISE EXCEPTION 'Enter an amount above zero.'; END IF;
  SELECT COALESCE(sum(amount), 0), count(*) INTO v_day_total, v_day_entries
    FROM public.challenge_logs WHERE enrollment_id = v_me.id AND logged_for = v_day;
  IF v_day_total + v_amount > v_c.max_per_day THEN
    RAISE EXCEPTION 'This challenge accepts up to % % a day, and % already % logged for that day. Check the number.',
      public.challenge_amount_internal(v_c.max_per_day), v_c.unit_many, public.challenge_amount_internal(v_day_total),
      CASE WHEN v_day_total = 1 THEN 'is' ELSE 'are' END;
  END IF;
  IF v_day_entries >= 40 THEN RAISE EXCEPTION 'That day already has 40 entries. Remove one or combine them.'; END IF;

  INSERT INTO public.challenge_logs (enrollment_id, challenge_id, user_id, amount, logged_for, note)
  VALUES (v_me.id, _challenge, v_user, v_amount, v_day, NULLIF(left(btrim(COALESCE(_note, '')), 200), ''))
  RETURNING id INTO v_id;
  SELECT COALESCE(sum(amount), 0) INTO v_total FROM public.challenge_logs WHERE enrollment_id = v_me.id;
  UPDATE public.challenge_enrollments
     SET total = v_total, last_logged_at = now(),
         completed_at = CASE WHEN v_total >= v_c.target THEN COALESCE(completed_at, now()) ELSE NULL END
   WHERE id = v_me.id;

  RETURN jsonb_build_object('entry_id', v_id, 'amount', v_amount, 'day', v_day, 'previous_total', v_me.total, 'total', v_total,
    'target', v_c.target, 'just_completed', v_me.completed_at IS NULL AND v_total >= v_c.target);
END $$;

CREATE OR REPLACE FUNCTION public.remove_challenge_log(_log uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'America/New_York')::date;
  v_admin boolean;
  v_log public.challenge_logs%ROWTYPE;
  v_c public.challenges%ROWTYPE;
  v_total numeric;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  v_admin := COALESCE(public.has_role(v_user, 'admin'), false);
  SELECT * INTO v_log FROM public.challenge_logs WHERE id = _log;
  IF NOT FOUND OR (v_log.user_id <> v_user AND NOT v_admin) THEN RAISE EXCEPTION 'That entry no longer exists.'; END IF;
  SELECT * INTO v_c FROM public.challenges WHERE id = v_log.challenge_id;
  IF NOT v_admin AND v_today > v_c.ends_on + 3 THEN
    RAISE EXCEPTION 'This challenge has closed, so its entries are final.';
  END IF;

  PERFORM 1 FROM public.challenge_enrollments WHERE id = v_log.enrollment_id FOR UPDATE;
  DELETE FROM public.challenge_logs WHERE id = _log;
  SELECT COALESCE(sum(amount), 0) INTO v_total FROM public.challenge_logs WHERE enrollment_id = v_log.enrollment_id;
  UPDATE public.challenge_enrollments
     SET total = v_total,
         last_logged_at = (SELECT max(created_at) FROM public.challenge_logs WHERE enrollment_id = v_log.enrollment_id),
         completed_at = CASE WHEN v_total >= v_c.target THEN COALESCE(completed_at, now()) ELSE NULL END
   WHERE id = v_log.enrollment_id;

  IF v_log.user_id <> v_user THEN
    INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
    VALUES (v_user, 'challenge.entry_removed', 'member', v_log.user_id::text,
            jsonb_build_object('challenge_id', v_log.challenge_id, 'challenge', v_c.title, 'amount', v_log.amount, 'day', v_log.logged_for));
  END IF;
  RETURN jsonb_build_object('total', v_total, 'amount', v_log.amount);
END $$;

CREATE OR REPLACE FUNCTION public.set_challenge_board(_challenge uuid, _on_board boolean)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  UPDATE public.challenge_enrollments SET on_board = COALESCE(_on_board, false) WHERE challenge_id = _challenge AND user_id = v_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'Join this challenge first.'; END IF;
  RETURN COALESCE(_on_board, false);
END $$;

CREATE OR REPLACE FUNCTION public.leave_challenge(_challenge uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  DELETE FROM public.challenge_enrollments WHERE challenge_id = _challenge AND user_id = v_user;
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.admin_challenges()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN RAISE EXCEPTION 'Admin access required'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(public.challenge_card_internal(c.id, NULL) || jsonb_build_object(
             'created_at', c.created_at,
             'active_7d', (SELECT count(*) FROM public.challenge_enrollments e
                            WHERE e.challenge_id = c.id AND e.last_logged_at >= now() - interval '7 days'))
           ORDER BY c.starts_on DESC, c.created_at DESC)
      FROM public.challenges c), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.admin_challenge_participants(_challenge uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN RAISE EXCEPTION 'Admin access required'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
             'user_id', e.user_id,
             'name', COALESCE(NULLIF(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), 'Member'),
             'email', p.email, 'total', e.total, 'joined_at', e.joined_at, 'last_logged_at', e.last_logged_at,
             'completed_at', e.completed_at, 'on_board', e.on_board,
             'days_logged', (SELECT count(DISTINCT l.logged_for) FROM public.challenge_logs l WHERE l.enrollment_id = e.id),
             'entries', (SELECT count(*) FROM public.challenge_logs l WHERE l.enrollment_id = e.id))
           ORDER BY e.total DESC, e.joined_at)
      FROM public.challenge_enrollments e JOIN public.profiles p ON p.id = e.user_id
     WHERE e.challenge_id = _challenge), '[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION
  public.challenge_member_internal(uuid), public.challenge_amount_internal(numeric), public.challenge_card_internal(uuid, uuid),
  public.challenge_overview(), public.challenge_detail(uuid), public.join_challenge(uuid, boolean),
  public.log_challenge_progress(uuid, numeric, date, text), public.remove_challenge_log(uuid),
  public.set_challenge_board(uuid, boolean), public.leave_challenge(uuid),
  public.admin_challenges(), public.admin_challenge_participants(uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.challenge_overview(), public.challenge_detail(uuid), public.join_challenge(uuid, boolean),
  public.log_challenge_progress(uuid, numeric, date, text), public.remove_challenge_log(uuid),
  public.set_challenge_board(uuid, boolean), public.leave_challenge(uuid),
  public.admin_challenges(), public.admin_challenge_participants(uuid)
TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION
  public.challenge_member_internal(uuid), public.challenge_amount_internal(numeric), public.challenge_card_internal(uuid, uuid)
TO service_role;

-- Privacy: challenge entries are part of "Download my data" and are removed when an account is deleted.
DO $patch$
DECLARE v_def text; v_new text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'anonymize_member_internal';
  IF v_def IS NULL THEN RAISE EXCEPTION 'anonymize_member_internal was not found'; END IF;
  IF position('challenge_enrollments' IN v_def) = 0 THEN
    v_new := replace(v_def, 'UPDATE public.account_requests SET status = ''completed''',
      'DELETE FROM public.challenge_enrollments WHERE user_id = _user_id;' || E'\n  ' || 'UPDATE public.account_requests SET status = ''completed''');
    IF v_new = v_def THEN RAISE EXCEPTION 'anonymize_member_internal: the insertion point was not found'; END IF;
    EXECUTE v_new;
  END IF;

  SELECT pg_get_functiondef(p.oid) INTO v_def FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'export_member_data';
  IF v_def IS NULL THEN RAISE EXCEPTION 'export_member_data was not found'; END IF;
  IF position('challenge_enrollments' IN v_def) = 0 THEN
    v_new := replace(v_def, '''account_requests'', COALESCE(',
      '''challenges'', COALESCE((SELECT jsonb_agg(jsonb_build_object(''challenge'', ch.title, ''counted_in'', ch.unit_many, ''joined'', ce.joined_at, ''total'', ce.total,
        ''finished_at'', ce.completed_at, ''shown_on_studio_board'', ce.on_board,
        ''entries'', COALESCE((SELECT jsonb_agg(jsonb_build_object(''day'', cl.logged_for, ''amount'', cl.amount, ''note'', cl.note) ORDER BY cl.logged_for, cl.created_at)
          FROM public.challenge_logs cl WHERE cl.enrollment_id = ce.id), ''[]''::jsonb)) ORDER BY ce.joined_at)
      FROM public.challenge_enrollments ce JOIN public.challenges ch ON ch.id = ce.challenge_id WHERE ce.user_id = v_target), ''[]''::jsonb),
    ''account_requests'', COALESCE(');
    IF v_new = v_def THEN RAISE EXCEPTION 'export_member_data: the insertion point was not found'; END IF;
    EXECUTE v_new;
  END IF;
END $patch$;
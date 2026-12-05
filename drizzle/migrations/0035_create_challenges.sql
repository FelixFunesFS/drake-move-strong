CREATE TABLE public.challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'custom',
  unit_one text NOT NULL,
  unit_many text NOT NULL,
  decimals smallint NOT NULL DEFAULT 0,
  target numeric(12,2) NOT NULL,
  quick_add numeric(12,2)[] NOT NULL DEFAULT '{}',
  max_per_day numeric(12,2) NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  reward text NOT NULL DEFAULT '',
  show_board boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'draft',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT challenges_status_check CHECK (status IN ('draft', 'published', 'archived')),
  CONSTRAINT challenges_kind_check CHECK (kind IN ('swings', 'ruck', 'distance', 'minutes', 'reps', 'custom')),
  CONSTRAINT challenges_title_check CHECK (char_length(btrim(title)) BETWEEN 3 AND 80),
  CONSTRAINT challenges_copy_check CHECK (char_length(tagline) <= 140 AND char_length(description) <= 2000 AND char_length(reward) <= 200),
  CONSTRAINT challenges_unit_check CHECK (char_length(btrim(unit_one)) BETWEEN 1 AND 24 AND char_length(btrim(unit_many)) BETWEEN 1 AND 24),
  CONSTRAINT challenges_decimals_check CHECK (decimals BETWEEN 0 AND 2),
  CONSTRAINT challenges_target_check CHECK (target > 0 AND target <= 10000000),
  CONSTRAINT challenges_daily_check CHECK (max_per_day > 0 AND max_per_day <= target),
  CONSTRAINT challenges_quick_add_check CHECK (cardinality(quick_add) <= 4 AND 0 < ALL (quick_add) AND max_per_day >= ALL (quick_add)),
  CONSTRAINT challenges_dates_check CHECK (ends_on >= starts_on AND ends_on - starts_on <= 365)
);
COMMENT ON TABLE public.challenges IS 'Studio challenges, a free member perk. Members read them through challenge_overview() and challenge_detail().';

CREATE TABLE public.challenge_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.challenges(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  total numeric(12,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  on_board boolean NOT NULL DEFAULT true,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_logged_at timestamptz,
  completed_at timestamptz,
  CONSTRAINT challenge_enrollments_member_key UNIQUE (challenge_id, user_id)
);
COMMENT ON COLUMN public.challenge_enrollments.total IS 'Sum of the member''s entries; maintained only by log_challenge_progress() and remove_challenge_log().';
CREATE INDEX challenge_enrollments_user_idx ON public.challenge_enrollments (user_id);
CREATE INDEX challenge_enrollments_board_idx ON public.challenge_enrollments (challenge_id, total DESC);

CREATE TABLE public.challenge_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id uuid NOT NULL REFERENCES public.challenge_enrollments(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL,
  user_id uuid NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  logged_for date NOT NULL,
  note text CHECK (note IS NULL OR char_length(note) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX challenge_logs_enrollment_day_idx ON public.challenge_logs (enrollment_id, logged_for);
CREATE INDEX challenge_logs_challenge_day_idx ON public.challenge_logs (challenge_id, logged_for);

REVOKE ALL ON public.challenges, public.challenge_enrollments, public.challenge_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.challenges TO authenticated;
GRANT SELECT ON public.challenge_enrollments, public.challenge_logs TO authenticated;
GRANT ALL ON public.challenges, public.challenge_enrollments, public.challenge_logs TO service_role;

ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage challenges" ON public.challenges
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Members read their own challenge sign-ups" ON public.challenge_enrollments
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Members read their own challenge entries" ON public.challenge_logs
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Keeps a challenge consistent with what members have already logged, whichever screen edits it.
CREATE OR REPLACE FUNCTION public.challenges_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM public.challenge_enrollments WHERE challenge_id = OLD.id) THEN
      RAISE EXCEPTION 'Members have joined this challenge. Archive it instead of deleting it.';
    END IF;
    RETURN OLD;
  END IF;

  NEW.title := btrim(NEW.title);
  NEW.tagline := btrim(NEW.tagline);
  NEW.description := btrim(NEW.description);
  NEW.reward := btrim(NEW.reward);
  NEW.unit_one := lower(btrim(NEW.unit_one));
  NEW.unit_many := lower(btrim(NEW.unit_many));

  IF TG_OP = 'INSERT' THEN
    NEW.created_by := COALESCE(auth.uid(), NEW.created_by);
    RETURN NEW;
  END IF;

  NEW.updated_at := now();
  IF NEW.decimals < OLD.decimals AND EXISTS (SELECT 1 FROM public.challenge_logs WHERE challenge_id = NEW.id) THEN
    RAISE EXCEPTION 'Members have already logged entries, so the decimal places cannot be reduced.';
  END IF;
  IF (NEW.starts_on > OLD.starts_on OR NEW.ends_on < OLD.ends_on)
     AND EXISTS (SELECT 1 FROM public.challenge_logs l WHERE l.challenge_id = NEW.id AND (l.logged_for < NEW.starts_on OR l.logged_for > NEW.ends_on)) THEN
    RAISE EXCEPTION 'Members have already logged entries outside those dates.';
  END IF;
  RETURN NEW;
END $$;

-- A changed goal moves the finish line for everyone already taking part.
CREATE OR REPLACE FUNCTION public.challenges_retarget()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.challenge_enrollments
     SET completed_at = CASE WHEN total >= NEW.target THEN COALESCE(completed_at, now()) ELSE NULL END
   WHERE challenge_id = NEW.id
     AND (total >= NEW.target) IS DISTINCT FROM (completed_at IS NOT NULL);
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION public.challenges_guard(), public.challenges_retarget() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER challenges_guard BEFORE INSERT OR UPDATE OR DELETE ON public.challenges
  FOR EACH ROW EXECUTE FUNCTION public.challenges_guard();
CREATE TRIGGER challenges_retarget AFTER UPDATE OF target ON public.challenges
  FOR EACH ROW WHEN (NEW.target IS DISTINCT FROM OLD.target) EXECUTE FUNCTION public.challenges_retarget();
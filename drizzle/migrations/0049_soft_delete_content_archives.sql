ALTER TABLE public.videos ADD COLUMN archived_at TIMESTAMPTZ;
ALTER TABLE public.video_categories ADD COLUMN archived_at TIMESTAMPTZ;
ALTER TABLE public.exercises ADD COLUMN archived_at TIMESTAMPTZ;
ALTER TABLE public.promotions ADD COLUMN archived_at TIMESTAMPTZ;
ALTER TABLE public.member_workout_plans ADD COLUMN archived_at TIMESTAMPTZ;

COMMENT ON COLUMN public.videos.archived_at IS 'Soft-deleted content; hidden from normal reads and restorable by staff.';
COMMENT ON COLUMN public.video_categories.archived_at IS 'Soft-deleted content; hidden from normal reads and restorable by staff.';
COMMENT ON COLUMN public.exercises.archived_at IS 'Soft-deleted content; hidden from normal reads and restorable by staff.';
COMMENT ON COLUMN public.promotions.archived_at IS 'Soft-deleted content; hidden from normal reads and restorable by staff.';
COMMENT ON COLUMN public.member_workout_plans.archived_at IS 'Soft-deleted assignment; immutable workout versions and logs remain intact.';

DROP POLICY "Anyone can view public videos" ON public.videos;
CREATE POLICY "Anyone can view public videos" ON public.videos
FOR SELECT TO public
USING (archived_at IS NULL AND is_active = true AND access_level = 'public'::video_access_level);

DROP POLICY "Members can view allowed videos" ON public.videos;
CREATE POLICY "Members can view allowed videos" ON public.videos
FOR SELECT TO authenticated
USING (archived_at IS NULL AND is_active = true AND public.can_access_video(auth.uid(), access_level));

DROP POLICY "Anyone can view active categories" ON public.video_categories;
CREATE POLICY "Anyone can view active categories" ON public.video_categories
FOR SELECT TO public
USING (archived_at IS NULL AND is_active = true);

DROP POLICY "Staff read the movement library" ON public.exercises;
CREATE POLICY "Staff read the movement library" ON public.exercises
FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role) OR (public.has_role(auth.uid(), 'coach'::app_role) AND archived_at IS NULL AND is_active = true));

DROP POLICY "Anyone can view active promotions" ON public.promotions;
CREATE POLICY "Anyone can view active promotions" ON public.promotions
FOR SELECT TO public
USING (archived_at IS NULL AND is_active = true AND (end_date IS NULL OR end_date > now()));

DROP POLICY "Users can view own plans" ON public.member_workout_plans;
CREATE POLICY "Users can view own plans" ON public.member_workout_plans
FOR SELECT TO public
USING (archived_at IS NULL AND auth.uid() = user_id);

CREATE INDEX videos_archived_at_idx ON public.videos (archived_at) WHERE archived_at IS NOT NULL;
CREATE INDEX video_categories_archived_at_idx ON public.video_categories (archived_at) WHERE archived_at IS NOT NULL;
CREATE INDEX exercises_archived_at_idx ON public.exercises (archived_at) WHERE archived_at IS NOT NULL;
CREATE INDEX promotions_archived_at_idx ON public.promotions (archived_at) WHERE archived_at IS NOT NULL;
CREATE INDEX member_workout_plans_archived_at_idx ON public.member_workout_plans (archived_at) WHERE archived_at IS NOT NULL;
ALTER TABLE public.memberships DROP CONSTRAINT IF EXISTS memberships_pending_plan_id_fkey;
COMMENT ON COLUMN public.memberships.pending_plan_id IS 'Plan that starts at pending_change_at (scheduled downgrade). Intentionally not a foreign key: a second link to membership_plans makes API embeds of the plan ambiguous.';
NOTIFY pgrst, 'reload schema';
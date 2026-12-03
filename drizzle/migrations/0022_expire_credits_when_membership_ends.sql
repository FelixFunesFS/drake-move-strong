CREATE FUNCTION public.expire_credits_on_membership_end()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_pool integer;
BEGIN
  IF NEW.status IN ('cancelled', 'expired') AND OLD.status IS DISTINCT FROM NEW.status
     AND NEW.environment IS NOT NULL AND NEW.stripe_subscription_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = NEW.user_id AND m.environment = NEW.environment AND m.id <> NEW.id
                        AND m.status IN ('active', 'past_due', 'pending', 'paused')) THEN
    v_pool := public.membership_pool_balance_internal(NEW.user_id, NEW.environment);
    IF v_pool > 0 AND NOT EXISTS (SELECT 1 FROM public.credit_ledger WHERE reference_id = 'membership-end:' || NEW.id::text) THEN
      INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, environment)
      VALUES (NEW.user_id, NEW.id, -v_pool, 'expire', 'Membership ended', 'membership-end:' || NEW.id::text, NEW.environment);
    END IF;
    IF NEW.remaining_credits IS NOT NULL THEN NEW.remaining_credits := 0; END IF;
    NEW.pending_plan_id := NULL; NEW.pending_change_at := NULL;
    UPDATE public.membership_holds SET status = 'cancelled' WHERE membership_id = NEW.id AND status IN ('requested', 'approved');
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.expire_credits_on_membership_end() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER expire_credits_on_membership_end BEFORE UPDATE OF status ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.expire_credits_on_membership_end();
CREATE FUNCTION public.stop_dunning_on_recovery()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.status = 'past_due' AND NEW.status IS DISTINCT FROM 'past_due' THEN
    UPDATE public.sequence_enrollments e
       SET status = 'cancelled', completed_at = now(),
           stop_reason = CASE WHEN NEW.status = 'active' THEN 'Payment received' ELSE 'Membership ended' END
      FROM public.message_sequences s
     WHERE s.id = e.sequence_id AND s.slug = 'dunning' AND e.user_id = NEW.user_id AND e.status IN ('active', 'paused');
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.stop_dunning_on_recovery() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER stop_dunning_on_recovery AFTER UPDATE OF status ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.stop_dunning_on_recovery();
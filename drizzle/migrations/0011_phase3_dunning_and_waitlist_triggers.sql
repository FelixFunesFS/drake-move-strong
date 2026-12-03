CREATE OR REPLACE FUNCTION public.enqueue_membership_dunning_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'past_due' THEN
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES (
      'payment.failed',
      NEW.user_id,
      'membership',
      NEW.id,
      jsonb_build_object('membership_id', NEW.id, 'environment', NEW.environment),
      'payment.failed:' || NEW.id::text || ':' || to_char(now(), 'YYYY-MM-DD')
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_enqueue_membership_dunning_event ON public.memberships;
CREATE TRIGGER trg_enqueue_membership_dunning_event
AFTER UPDATE ON public.memberships
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_membership_dunning_event();

CREATE OR REPLACE FUNCTION public.enqueue_waitlist_promotion_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.entry_type = 'booking_deduction' AND NEW.reason = 'Waitlist auto-promotion' THEN
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES (
      'waitlist.promoted',
      NEW.user_id,
      'credit_ledger',
      NEW.id,
      jsonb_build_object('reference_id', NEW.reference_id),
      'waitlist.promoted:' || COALESCE(NEW.reference_id, NEW.id::text)
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_enqueue_waitlist_promotion_event ON public.credit_ledger;
CREATE TRIGGER trg_enqueue_waitlist_promotion_event
AFTER INSERT ON public.credit_ledger
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_waitlist_promotion_event();
-- Phase 3: Automated Messaging Outbox & Delivery Audit Tables

CREATE TABLE IF NOT EXISTS public.domain_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'processed', 'failed', 'skipped')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_domain_events_pending
  ON public.domain_events (status, next_attempt_at)
  WHERE status IN ('pending', 'failed');

CREATE INDEX IF NOT EXISTS idx_domain_events_user_created
  ON public.domain_events (user_id, created_at DESC);

GRANT SELECT ON public.domain_events TO authenticated;
GRANT ALL ON public.domain_events TO service_role;
REVOKE INSERT, UPDATE, DELETE ON public.domain_events FROM anon, authenticated;

ALTER TABLE public.domain_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view domain events"
  ON public.domain_events
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.message_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_event_id UUID REFERENCES public.domain_events(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms')),
  template_key TEXT NOT NULL,
  recipient TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('resend', 'twilio', 'system')),
  provider_message_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('sent', 'suppressed', 'failed')),
  suppression_reason TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_message_deliveries_user_created
  ON public.message_deliveries (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_message_deliveries_event
  ON public.message_deliveries (domain_event_id);

GRANT SELECT ON public.message_deliveries TO authenticated;
GRANT ALL ON public.message_deliveries TO service_role;
REVOKE INSERT, UPDATE, DELETE ON public.message_deliveries FROM anon, authenticated;

ALTER TABLE public.message_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view message deliveries"
  ON public.message_deliveries
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Trigger: Automatically enqueue domain events when a booking is confirmed or cancelled
CREATE OR REPLACE FUNCTION public.enqueue_booking_domain_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'confirmed' THEN
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES (
      'booking.confirmed',
      NEW.user_id,
      'booking',
      NEW.id,
      jsonb_build_object('schedule_id', NEW.schedule_id, 'booking_id', NEW.id),
      'booking.confirmed:' || NEW.id::text
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'cancelled' THEN
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES (
      'booking.cancelled',
      NEW.user_id,
      'booking',
      NEW.id,
      jsonb_build_object('schedule_id', NEW.schedule_id, 'booking_id', NEW.id),
      'booking.cancelled:' || NEW.id::text
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enqueue_booking_domain_event ON public.bookings;
CREATE TRIGGER trg_enqueue_booking_domain_event
  AFTER INSERT OR UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_booking_domain_event();
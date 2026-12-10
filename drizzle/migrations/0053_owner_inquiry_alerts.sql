ALTER TABLE public.contact_submissions DROP CONSTRAINT contact_submissions_status_check;
ALTER TABLE public.contact_submissions ADD CONSTRAINT contact_submissions_status_check CHECK (status IN ('new','handled','spam','test'));
ALTER TABLE public.ops_settings ADD COLUMN lead_alert_email text NOT NULL DEFAULT 'david@drake.fitness', ADD COLUMN lead_alert_cc text NOT NULL DEFAULT 'ddrake311@gmail.com';
ALTER TABLE public.ops_settings ADD CONSTRAINT lead_alert_email_check CHECK (lead_alert_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'), ADD CONSTRAINT lead_alert_cc_check CHECK (lead_alert_cc = '' OR lead_alert_cc ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');
CREATE OR REPLACE FUNCTION public.queue_owner_inquiry_internal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'new' THEN
    INSERT INTO public.domain_events(event_type,entity_type,entity_id,payload,idempotency_key)
    VALUES ('owner.inquiry',TG_TABLE_NAME,NEW.id,jsonb_build_object('source',CASE WHEN TG_TABLE_NAME='leads' THEN 'chat' ELSE 'website' END), 'owner.inquiry:' || TG_TABLE_NAME || ':' || NEW.id)
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.queue_owner_inquiry_internal() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.queue_owner_inquiry_internal() TO service_role;
CREATE TRIGGER queue_contact_owner_alert AFTER INSERT ON public.contact_submissions FOR EACH ROW EXECUTE FUNCTION public.queue_owner_inquiry_internal();
CREATE TRIGGER queue_chat_owner_alert AFTER INSERT ON public.leads FOR EACH ROW EXECUTE FUNCTION public.queue_owner_inquiry_internal();
CREATE INDEX contact_submission_status_created ON public.contact_submissions(status,created_at DESC);
CREATE INDEX lead_status_created ON public.leads(status,created_at DESC);
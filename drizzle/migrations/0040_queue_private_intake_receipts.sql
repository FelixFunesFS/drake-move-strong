ALTER TABLE public.client_intakes ADD COLUMN pdf_ready boolean NOT NULL DEFAULT false;
INSERT INTO public.message_templates(key,name,category,subject,heading,body,cta_label,cta_path,is_active) VALUES
('intake.studio','Training intake: studio notification','essential','New client intake — {{client_name}}','New client intake','Name: {{client_name}}\nEmail: {{recipient_email}}\nPhone: {{client_phone}}\nSubmitted: {{submitted_at}} ET\n\nThe signed intake, agreement and waiver are attached as a PDF.','Open member intakes','/admin/members',true),
('intake.received','Training intake: client receipt','essential','Your Drake Fitness intake form','Thanks, {{first_name}}','Your Drake Fitness intake form has been received. A copy of everything you signed is attached for your records.\n\nDavid reviews every form before your first session — he will be in touch shortly.',NULL,NULL,true)
ON CONFLICT (key) DO NOTHING;
CREATE FUNCTION public.queue_intake_receipts() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.pdf_ready AND NOT OLD.pdf_ready THEN
 INSERT INTO public.domain_events(event_type,user_id,entity_type,entity_id,payload,idempotency_key)
 VALUES ('intake.studio',NULL,'client_intake',NEW.id,jsonb_build_object('intake_id',NEW.id),'intake:' || NEW.id::text || ':studio'),
 ('intake.received',NEW.user_id,'client_intake',NEW.id,jsonb_build_object('intake_id',NEW.id),'intake:' || NEW.id::text || ':client') ON CONFLICT (idempotency_key) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.queue_intake_receipts() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER queue_training_intake_receipts AFTER UPDATE OF pdf_ready ON public.client_intakes FOR EACH ROW EXECUTE FUNCTION public.queue_intake_receipts();
CREATE FUNCTION public.stop_deleted_intake_receipts() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.domain_events SET status = 'skipped', processed_at = now(), locked_at = NULL, payload = '{}'::jsonb, last_error = 'intake_removed' WHERE entity_type = 'client_intake' AND entity_id = OLD.id;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.stop_deleted_intake_receipts() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER stop_training_intake_receipts AFTER DELETE ON public.client_intakes FOR EACH ROW EXECUTE FUNCTION public.stop_deleted_intake_receipts();
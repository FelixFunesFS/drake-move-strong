CREATE FUNCTION public.record_sms_consent() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
IF NEW.sms_opt_in AND (NEW.sms_phone IS NULL OR NEW.sms_phone !~ '^\+1[2-9][0-9]{9}$' OR NEW.consent_version IS DISTINCT FROM 'drake-sms-v1') THEN RAISE EXCEPTION 'A valid US phone number and SMS consent are required'; END IF;
IF TG_OP='INSERT' THEN
IF NEW.sms_opt_in THEN NEW.sms_opted_in_at:=now(); NEW.sms_opted_out_at:=NULL; END IF;
ELSE
IF NEW.sms_opt_in AND (NOT OLD.sms_opt_in OR NEW.sms_phone IS DISTINCT FROM OLD.sms_phone) THEN NEW.sms_opted_in_at:=now(); NEW.sms_opted_out_at:=NULL;
ELSIF NOT NEW.sms_opt_in AND OLD.sms_opt_in THEN NEW.sms_opted_out_at:=now(); NEW.sms_opted_in_at:=OLD.sms_opted_in_at;
ELSE NEW.sms_opted_in_at:=OLD.sms_opted_in_at; NEW.sms_opted_out_at:=OLD.sms_opted_out_at; END IF;
END IF;
RETURN NEW; END $$;
CREATE TRIGGER record_sms_consent BEFORE INSERT OR UPDATE ON public.communication_preferences FOR EACH ROW EXECUTE FUNCTION public.record_sms_consent();
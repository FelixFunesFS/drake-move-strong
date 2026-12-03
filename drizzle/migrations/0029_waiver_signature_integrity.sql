CREATE FUNCTION public.enforce_contract_signature()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.contract_templates%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.contract_templates WHERE id = NEW.template_id;
  IF t.id IS NULL OR NOT COALESCE(t.is_active, false) THEN
    RAISE EXCEPTION 'This document is no longer available to sign.';
  END IF;
  -- A signature must be for the wording the member actually read.
  IF NEW.template_version IS DISTINCT FROM t.version THEN
    RAISE EXCEPTION 'This document was updated. Reload the page and read the new version before signing.';
  END IF;
  IF NEW.signature_data IS NOT NULL AND length(NEW.signature_data) > 600000 THEN
    RAISE EXCEPTION 'That signature image is too large. Clear it and sign again.';
  END IF;
  IF COALESCE(t.requires_signature, true) THEN
    IF NEW.signature_data IS NULL OR length(NEW.signature_data) < 500 OR NEW.signature_data !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' THEN
      RAISE EXCEPTION 'Draw your signature before submitting.';
    END IF;
  ELSIF NEW.signature_data IS NOT NULL AND NEW.signature_data !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' THEN
    NEW.signature_data := NULL;
  END IF;
  -- The record's time is the server's, never the device's.
  NEW.signed_at := now();
  NEW.created_at := now();
  NEW.user_agent := left(NEW.user_agent, 400);
  NEW.ip_address := left(NEW.ip_address, 64);
  IF NEW.metadata IS NULL OR jsonb_typeof(NEW.metadata) <> 'object' OR length(NEW.metadata::text) > 2000 THEN
    NEW.metadata := '{}'::jsonb;
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.enforce_contract_signature() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER enforce_contract_signature
  BEFORE INSERT ON public.member_contracts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_contract_signature();

-- Signature images and device details are for the member and the owner only.
DROP POLICY IF EXISTS "Staff can view all contracts" ON public.member_contracts;
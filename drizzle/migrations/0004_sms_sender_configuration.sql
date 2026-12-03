ALTER TABLE public.app_settings ADD COLUMN sms_sender_number text NOT NULL DEFAULT '+18542200587';
ALTER TABLE public.app_settings ADD COLUMN sms_sending_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.app_settings ADD COLUMN sms_registration_verified boolean NOT NULL DEFAULT false;
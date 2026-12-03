ALTER TABLE public.memberships ADD COLUMN environment text CHECK (environment IN ('sandbox','live'));
ALTER TABLE public.memberships ADD COLUMN billing_period_end timestamptz;
CREATE UNIQUE INDEX memberships_stripe_subscription_unique ON public.memberships(stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;
ALTER TABLE public.membership_plans ADD COLUMN billing_price_key text UNIQUE;
INSERT INTO public.membership_plans(name,price,billing_interval,class_credits,unlimited_classes,billing_price_key,sort_order) VALUES ('2-Class Intro Experience',0,'one_time',2,false,'drake_intro_free',90),('Foundation / Gold',225,'four_week',8,false,'drake_foundation_four_week',91),('Longevity / VIP Unlimited',250,'four_week',NULL,true,'drake_longevity_four_week',92);
ALTER TABLE public.credit_ledger ADD COLUMN environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','live'));
ALTER TABLE public.invoices ADD COLUMN environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','live'));
ALTER TABLE public.payments ADD COLUMN environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','live'));
ALTER TABLE public.stripe_events ADD COLUMN event_created bigint;
ALTER TABLE public.stripe_events ADD COLUMN processing_result text;
ALTER TABLE public.communication_preferences ADD COLUMN consent_version text;
ALTER TABLE public.communication_preferences ADD COLUMN sms_phone text;

CREATE OR REPLACE FUNCTION public.get_member_credit_balance(_user_id uuid) RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF auth.uid() IS DISTINCT FROM _user_id AND NOT COALESCE(public.has_role(auth.uid(),'admin'),false) AND auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Forbidden'; END IF;
RETURN (SELECT COALESCE(sum(delta),0)::integer FROM public.credit_ledger WHERE user_id=_user_id AND environment='live'); END $$;

CREATE FUNCTION public.billing_wallet_balance(_user_id uuid,_environment text) RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF _environment NOT IN ('sandbox','live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
IF auth.uid() IS DISTINCT FROM _user_id AND NOT COALESCE(public.has_role(auth.uid(),'admin'),false) AND auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Forbidden'; END IF;
RETURN (SELECT COALESCE(sum(delta),0)::integer FROM public.credit_ledger WHERE user_id=_user_id AND environment=_environment); END $$;
REVOKE ALL ON FUNCTION public.billing_wallet_balance(uuid,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.billing_wallet_balance(uuid,text) TO authenticated,service_role;

CREATE FUNCTION public.adjust_billing_credits(_user_id uuid,_environment text,_delta integer,_reason text,_request_id uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE _mid uuid; _balance integer; BEGIN
IF NOT COALESCE(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Admin required'; END IF;
IF _environment NOT IN ('sandbox','live') OR _delta=0 OR abs(_delta)>100 OR length(trim(_reason))<5 OR length(_reason)>500 THEN RAISE EXCEPTION 'Invalid adjustment'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text||_environment,0));
SELECT id INTO _mid FROM public.memberships WHERE user_id=_user_id AND environment=_environment ORDER BY created_at DESC LIMIT 1;
IF _mid IS NULL THEN RAISE EXCEPTION 'No billing membership'; END IF;
IF EXISTS(SELECT 1 FROM public.credit_ledger WHERE reference_id=_request_id::text AND entry_type='manual_adjust') THEN RETURN public.billing_wallet_balance(_user_id,_environment); END IF;
_balance:=public.billing_wallet_balance(_user_id,_environment)+_delta;
IF _balance<0 THEN RAISE EXCEPTION 'Adjustment would make balance negative'; END IF;
INSERT INTO public.credit_ledger(user_id,membership_id,delta,entry_type,reason,reference_id,created_by,environment) VALUES(_user_id,_mid,_delta,'manual_adjust',_reason,_request_id::text,auth.uid(),_environment);
UPDATE public.memberships SET remaining_credits=_balance WHERE id=_mid;
INSERT INTO public.audit_log(actor_id,action,target_type,target_id,reason,metadata) VALUES(auth.uid(),'credits.adjust','member',_user_id::text,_reason,jsonb_build_object('delta',_delta,'environment',_environment,'request_id',_request_id)); RETURN _balance; END $$;
REVOKE ALL ON FUNCTION public.adjust_billing_credits(uuid,text,integer,text,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.adjust_billing_credits(uuid,text,integer,text,uuid) TO authenticated;

CREATE FUNCTION public.audit_billing_settings() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NEW.late_cancel_enabled THEN RAISE EXCEPTION 'Late cancellation policy is postponed'; END IF;
NEW.updated_by:=auth.uid();
INSERT INTO public.audit_log(actor_id,action,target_type,target_id,metadata) VALUES(auth.uid(),'settings.update','app_settings','1',jsonb_build_object('before',to_jsonb(OLD),'after',to_jsonb(NEW))); RETURN NEW; END $$;
CREATE TRIGGER audit_billing_settings BEFORE UPDATE ON public.app_settings FOR EACH ROW EXECUTE FUNCTION public.audit_billing_settings();

CREATE FUNCTION public.process_billing_event(_event_id text,_event_type text,_environment text,_event_created bigint,_user_id uuid,_subscription jsonb DEFAULT NULL,_invoice jsonb DEFAULT NULL,_intro_reference text DEFAULT NULL) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _plan public.membership_plans%ROWTYPE; _mid uuid; _iid uuid; _balance integer; _keep integer; _grant integer; _settings public.app_settings%ROWTYPE; _new_period timestamptz; _prior_period timestamptz; BEGIN
IF _environment NOT IN ('sandbox','live') OR _event_id IS NULL THEN RAISE EXCEPTION 'Invalid event'; END IF;
INSERT INTO public.stripe_events(id,event_type,environment,event_created) VALUES(_event_id,_event_type,_environment,_event_created) ON CONFLICT(id) DO NOTHING;
IF NOT FOUND THEN RETURN 'duplicate'; END IF;
IF _user_id IS NULL THEN UPDATE public.stripe_events SET processing_result='unlinked' WHERE id=_event_id; RETURN 'unlinked'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text||_environment,0));
IF _subscription IS NOT NULL THEN
SELECT * INTO _plan FROM public.membership_plans WHERE billing_price_key=_subscription->>'price_key';
IF _plan.id IS NULL THEN RAISE EXCEPTION 'Unknown billing plan'; END IF;
SELECT id INTO _mid FROM public.memberships WHERE stripe_subscription_id=_subscription->>'id';
IF _mid IS NULL THEN
INSERT INTO public.memberships(user_id,plan_id,status,remaining_credits,stripe_subscription_id,stripe_customer_id,environment,billing_period_end,current_period_start,current_period_end,cancel_at_period_end) VALUES(_user_id,_plan.id,(_subscription->>'status')::public.membership_status,CASE WHEN _plan.unlimited_classes THEN NULL ELSE 0 END,_subscription->>'id',_subscription->>'customer',_environment,(_subscription->>'period_end')::timestamptz,(_subscription->>'period_start')::timestamptz::date,(_subscription->>'period_end')::timestamptz::date,COALESCE((_subscription->>'cancel_at_period_end')::boolean,false)) RETURNING id INTO _mid;
ELSE
UPDATE public.memberships SET plan_id=_plan.id,status=(_subscription->>'status')::public.membership_status,billing_period_end=(_subscription->>'period_end')::timestamptz,current_period_start=(_subscription->>'period_start')::timestamptz::date,current_period_end=(_subscription->>'period_end')::timestamptz::date,cancel_at_period_end=COALESCE((_subscription->>'cancel_at_period_end')::boolean,false) WHERE id=_mid AND user_id=_user_id AND environment=_environment;
END IF;
END IF;
IF _intro_reference IS NOT NULL THEN
IF NOT EXISTS(SELECT 1 FROM public.credit_ledger WHERE user_id=_user_id AND environment=_environment AND entry_type='grant' AND reason='Intro experience') THEN
SELECT * INTO _plan FROM public.membership_plans WHERE billing_price_key='drake_intro_free';
INSERT INTO public.memberships(user_id,plan_id,status,remaining_credits,environment,billing_period_end,current_period_start,current_period_end) VALUES(_user_id,_plan.id,'active',2,_environment,now()+interval '30 days',current_date,current_date+30) RETURNING id INTO _mid;
INSERT INTO public.credit_ledger(user_id,membership_id,delta,entry_type,reason,reference_id,environment) VALUES(_user_id,_mid,2,'grant','Intro experience',_intro_reference,_environment);
END IF;
END IF;
IF _invoice IS NOT NULL THEN
SELECT max(period_start) INTO _prior_period FROM public.invoices WHERE membership_id=_mid AND environment=_environment AND status='paid';
INSERT INTO public.invoices(user_id,membership_id,stripe_invoice_id,amount_due,amount_paid,currency,status,hosted_invoice_url,invoice_pdf,period_start,period_end,paid_at,environment) VALUES(_user_id,_mid,_invoice->>'id',COALESCE((_invoice->>'amount_due')::integer,0),COALESCE((_invoice->>'amount_paid')::integer,0),COALESCE(_invoice->>'currency','usd'),_invoice->>'status',_invoice->>'hosted_invoice_url',_invoice->>'invoice_pdf',(_invoice->>'period_start')::timestamptz,(_invoice->>'period_end')::timestamptz,(_invoice->>'paid_at')::timestamptz,_environment)
ON CONFLICT(stripe_invoice_id) DO UPDATE SET status=CASE WHEN public.invoices.status='paid' THEN 'paid' ELSE EXCLUDED.status END,amount_paid=GREATEST(public.invoices.amount_paid,EXCLUDED.amount_paid),hosted_invoice_url=EXCLUDED.hosted_invoice_url,invoice_pdf=EXCLUDED.invoice_pdf,paid_at=COALESCE(public.invoices.paid_at,EXCLUDED.paid_at) RETURNING id INTO _iid;
IF _invoice->>'payment_intent' IS NOT NULL THEN
INSERT INTO public.payments(user_id,invoice_id,stripe_payment_intent_id,amount,currency,status,environment) VALUES(_user_id,_iid,_invoice->>'payment_intent',COALESCE((_invoice->>'amount_paid')::integer,0),COALESCE(_invoice->>'currency','usd'),_invoice->>'status',_environment) ON CONFLICT(stripe_payment_intent_id) DO UPDATE SET amount=GREATEST(public.payments.amount,EXCLUDED.amount),status=CASE WHEN public.payments.status='paid' THEN 'paid' ELSE EXCLUDED.status END;
END IF;
_new_period:=(_invoice->>'period_start')::timestamptz;
IF _invoice->>'status'='paid' AND _mid IS NOT NULL AND _plan.class_credits IS NOT NULL AND _invoice->>'billing_reason' IN ('subscription_create','subscription_cycle') AND (_prior_period IS NULL OR _new_period>=_prior_period) AND NOT EXISTS(SELECT 1 FROM public.credit_ledger WHERE reference_id=_invoice->>'id' AND entry_type='grant') THEN
SELECT * INTO _settings FROM public.app_settings WHERE id=1;
SELECT COALESCE(sum(delta),0)::integer INTO _balance FROM public.credit_ledger WHERE user_id=_user_id AND environment=_environment;
_keep:=CASE WHEN _settings.credit_rollover_enabled THEN LEAST(GREATEST(_balance,0),_settings.credit_rollover_max) ELSE 0 END;
IF _balance>_keep THEN INSERT INTO public.credit_ledger(user_id,membership_id,delta,entry_type,reason,reference_id,environment) VALUES(_user_id,_mid,_keep-_balance,'expire','Cycle renewal',_invoice->>'id',_environment); END IF;
_grant:=_plan.class_credits;
INSERT INTO public.credit_ledger(user_id,membership_id,delta,entry_type,reason,reference_id,environment) VALUES(_user_id,_mid,_grant,'grant','Paid cycle renewal',_invoice->>'id',_environment);
UPDATE public.memberships SET remaining_credits=_keep+_grant WHERE id=_mid;
END IF;
END IF;
UPDATE public.stripe_events SET processing_result='processed',payload=jsonb_build_object('user_id',_user_id,'subscription_id',_subscription->>'id','invoice_id',_invoice->>'id') WHERE id=_event_id; RETURN 'processed'; END $$;
REVOKE ALL ON FUNCTION public.process_billing_event(text,text,text,bigint,uuid,jsonb,jsonb,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.process_billing_event(text,text,text,bigint,uuid,jsonb,jsonb,text) TO service_role;
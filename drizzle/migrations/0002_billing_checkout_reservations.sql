CREATE TABLE public.billing_checkouts(user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, environment text NOT NULL CHECK(environment IN ('sandbox','live')), price_key text NOT NULL, request_id uuid NOT NULL DEFAULT gen_random_uuid(), session_id text, expires_at timestamptz NOT NULL DEFAULT now()+interval '1 minute', PRIMARY KEY(user_id,environment));
GRANT SELECT ON public.billing_checkouts TO authenticated;
GRANT ALL ON public.billing_checkouts TO service_role;
ALTER TABLE public.billing_checkouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their checkout" ON public.billing_checkouts FOR SELECT TO authenticated USING(auth.uid()=user_id);
CREATE FUNCTION public.reserve_billing_checkout(_user_id uuid,_environment text,_price_key text) RETURNS public.billing_checkouts LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE _row public.billing_checkouts%ROWTYPE; BEGIN
IF _environment NOT IN ('sandbox','live') OR _price_key NOT IN ('drake_intro_free','drake_foundation_four_week','drake_longevity_four_week','drake_longevity_first_cycle') THEN RAISE EXCEPTION 'Invalid checkout'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text||_environment,0));
IF EXISTS(SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id=m.plan_id WHERE m.user_id=_user_id AND m.environment=_environment AND p.billing_interval='four_week' AND m.status IN ('active','pending','past_due','paused')) THEN RAISE EXCEPTION 'You already have a membership. Manage it through Billing.'; END IF;
IF _price_key='drake_intro_free' AND EXISTS(SELECT 1 FROM public.credit_ledger WHERE user_id=_user_id AND environment=_environment AND reason='Intro experience') THEN RAISE EXCEPTION 'Your free intro has already been claimed'; END IF;
IF _price_key='drake_longevity_first_cycle' AND EXISTS(SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id=m.plan_id WHERE m.user_id=_user_id AND m.environment=_environment AND p.billing_interval='four_week') THEN RAISE EXCEPTION 'The first-cycle offer is for new memberships only'; END IF;
SELECT * INTO _row FROM public.billing_checkouts WHERE user_id=_user_id AND environment=_environment;
IF _row.expires_at>now() THEN
IF _row.price_key<>_price_key THEN RAISE EXCEPTION 'A different checkout is already open. Close that checkout first.'; END IF;
IF _row.session_id IS NULL THEN RAISE EXCEPTION 'Checkout is being prepared. Please try again shortly.'; END IF;
RETURN _row;
END IF;
INSERT INTO public.billing_checkouts(user_id,environment,price_key) VALUES(_user_id,_environment,_price_key) ON CONFLICT(user_id,environment) DO UPDATE SET price_key=EXCLUDED.price_key,request_id=gen_random_uuid(),session_id=NULL,expires_at=now()+interval '1 minute' RETURNING * INTO _row;
RETURN _row; END $$;
REVOKE ALL ON FUNCTION public.reserve_billing_checkout(uuid,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_billing_checkout(uuid,text,text) TO service_role;
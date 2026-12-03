DROP FUNCTION public.process_billing_event(text, text, text, bigint, uuid, jsonb, jsonb, text);

CREATE FUNCTION public.process_billing_event(
  _event_id text, _event_type text, _environment text, _event_created bigint, _user_id uuid,
  _subscription jsonb DEFAULT NULL, _invoice jsonb DEFAULT NULL, _intro_reference text DEFAULT NULL,
  _purchase jsonb DEFAULT NULL, _refund jsonb DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_plan public.membership_plans%ROWTYPE; v_m public.memberships%ROWTYPE; v_mid uuid; v_iid uuid;
  v_pool integer; v_keep integer; v_settings public.app_settings%ROWTYPE; v_new_period timestamptz; v_prior_period timestamptz;
  v_cycle_paid boolean; v_product public.credit_products%ROWTYPE; v_pack uuid;
BEGIN
  IF _environment NOT IN ('sandbox', 'live') OR _event_id IS NULL THEN RAISE EXCEPTION 'Invalid event'; END IF;
  INSERT INTO public.stripe_events (id, event_type, environment, event_created) VALUES (_event_id, _event_type, _environment, _event_created) ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN RETURN 'duplicate'; END IF;
  IF _user_id IS NULL THEN UPDATE public.stripe_events SET processing_result = 'unlinked' WHERE id = _event_id; RETURN 'unlinked'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text || _environment, 0));
  v_cycle_paid := _invoice IS NOT NULL AND _invoice->>'status' = 'paid' AND _invoice->>'billing_reason' IN ('subscription_create', 'subscription_cycle');

  IF _subscription IS NOT NULL THEN
    SELECT * INTO v_plan FROM public.membership_plans WHERE billing_price_key = (_subscription->>'price_key');
    IF v_plan.id IS NULL THEN RAISE EXCEPTION 'Unknown billing plan'; END IF;
    SELECT * INTO v_m FROM public.memberships WHERE stripe_subscription_id = (_subscription->>'id');
    IF v_m.id IS NULL THEN
      INSERT INTO public.memberships (user_id, plan_id, status, remaining_credits, stripe_subscription_id, stripe_customer_id, environment, billing_period_end, current_period_start, current_period_end, cancel_at_period_end)
      VALUES (_user_id, v_plan.id, (_subscription->>'status')::public.membership_status, CASE WHEN v_plan.unlimited_classes THEN NULL ELSE 0 END,
              _subscription->>'id', _subscription->>'customer', _environment, (_subscription->>'period_end')::timestamptz,
              (_subscription->>'period_start')::timestamptz::date, (_subscription->>'period_end')::timestamptz::date, COALESCE((_subscription->>'cancel_at_period_end')::boolean, false))
      RETURNING id INTO v_mid;
    ELSE
      v_mid := v_m.id;
      IF v_m.user_id <> _user_id OR v_m.environment IS DISTINCT FROM _environment THEN RAISE EXCEPTION 'Subscription belongs to another account'; END IF;
      -- A downgrade scheduled for the next renewal: the provider already carries the new price, but the member keeps
      -- the plan they paid for until the renewal invoice for the new cycle is paid.
      IF v_m.pending_plan_id = v_plan.id AND v_m.plan_id <> v_plan.id
         AND NOT (v_cycle_paid AND (_invoice->>'period_start')::timestamptz >= COALESCE(v_m.pending_change_at, now()) - interval '1 hour') THEN
        SELECT * INTO v_plan FROM public.membership_plans WHERE id = v_m.plan_id;
      END IF;
      UPDATE public.memberships
         SET plan_id = v_plan.id,
             pending_plan_id = CASE WHEN pending_plan_id = v_plan.id THEN NULL ELSE pending_plan_id END,
             pending_change_at = CASE WHEN pending_plan_id = v_plan.id THEN NULL ELSE pending_change_at END,
             status = (_subscription->>'status')::public.membership_status,
             billing_period_end = (_subscription->>'period_end')::timestamptz,
             current_period_start = (_subscription->>'period_start')::timestamptz::date,
             current_period_end = (_subscription->>'period_end')::timestamptz::date,
             cancel_at_period_end = COALESCE((_subscription->>'cancel_at_period_end')::boolean, false)
       WHERE id = v_mid;
    END IF;
  END IF;

  IF _intro_reference IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.credit_ledger WHERE user_id = _user_id AND environment = _environment AND entry_type = 'grant' AND reason = 'Intro experience') THEN
      SELECT * INTO v_plan FROM public.membership_plans WHERE billing_price_key = 'drake_intro_free';
      INSERT INTO public.memberships (user_id, plan_id, status, remaining_credits, environment, billing_period_end, current_period_start, current_period_end)
      VALUES (_user_id, v_plan.id, 'active', 2, _environment, now() + interval '30 days', current_date, current_date + 30) RETURNING id INTO v_mid;
      INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, environment)
      VALUES (_user_id, v_mid, 2, 'grant', 'Intro experience', _intro_reference, _environment);
    END IF;
  END IF;

  IF _invoice IS NOT NULL THEN
    SELECT max(period_start) INTO v_prior_period FROM public.invoices WHERE membership_id = v_mid AND environment = _environment AND status = 'paid';
    INSERT INTO public.invoices (user_id, membership_id, stripe_invoice_id, amount_due, amount_paid, currency, status, hosted_invoice_url, invoice_pdf, period_start, period_end, paid_at, environment, description)
    VALUES (_user_id, v_mid, _invoice->>'id', COALESCE((_invoice->>'amount_due')::integer, 0), COALESCE((_invoice->>'amount_paid')::integer, 0), COALESCE(_invoice->>'currency', 'usd'),
            _invoice->>'status', _invoice->>'hosted_invoice_url', _invoice->>'invoice_pdf', (_invoice->>'period_start')::timestamptz, (_invoice->>'period_end')::timestamptz,
            (_invoice->>'paid_at')::timestamptz, _environment, NULLIF(left(_invoice->>'description', 200), ''))
    ON CONFLICT (stripe_invoice_id) DO UPDATE
      SET status = CASE WHEN public.invoices.status = 'paid' THEN 'paid' ELSE EXCLUDED.status END,
          amount_paid = GREATEST(public.invoices.amount_paid, EXCLUDED.amount_paid),
          hosted_invoice_url = EXCLUDED.hosted_invoice_url, invoice_pdf = EXCLUDED.invoice_pdf,
          paid_at = COALESCE(public.invoices.paid_at, EXCLUDED.paid_at),
          description = COALESCE(public.invoices.description, EXCLUDED.description)
    RETURNING id INTO v_iid;
    IF _invoice->>'payment_intent' IS NOT NULL THEN
      INSERT INTO public.payments (user_id, invoice_id, stripe_payment_intent_id, amount, currency, status, environment)
      VALUES (_user_id, v_iid, _invoice->>'payment_intent', COALESCE((_invoice->>'amount_paid')::integer, 0), COALESCE(_invoice->>'currency', 'usd'), _invoice->>'status', _environment)
      ON CONFLICT (stripe_payment_intent_id) DO UPDATE
        SET amount = GREATEST(public.payments.amount, EXCLUDED.amount), invoice_id = COALESCE(public.payments.invoice_id, EXCLUDED.invoice_id),
            status = CASE WHEN public.payments.status = 'paid' THEN 'paid' ELSE EXCLUDED.status END;
    END IF;
    v_new_period := (_invoice->>'period_start')::timestamptz;
    IF v_cycle_paid AND v_mid IS NOT NULL AND v_plan.class_credits IS NOT NULL AND NOT COALESCE(v_plan.unlimited_classes, false)
       AND (v_prior_period IS NULL OR v_new_period >= v_prior_period)
       AND NOT EXISTS (SELECT 1 FROM public.credit_ledger WHERE reference_id = _invoice->>'id' AND entry_type = 'grant') THEN
      SELECT * INTO v_settings FROM public.app_settings WHERE id = 1;
      -- Only the membership pool renews; credits from purchased packs keep their own expiry.
      v_pool := public.membership_pool_balance_internal(_user_id, _environment);
      v_keep := CASE WHEN v_settings.credit_rollover_enabled THEN LEAST(GREATEST(v_pool, 0), v_settings.credit_rollover_max) ELSE 0 END;
      IF v_pool > v_keep THEN
        INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, environment)
        VALUES (_user_id, v_mid, v_keep - v_pool, 'expire', 'Cycle renewal', _invoice->>'id', _environment);
      END IF;
      INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, environment)
      VALUES (_user_id, v_mid, v_plan.class_credits, 'grant', 'Paid cycle renewal', _invoice->>'id', _environment);
      UPDATE public.memberships SET remaining_credits = public.membership_pool_balance_internal(_user_id, _environment) WHERE id = v_mid;
    END IF;
  END IF;

  IF _purchase IS NOT NULL THEN
    SELECT * INTO v_product FROM public.credit_products WHERE product_key = (_purchase->>'product_key');
    IF v_product.product_key IS NULL OR COALESCE(_purchase->>'reference', '') = '' THEN RAISE EXCEPTION 'Unknown class pack'; END IF;
    INSERT INTO public.credit_packs (user_id, environment, product_key, credits_total, expires_at, source_reference, stripe_payment_intent_id)
    VALUES (_user_id, _environment, v_product.product_key, v_product.credits, now() + make_interval(days => v_product.valid_days), _purchase->>'reference', _purchase->>'payment_intent')
    ON CONFLICT (source_reference) DO NOTHING RETURNING id INTO v_pack;
    IF v_pack IS NOT NULL THEN
      INSERT INTO public.credit_ledger (user_id, delta, entry_type, reason, reference_id, environment, pack_id)
      VALUES (_user_id, v_product.credits, 'grant', v_product.name, 'pack:' || v_pack::text, _environment, v_pack);
    END IF;
  END IF;

  IF _refund IS NOT NULL AND _refund->>'payment_intent' IS NOT NULL THEN
    UPDATE public.invoices i
       SET refunded_amount = GREATEST(i.refunded_amount, LEAST(COALESCE((_refund->>'amount_refunded')::integer, 0), i.amount_paid))
      FROM public.payments p
     WHERE p.invoice_id = i.id AND p.stripe_payment_intent_id = (_refund->>'payment_intent') AND i.environment = _environment AND i.user_id = _user_id;
  END IF;

  -- A finished checkout releases the member's reservation so the next purchase is not blocked.
  IF _event_type IN ('checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.expired', 'checkout.session.async_payment_failed') THEN
    DELETE FROM public.billing_checkouts WHERE user_id = _user_id AND environment = _environment
       AND (_purchase IS NULL OR price_key = (_purchase->>'product_key') OR session_id = (_purchase->>'reference'));
  END IF;

  UPDATE public.stripe_events
     SET processing_result = 'processed',
         payload = jsonb_build_object('user_id', _user_id, 'subscription_id', _subscription->>'id', 'invoice_id', _invoice->>'id', 'purchase', _purchase->>'product_key', 'refund', _refund->>'payment_intent')
   WHERE id = _event_id;
  RETURN 'processed';
END $$;
REVOKE ALL ON FUNCTION public.process_billing_event(text, text, text, bigint, uuid, jsonb, jsonb, text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_billing_event(text, text, text, bigint, uuid, jsonb, jsonb, text, jsonb, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_billing_checkout(_user_id uuid, _environment text, _price_key text)
RETURNS public.billing_checkouts LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _row public.billing_checkouts%ROWTYPE; v_is_pack boolean; v_policy uuid;
BEGIN
  v_is_pack := EXISTS (SELECT 1 FROM public.credit_products WHERE product_key = _price_key AND is_active AND price_cents > 0);
  IF _environment NOT IN ('sandbox', 'live') OR NOT (v_is_pack OR _price_key IN ('drake_intro_free', 'drake_foundation_four_week', 'drake_longevity_four_week', 'drake_longevity_first_cycle')) THEN
    RAISE EXCEPTION 'Invalid checkout';
  END IF;
  IF _environment = 'live' AND NOT public.pilot_access_internal(_user_id) THEN
    RAISE EXCEPTION 'Online purchases are open to pilot members only right now. Please purchase at the studio.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text || _environment, 0));
  SELECT id INTO v_policy FROM public.studio_policies ORDER BY version DESC LIMIT 1;
  IF v_policy IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.policy_acceptances WHERE user_id = _user_id AND policy_id = v_policy) THEN
    RAISE EXCEPTION 'Please review and accept the studio policies before purchasing.';
  END IF;
  IF v_is_pack THEN
    IF EXISTS (SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
                WHERE m.user_id = _user_id AND m.environment = _environment AND p.billing_interval = 'four_week' AND COALESCE(p.unlimited_classes, false) AND m.status IN ('active', 'past_due')) THEN
      RAISE EXCEPTION 'Your membership already includes unlimited classes.';
    END IF;
  ELSE
    IF EXISTS (SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
                WHERE m.user_id = _user_id AND m.environment = _environment AND p.billing_interval = 'four_week' AND m.status IN ('active', 'pending', 'past_due', 'paused')) THEN
      RAISE EXCEPTION 'You already have a membership. Manage it through Billing.';
    END IF;
    IF _price_key = 'drake_intro_free' AND EXISTS (SELECT 1 FROM public.credit_ledger WHERE user_id = _user_id AND environment = _environment AND reason = 'Intro experience') THEN
      RAISE EXCEPTION 'Your free intro has already been claimed';
    END IF;
    IF _price_key = 'drake_longevity_first_cycle' AND EXISTS (SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
                WHERE m.user_id = _user_id AND m.environment = _environment AND p.billing_interval = 'four_week') THEN
      RAISE EXCEPTION 'The first-cycle offer is for new memberships only';
    END IF;
  END IF;
  SELECT * INTO _row FROM public.billing_checkouts WHERE user_id = _user_id AND environment = _environment;
  IF _row.expires_at > now() THEN
    IF _row.price_key <> _price_key THEN RAISE EXCEPTION 'A different checkout is already open. Close that checkout first.'; END IF;
    IF _row.session_id IS NULL THEN RAISE EXCEPTION 'Checkout is being prepared. Please try again shortly.'; END IF;
    RETURN _row;
  END IF;
  INSERT INTO public.billing_checkouts (user_id, environment, price_key, request_id, session_id, expires_at)
  VALUES (_user_id, _environment, _price_key, gen_random_uuid(), NULL, now() + interval '1 minute')
  ON CONFLICT (user_id, environment) DO UPDATE
    SET price_key = EXCLUDED.price_key, request_id = EXCLUDED.request_id, session_id = NULL, expires_at = EXCLUDED.expires_at
  RETURNING * INTO _row;
  RETURN _row;
END $$;
REVOKE ALL ON FUNCTION public.reserve_billing_checkout(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_billing_checkout(uuid, text, text) TO service_role;

-- Admin refund: records the refunded total, optionally removes unused credits, and writes the audit trail.
CREATE FUNCTION public.record_admin_refund_internal(_actor uuid, _invoice_id uuid, _refunded_total integer, _reason text, _remove_credits integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_inv public.invoices%ROWTYPE; v_pack uuid; v_available integer; v_remove integer := 0; v_ref text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service access required'; END IF;
  IF NOT COALESCE(public.has_role(_actor, 'admin'), false) THEN RAISE EXCEPTION 'Admin required'; END IF;
  IF length(trim(COALESCE(_reason, ''))) < 5 OR length(_reason) > 500 OR COALESCE(_refunded_total, 0) <= 0 OR COALESCE(_remove_credits, 0) < 0 OR _remove_credits > 100 THEN RAISE EXCEPTION 'Invalid refund'; END IF;
  SELECT * INTO v_inv FROM public.invoices WHERE id = _invoice_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_inv.user_id::text || v_inv.environment, 0));
  UPDATE public.invoices SET refunded_amount = GREATEST(refunded_amount, LEAST(_refunded_total, amount_paid)) WHERE id = _invoice_id;
  v_ref := 'refund:' || _invoice_id::text || ':' || _refunded_total::text;
  IF _remove_credits > 0 AND NOT EXISTS (SELECT 1 FROM public.credit_ledger WHERE reference_id = v_ref) THEN
    SELECT cp.id INTO v_pack FROM public.credit_packs cp JOIN public.payments p ON p.stripe_payment_intent_id = cp.stripe_payment_intent_id WHERE p.invoice_id = _invoice_id LIMIT 1;
    IF v_pack IS NOT NULL THEN
      SELECT COALESCE(sum(delta), 0)::integer INTO v_available FROM public.credit_ledger WHERE pack_id = v_pack;
    ELSE
      v_available := public.membership_pool_balance_internal(v_inv.user_id, v_inv.environment);
    END IF;
    v_remove := LEAST(_remove_credits, GREATEST(v_available, 0));
    IF v_remove > 0 THEN
      INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, created_by, environment, pack_id)
      VALUES (v_inv.user_id, CASE WHEN v_pack IS NULL THEN v_inv.membership_id END, -v_remove, 'manual_adjust', 'Refund: ' || trim(_reason), v_ref, _actor, v_inv.environment, v_pack);
      PERFORM public.sync_credit_cache_internal(v_inv.user_id, v_inv.environment);
    END IF;
  END IF;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, reason, metadata)
  VALUES (_actor, 'billing.refund', 'invoice', _invoice_id::text, trim(_reason), jsonb_build_object('user_id', v_inv.user_id, 'refunded_total_cents', _refunded_total, 'credits_removed', v_remove, 'environment', v_inv.environment));
  RETURN v_remove;
END $$;
REVOKE ALL ON FUNCTION public.record_admin_refund_internal(uuid, uuid, integer, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_admin_refund_internal(uuid, uuid, integer, text, integer) TO service_role;
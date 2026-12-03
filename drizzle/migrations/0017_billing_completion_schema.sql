-- 1. Scheduled plan change and pack payment link
ALTER TABLE public.memberships
  ADD COLUMN IF NOT EXISTS pending_plan_id uuid REFERENCES public.membership_plans(id),
  ADD COLUMN IF NOT EXISTS pending_change_at timestamptz;
CREATE INDEX IF NOT EXISTS idx_memberships_pending_plan ON public.memberships (pending_plan_id) WHERE pending_plan_id IS NOT NULL;

ALTER TABLE public.credit_packs ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text;
CREATE INDEX IF NOT EXISTS idx_credit_packs_payment_intent ON public.credit_packs (stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;

-- 2. Membership holds
CREATE TABLE public.membership_holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL REFERENCES public.memberships(id) ON DELETE CASCADE,
  environment text NOT NULL CHECK (environment IN ('sandbox', 'live')),
  weeks integer NOT NULL CHECK (weeks BETWEEN 1 AND 12),
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 3 AND 500),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'declined', 'cancelled', 'ended')),
  starts_at timestamptz,
  ends_at timestamptz,
  decided_by uuid,
  decided_at timestamptz,
  decision_note text CHECK (decision_note IS NULL OR length(decision_note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'approved' OR (starts_at IS NOT NULL AND ends_at > starts_at))
);
CREATE INDEX idx_membership_holds_user ON public.membership_holds (user_id, environment, created_at DESC);
CREATE INDEX idx_membership_holds_status ON public.membership_holds (status, created_at DESC);
CREATE UNIQUE INDEX uq_membership_holds_open ON public.membership_holds (membership_id) WHERE status IN ('requested', 'approved');
GRANT SELECT ON public.membership_holds TO authenticated;
GRANT ALL ON public.membership_holds TO service_role;
ALTER TABLE public.membership_holds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view own holds" ON public.membership_holds FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all holds" ON public.membership_holds FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER update_membership_holds_updated_at BEFORE UPDATE ON public.membership_holds FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Member asks for a hold (called by the billing service after it verified the member).
CREATE FUNCTION public.request_membership_hold_internal(_user_id uuid, _environment text, _weeks integer, _reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_m record; v_id uuid;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service access required'; END IF;
  IF _environment NOT IN ('sandbox', 'live') OR _weeks IS NULL OR _weeks < 1 OR _weeks > 12 OR length(trim(COALESCE(_reason, ''))) < 3 OR length(_reason) > 500 THEN
    RAISE EXCEPTION 'Choose 1 to 12 weeks and tell us briefly why you need the hold.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text || _environment, 0));
  UPDATE public.membership_holds SET status = 'ended' WHERE user_id = _user_id AND environment = _environment AND status = 'approved' AND ends_at <= now();
  SELECT ms.id, ms.status, ms.cancel_at_period_end, ms.pending_plan_id, ms.billing_period_end INTO v_m
    FROM public.memberships ms JOIN public.membership_plans mp ON mp.id = ms.plan_id
   WHERE ms.user_id = _user_id AND ms.environment = _environment AND mp.billing_interval = 'four_week' AND ms.stripe_subscription_id IS NOT NULL
     AND ms.status IN ('active', 'past_due', 'pending', 'paused')
   ORDER BY ms.created_at DESC LIMIT 1;
  IF v_m.id IS NULL THEN RAISE EXCEPTION 'A hold needs an active membership.'; END IF;
  IF v_m.status <> 'active' THEN RAISE EXCEPTION 'Your membership payment needs attention before a hold can be requested.'; END IF;
  IF COALESCE(v_m.cancel_at_period_end, false) THEN RAISE EXCEPTION 'Your membership is already set to end, so a hold is not needed.'; END IF;
  IF v_m.pending_plan_id IS NOT NULL THEN RAISE EXCEPTION 'Cancel your scheduled plan change before requesting a hold.'; END IF;
  IF EXISTS (SELECT 1 FROM public.membership_holds WHERE membership_id = v_m.id AND status IN ('requested', 'approved')) THEN
    RAISE EXCEPTION 'You already have a hold request. Cancel it or contact the studio to change it.';
  END IF;
  INSERT INTO public.membership_holds (user_id, membership_id, environment, weeks, reason)
  VALUES (_user_id, v_m.id, _environment, _weeks, trim(_reason)) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- Member withdraws a request that has not been decided yet.
CREATE FUNCTION public.cancel_hold_request(_hold_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  UPDATE public.membership_holds SET status = 'cancelled' WHERE id = _hold_id AND user_id = auth.uid() AND status = 'requested';
  IF NOT FOUND THEN RAISE EXCEPTION 'This hold request can no longer be cancelled here. Contact the studio.'; END IF;
END $$;

-- Admin decision or early end, recorded after the payment provider accepted the change.
CREATE FUNCTION public.set_membership_hold_internal(_hold_id uuid, _actor uuid, _status text, _starts timestamptz, _ends timestamptz, _weeks integer, _note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_h public.membership_holds%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service access required'; END IF;
  IF NOT COALESCE(public.has_role(_actor, 'admin'), false) THEN RAISE EXCEPTION 'Admin required'; END IF;
  IF _status NOT IN ('approved', 'declined', 'ended', 'cancelled') THEN RAISE EXCEPTION 'Invalid hold status'; END IF;
  SELECT * INTO v_h FROM public.membership_holds WHERE id = _hold_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Hold not found'; END IF;
  IF (_status IN ('approved', 'declined') AND v_h.status <> 'requested') OR (_status IN ('ended', 'cancelled') AND v_h.status <> 'approved') THEN
    RAISE EXCEPTION 'This hold was already updated. Refresh and try again.';
  END IF;
  UPDATE public.membership_holds
     SET status = _status,
         starts_at = CASE WHEN _status = 'approved' THEN _starts ELSE starts_at END,
         ends_at = CASE WHEN _status = 'approved' THEN _ends WHEN _status = 'ended' THEN LEAST(ends_at, now()) ELSE ends_at END,
         weeks = CASE WHEN _status = 'approved' THEN COALESCE(_weeks, weeks) ELSE weeks END,
         decided_by = _actor, decided_at = now(), decision_note = NULLIF(trim(COALESCE(_note, '')), '')
   WHERE id = _hold_id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, reason, metadata)
  VALUES (_actor, 'membership.hold_' || _status, 'membership_hold', _hold_id::text, NULLIF(trim(COALESCE(_note, '')), ''),
          jsonb_build_object('user_id', v_h.user_id, 'weeks', COALESCE(_weeks, v_h.weeks), 'starts_at', _starts, 'ends_at', _ends));
END $$;

REVOKE ALL ON FUNCTION public.request_membership_hold_internal(uuid, text, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_membership_hold_internal(uuid, uuid, text, timestamptz, timestamptz, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_hold_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_membership_hold_internal(uuid, text, integer, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_membership_hold_internal(uuid, uuid, text, timestamptz, timestamptz, integer, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_hold_request(uuid) TO authenticated, service_role;

-- 3. Booking entitlement now knows the class time, so classes inside an approved hold are refused.
DROP FUNCTION public.booking_entitlement_internal(uuid, text);
CREATE FUNCTION public.booking_entitlement_internal(_user_id uuid, _environment text, _at timestamptz DEFAULT now())
RETURNS TABLE(membership_id uuid, unlimited boolean, blocked text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE m record; v_grace integer; v_tz text; v_hold record;
BEGIN
  SELECT dunning_grace_days, timezone INTO v_grace, v_tz FROM public.app_settings WHERE id = 1;
  SELECT ms.id, ms.status, ms.past_due_since, ms.paused_until, mp.unlimited_classes
    INTO m
    FROM public.memberships ms JOIN public.membership_plans mp ON mp.id = ms.plan_id
   WHERE ms.user_id = _user_id AND ms.environment = _environment
     AND ms.status IN ('active', 'past_due', 'paused', 'pending')
   ORDER BY (mp.billing_interval = 'four_week') DESC, ms.created_at DESC
   LIMIT 1;
  membership_id := m.id; unlimited := false; blocked := NULL;
  IF m.id IS NOT NULL THEN
    SELECT h.starts_at, h.ends_at INTO v_hold FROM public.membership_holds h
     WHERE h.membership_id = m.id AND h.status = 'approved' AND COALESCE(_at, now()) >= h.starts_at AND COALESCE(_at, now()) < h.ends_at LIMIT 1;
    IF v_hold.starts_at IS NOT NULL THEN
      blocked := 'Your membership is on hold from ' || to_char(v_hold.starts_at AT TIME ZONE v_tz, 'Mon FMDD') || ' to ' || to_char(v_hold.ends_at AT TIME ZONE v_tz, 'Mon FMDD') || ', so classes in that window cannot be booked. Contact the studio to end the hold early.';
    ELSIF m.status = 'paused' THEN
      blocked := 'Your membership is on hold' || COALESCE(' until ' || to_char(m.paused_until AT TIME ZONE v_tz, 'Mon FMDD'), '') || '. Contact the studio to resume early.';
    ELSIF m.status = 'past_due' AND COALESCE(m.past_due_since, now()) + make_interval(days => COALESCE(v_grace, 7)) < now() THEN
      blocked := 'Your membership payment is past due. Update your payment method in Billing to book again.';
    ELSIF m.status IN ('active', 'past_due') AND COALESCE(m.unlimited_classes, false) THEN
      unlimited := true;
    END IF;
  END IF;
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION public.booking_entitlement_internal(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_entitlement_internal(uuid, text, timestamptz) TO service_role;

DO $$
DECLARE v_def text;
BEGIN
  v_def := pg_get_functiondef('public.book_class_atomic(uuid, text)'::regprocedure);
  IF position('booking_entitlement_internal(v_user, _environment)' IN v_def) = 0 THEN RAISE EXCEPTION 'book_class_atomic changed; update the hold check by hand'; END IF;
  EXECUTE replace(v_def, 'booking_entitlement_internal(v_user, _environment)', 'booking_entitlement_internal(v_user, _environment, v_s.start_time)');
  v_def := pg_get_functiondef('public.promote_waitlist_internal(uuid)'::regprocedure);
  IF position('booking_entitlement_internal(v_w.user_id, v_env)' IN v_def) = 0 THEN RAISE EXCEPTION 'promote_waitlist_internal changed; update the hold check by hand'; END IF;
  EXECUTE replace(v_def, 'booking_entitlement_internal(v_w.user_id, v_env)', 'booking_entitlement_internal(v_w.user_id, v_env, v_s.start_time)');
END $$;

-- 4. Studio policies and acceptance
CREATE TABLE public.studio_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version integer NOT NULL UNIQUE CHECK (version > 0),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 120),
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 50 AND 20000),
  published_at timestamptz NOT NULL DEFAULT now(),
  published_by uuid
);
GRANT SELECT ON public.studio_policies TO authenticated;
GRANT ALL ON public.studio_policies TO service_role;
ALTER TABLE public.studio_policies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in people can read studio policies" ON public.studio_policies FOR SELECT TO authenticated USING (true);

CREATE TABLE public.policy_acceptances (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  policy_id uuid NOT NULL REFERENCES public.studio_policies(id) ON DELETE RESTRICT,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, policy_id)
);
CREATE INDEX idx_policy_acceptances_policy ON public.policy_acceptances (policy_id);
GRANT SELECT ON public.policy_acceptances TO authenticated;
GRANT ALL ON public.policy_acceptances TO service_role;
ALTER TABLE public.policy_acceptances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view own policy acceptances" ON public.policy_acceptances FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all policy acceptances" ON public.policy_acceptances FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE FUNCTION public.accept_studio_policy(_policy_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF _policy_id IS DISTINCT FROM (SELECT id FROM public.studio_policies ORDER BY version DESC LIMIT 1) THEN
    RAISE EXCEPTION 'The studio policies were updated. Please review the latest version.';
  END IF;
  INSERT INTO public.policy_acceptances (user_id, policy_id) VALUES (auth.uid(), _policy_id) ON CONFLICT DO NOTHING;
END $$;

CREATE FUNCTION public.publish_studio_policy(_title text, _body text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_version integer; v_id uuid;
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN RAISE EXCEPTION 'Admin required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('studio-policies', 0));
  SELECT COALESCE(max(version), 0) + 1 INTO v_version FROM public.studio_policies;
  INSERT INTO public.studio_policies (version, title, body, published_by) VALUES (v_version, trim(_title), trim(_body), auth.uid()) RETURNING id INTO v_id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, reason) VALUES (auth.uid(), 'policy.publish', 'studio_policy', v_id::text, 'Version ' || v_version);
  RETURN v_version;
END $$;
REVOKE ALL ON FUNCTION public.accept_studio_policy(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.publish_studio_policy(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_studio_policy(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.publish_studio_policy(text, text) TO authenticated, service_role;

INSERT INTO public.studio_policies (version, title, body) VALUES (1, 'Drake Fitness Membership & Studio Policies',
'Memberships
Foundation / Gold includes 8 classes in each 4-week cycle. Longevity / VIP Unlimited includes unlimited classes. Memberships renew automatically every 4 weeks and are charged in US dollars to the payment method on file until you cancel.

Cancelling
You can cancel any time under Membership & Billing. Your membership stays active until the end of the cycle you have already paid for. Partial cycles are not refunded.

Class credits
Unused Foundation / Gold credits expire when your next cycle starts, unless the studio has turned on credit rollover. The 10-Class Flex Pack is valid for 6 months from purchase. A Drop-In class is valid for 30 days. The 2-Class Intro Experience is valid for 30 days and is limited to one per person.

Booking and cancelling a class
Classes can be booked up to 30 days ahead and until 15 minutes before the start time. If your plans change, cancel before the class starts and your credit is returned automatically. If a class is full you can join the waitlist and will be booked automatically when a spot opens.

Membership holds
You can request a hold of 1 to 12 weeks. Once approved, the hold begins at the end of your current paid cycle. Billing and booking pause during the hold and your membership resumes automatically when it ends.

Payments
If a renewal payment fails we will let you know and try again. Booking pauses if a payment is more than 7 days past due. Refunds are made at the studio''s discretion; please contact us with any billing question.

Safety
A signed liability waiver is required before you book or purchase. Tell your instructor about any injury or health condition before class.

Messages
Booking confirmations, class changes and billing notices are always sent. Reminders, tips and offers can be switched off in Membership & Billing or with the unsubscribe link in any email.

Contact
Drake Fitness, 95 Tall Oak Ave, Suite 102, Charleston, SC 29407 · (843) 817-5420 · ddrake311@gmail.com');

-- 5. Free mobility consultation requests
CREATE TABLE public.consultation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  goals text NOT NULL CHECK (length(trim(goals)) BETWEEN 10 AND 1000),
  availability text CHECK (availability IS NULL OR length(availability) <= 300),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'scheduled', 'closed')),
  admin_notes text CHECK (admin_notes IS NULL OR length(admin_notes) <= 1000),
  handled_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_consultation_requests_user ON public.consultation_requests (user_id, created_at DESC);
CREATE INDEX idx_consultation_requests_status ON public.consultation_requests (status, created_at DESC);
CREATE UNIQUE INDEX uq_consultation_requests_open ON public.consultation_requests (user_id) WHERE status IN ('new', 'contacted');
GRANT SELECT, UPDATE ON public.consultation_requests TO authenticated;
GRANT ALL ON public.consultation_requests TO service_role;
ALTER TABLE public.consultation_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view own consultation requests" ON public.consultation_requests FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all consultation requests" ON public.consultation_requests FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update consultation requests" ON public.consultation_requests FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER update_consultation_requests_updated_at BEFORE UPDATE ON public.consultation_requests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6. Balance due per member (reads through the invoices rules: members see their own, admins all)
CREATE VIEW public.member_balances WITH (security_invoker = true) AS
SELECT i.user_id, i.environment, count(*)::integer AS open_invoices,
       sum(i.amount_due - i.amount_paid)::integer AS balance_due_cents, min(i.created_at) AS oldest_due_at
  FROM public.invoices i
 WHERE i.status = 'open' AND i.amount_due > i.amount_paid
 GROUP BY i.user_id, i.environment;
GRANT SELECT ON public.member_balances TO authenticated, service_role;
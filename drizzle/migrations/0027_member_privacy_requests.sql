CREATE TABLE public.account_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'deletion' CHECK (kind IN ('deletion')),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'cancelled', 'declined', 'completed')),
  reason text CHECK (reason IS NULL OR length(reason) <= 500),
  decision_note text CHECK (decision_note IS NULL OR length(decision_note) <= 500),
  decided_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX account_requests_one_open_idx ON public.account_requests (user_id, kind) WHERE status = 'requested';
CREATE INDEX account_requests_user_idx ON public.account_requests (user_id, created_at DESC);
CREATE INDEX account_requests_status_idx ON public.account_requests (status, created_at);
CREATE INDEX account_requests_decided_by_idx ON public.account_requests (decided_by);

REVOKE ALL ON public.account_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.account_requests TO authenticated;
GRANT ALL ON public.account_requests TO service_role;
ALTER TABLE public.account_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view their own account requests" ON public.account_requests FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Admins can view all account requests" ON public.account_requests FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Everything stored about one member, for the member themselves or an admin.
CREATE FUNCTION public.export_member_data(_user_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := auth.uid(); v_target uuid := COALESCE(_user_id, auth.uid()); v_result jsonb;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  IF v_target <> v_actor AND NOT public.has_role(v_actor, 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_target) THEN RAISE EXCEPTION 'Member not found'; END IF;
  SELECT jsonb_build_object(
    'exported_at', now(),
    'studio', 'Drake Fitness',
    'account', (SELECT jsonb_build_object('email', p.email, 'first_name', p.first_name, 'last_name', p.last_name, 'phone', p.phone, 'date_of_birth', p.date_of_birth,
        'emergency_contact_name', p.emergency_contact_name, 'emergency_contact_phone', p.emergency_contact_phone, 'health_notes', p.health_notes, 'member_since', p.created_at)
      FROM public.profiles p WHERE p.id = v_target),
    'message_settings', (SELECT jsonb_build_object('class_and_renewal_reminders', c.email_opt_in, 'tips_and_offers', c.email_marketing, 'text_reminders', c.sms_opt_in, 'mobile_number', c.sms_phone)
      FROM public.communication_preferences c WHERE c.user_id = v_target),
    'how_you_found_us', (SELECT jsonb_build_object('source', a.utm_source, 'medium', a.utm_medium, 'campaign', a.utm_campaign, 'first_page', a.landing_path, 'referrer', a.referrer, 'recorded_at', a.created_at)
      FROM public.signup_attribution a WHERE a.user_id = v_target),
    'memberships', COALESCE((SELECT jsonb_agg(jsonb_build_object('plan', mp.name, 'status', m.status, 'payments', m.environment, 'started', m.created_at, 'paid_through', m.billing_period_end,
        'ends_at_period_end', m.cancel_at_period_end, 'cancelled_at', m.cancelled_at) ORDER BY m.created_at)
      FROM public.memberships m LEFT JOIN public.membership_plans mp ON mp.id = m.plan_id WHERE m.user_id = v_target), '[]'::jsonb),
    'payments', COALESCE((SELECT jsonb_agg(row) FROM (SELECT jsonb_build_object('date', COALESCE(i.paid_at, i.created_at), 'for', i.description, 'amount_paid', round(i.amount_paid / 100.0, 2),
        'refunded', round(COALESCE(i.refunded_amount, 0) / 100.0, 2), 'currency', upper(i.currency), 'status', i.status, 'payments', i.environment) AS row
      FROM public.invoices i WHERE i.user_id = v_target ORDER BY i.created_at LIMIT 5000) s), '[]'::jsonb),
    'class_credit_history', COALESCE((SELECT jsonb_agg(row) FROM (SELECT jsonb_build_object('date', l.created_at, 'change', l.delta, 'type', l.entry_type, 'reason', l.reason, 'payments', l.environment) AS row
      FROM public.credit_ledger l WHERE l.user_id = v_target ORDER BY l.created_at LIMIT 5000) s), '[]'::jsonb),
    'class_packs', COALESCE((SELECT jsonb_agg(jsonb_build_object('name', cp.name, 'classes', k.credits_total, 'bought', k.created_at, 'use_by', k.expires_at, 'payments', k.environment) ORDER BY k.created_at)
      FROM public.credit_packs k LEFT JOIN public.credit_products cp ON cp.product_key = k.product_key WHERE k.user_id = v_target), '[]'::jsonb),
    'bookings', COALESCE((SELECT jsonb_agg(row) FROM (SELECT jsonb_build_object('class', t.name, 'starts', s.start_time, 'online', COALESCE(c.is_online, false), 'status', b.status,
        'checked_in', COALESCE(b.checked_in, false), 'booked_at', b.booked_at, 'cancelled_at', b.cancelled_at) AS row
      FROM public.bookings b JOIN public.class_schedules s ON s.id = b.schedule_id LEFT JOIN public.classes c ON c.id = s.class_id LEFT JOIN public.class_types t ON t.id = c.class_type_id
      WHERE b.user_id = v_target ORDER BY s.start_time LIMIT 5000) q), '[]'::jsonb),
    'waitlists', COALESCE((SELECT jsonb_agg(jsonb_build_object('class', t.name, 'starts', s.start_time, 'joined_at', w.created_at) ORDER BY s.start_time)
      FROM public.waitlist w JOIN public.class_schedules s ON s.id = w.schedule_id LEFT JOIN public.classes c ON c.id = s.class_id LEFT JOIN public.class_types t ON t.id = c.class_type_id
      WHERE w.user_id = v_target), '[]'::jsonb),
    'membership_holds', COALESCE((SELECT jsonb_agg(jsonb_build_object('weeks', h.weeks, 'reason', h.reason, 'status', h.status, 'from', h.starts_at, 'to', h.ends_at, 'requested_at', h.created_at) ORDER BY h.created_at)
      FROM public.membership_holds h WHERE h.user_id = v_target), '[]'::jsonb),
    'consultation_requests', COALESCE((SELECT jsonb_agg(jsonb_build_object('goals', r.goals, 'availability', r.availability, 'status', r.status, 'requested_at', r.created_at) ORDER BY r.created_at)
      FROM public.consultation_requests r WHERE r.user_id = v_target), '[]'::jsonb),
    'signed_documents', COALESCE((SELECT jsonb_agg(jsonb_build_object('document', ct.name, 'version', mc.template_version, 'signed_at', mc.signed_at, 'signature_on_file', mc.signature_data IS NOT NULL) ORDER BY mc.signed_at)
      FROM public.member_contracts mc LEFT JOIN public.contract_templates ct ON ct.id = mc.template_id WHERE mc.user_id = v_target), '[]'::jsonb),
    'studio_policies_accepted', COALESCE((SELECT jsonb_agg(jsonb_build_object('policy', sp.title, 'version', sp.version, 'accepted_at', pa.accepted_at) ORDER BY pa.accepted_at)
      FROM public.policy_acceptances pa JOIN public.studio_policies sp ON sp.id = pa.policy_id WHERE pa.user_id = v_target), '[]'::jsonb),
    'messages_sent_to_you', COALESCE((SELECT jsonb_agg(row) FROM (SELECT jsonb_build_object('date', d.created_at, 'by', d.channel, 'subject', COALESCE(d.subject, d.template_key), 'status', d.status) AS row
      FROM public.message_deliveries d WHERE d.user_id = v_target ORDER BY d.created_at LIMIT 5000) s), '[]'::jsonb),
    'workouts_logged', COALESCE((SELECT jsonb_agg(row) FROM (SELECT jsonb_build_object('date', wl.workout_date, 'minutes', wl.duration_minutes, 'rating', wl.rating, 'notes', wl.notes) AS row
      FROM public.workout_logs wl WHERE wl.user_id = v_target ORDER BY wl.workout_date LIMIT 5000) s), '[]'::jsonb),
    'videos_watched', COALESCE((SELECT jsonb_agg(jsonb_build_object('video', v.title, 'seconds_watched', vp.watched_seconds, 'completed', vp.completed, 'last_watched', vp.last_watched_at) ORDER BY vp.last_watched_at)
      FROM public.video_progress vp LEFT JOIN public.videos v ON v.id = vp.video_id WHERE vp.user_id = v_target), '[]'::jsonb),
    'account_requests', COALESCE((SELECT jsonb_agg(jsonb_build_object('type', ar.kind, 'status', ar.status, 'reason', ar.reason, 'requested_at', ar.created_at) ORDER BY ar.created_at)
      FROM public.account_requests ar WHERE ar.user_id = v_target), '[]'::jsonb)
  ) INTO v_result;
  IF v_target <> v_actor THEN
    INSERT INTO public.audit_log (actor_id, action, target_type, target_id) VALUES (v_actor, 'member_data.exported', 'member', v_target::text);
  END IF;
  RETURN v_result;
END $$;

CREATE FUNCTION public.request_account_deletion_internal(_user_id uuid, _reason text, _actor uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service access required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'Member not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'coach', 'front_desk')) THEN
    RAISE EXCEPTION 'Staff accounts are removed by the studio owner. Ask them to remove your staff access first.';
  END IF;
  BEGIN
    INSERT INTO public.account_requests (user_id, kind, reason) VALUES (_user_id, 'deletion', NULLIF(left(btrim(COALESCE(_reason, '')), 500), '')) RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'You already have an open deletion request.';
  END;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (COALESCE(_actor, _user_id), 'account.deletion_requested', 'member', _user_id::text, jsonb_build_object('request_id', v_id, 'by_staff', _actor IS NOT NULL));
  -- The member is told only when they asked themselves; a staff-started deletion is completed straight away.
  IF _actor IS NULL THEN
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES ('account.deletion_received', _user_id, 'account_request', v_id, jsonb_build_object('request_id', v_id), 'account.deletion_received:' || v_id::text)
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
  RETURN v_id;
END $$;

CREATE FUNCTION public.cancel_account_deletion()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to continue'; END IF;
  UPDATE public.account_requests SET status = 'cancelled', decided_at = now(), updated_at = now()
   WHERE user_id = auth.uid() AND kind = 'deletion' AND status = 'requested' RETURNING id INTO v_id;
  IF v_id IS NULL THEN RETURN false; END IF;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'account.deletion_withdrawn', 'member', auth.uid()::text, jsonb_build_object('request_id', v_id));
  RETURN true;
END $$;

CREATE FUNCTION public.decline_account_deletion_internal(_request_id uuid, _actor uuid, _note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.account_requests%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service access required'; END IF;
  SELECT * INTO v_row FROM public.account_requests WHERE id = _request_id FOR UPDATE;
  IF v_row.id IS NULL OR v_row.status <> 'requested' THEN RAISE EXCEPTION 'This request was already handled. Refresh and try again.'; END IF;
  UPDATE public.account_requests SET status = 'declined', decision_note = left(btrim(_note), 500), decided_by = _actor, decided_at = now(), updated_at = now() WHERE id = _request_id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, reason, metadata)
  VALUES (_actor, 'account.deletion_declined', 'member', v_row.user_id::text, left(btrim(_note), 500), jsonb_build_object('request_id', _request_id));
  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  VALUES ('account.deletion_declined', v_row.user_id, 'account_request', _request_id, jsonb_build_object('request_id', _request_id, 'note', left(btrim(_note), 500)), 'account.deletion_declined:' || _request_id::text)
  ON CONFLICT (idempotency_key) DO NOTHING;
END $$;

-- Removes the person from a member account while keeping the financial and attendance records the studio must retain.
-- The sign-in itself is closed by the calling service; the account row stays so those records keep their link.
CREATE FUNCTION public.anonymize_member_internal(_user_id uuid, _actor uuid, _request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_req public.account_requests%ROWTYPE; v_email text; v_placeholder text := 'deleted-' || _user_id::text || '@deleted.invalid';
  b record; v_bookings integer := 0; v_memberships integer := 0; v_env text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service access required'; END IF;
  SELECT * INTO v_req FROM public.account_requests WHERE id = _request_id AND user_id = _user_id FOR UPDATE;
  IF v_req.id IS NULL THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF v_req.status = 'completed' THEN RETURN jsonb_build_object('already_completed', true); END IF;
  IF v_req.status <> 'requested' THEN RAISE EXCEPTION 'This request was already handled. Refresh and try again.'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'coach', 'front_desk')) THEN
    RAISE EXCEPTION 'Remove this person''s staff access before deleting their account.';
  END IF;
  SELECT lower(email) INTO v_email FROM public.profiles WHERE id = _user_id;
  IF v_email IS NULL THEN RAISE EXCEPTION 'Member not found'; END IF;

  -- Upcoming classes: free the spot (class session first, then the booking, as everywhere else) and move the waitlist up.
  FOR b IN SELECT bk.id, bk.schedule_id FROM public.bookings bk JOIN public.class_schedules s ON s.id = bk.schedule_id
            WHERE bk.user_id = _user_id AND bk.status = 'confirmed' AND s.start_time > now() ORDER BY s.start_time LOOP
    PERFORM 1 FROM public.class_schedules WHERE id = b.schedule_id FOR UPDATE;
    UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), cancellation_reason = 'Account deleted' WHERE id = b.id AND status = 'confirmed';
    PERFORM public.promote_waitlist_internal(b.schedule_id);
    v_bookings := v_bookings + 1;
  END LOOP;
  DELETE FROM public.waitlist WHERE user_id = _user_id;

  FOREACH v_env IN ARRAY ARRAY['sandbox', 'live'] LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text || v_env, 0));
  END LOOP;
  UPDATE public.memberships SET status = 'cancelled', cancelled_at = COALESCE(cancelled_at, now()), cancel_at_period_end = false, pending_plan_id = NULL, pending_change_at = NULL
   WHERE user_id = _user_id AND status IN ('active', 'past_due', 'paused', 'pending');
  GET DIAGNOSTICS v_memberships = ROW_COUNT;
  UPDATE public.credit_packs SET expires_at = now() WHERE user_id = _user_id AND expires_at > now();
  UPDATE public.membership_holds SET status = CASE WHEN status = 'requested' THEN 'cancelled' ELSE status END, reason = '[removed at member request]', decision_note = NULL, updated_at = now() WHERE user_id = _user_id;
  UPDATE public.consultation_requests SET goals = '[removed at member request]', availability = NULL, admin_notes = NULL, status = 'closed', updated_at = now() WHERE user_id = _user_id;

  -- Stop every message, then remove what identifies the person.
  UPDATE public.sequence_enrollments SET status = 'cancelled', completed_at = now(), stop_reason = 'Account deleted' WHERE user_id = _user_id AND status IN ('active', 'paused');
  UPDATE public.domain_events SET status = 'skipped', processed_at = now(), locked_at = NULL, last_error = 'account_deleted' WHERE user_id = _user_id AND status IN ('pending', 'failed', 'processing');
  UPDATE public.message_deliveries SET recipient = 'removed' WHERE user_id = _user_id;
  UPDATE public.notification_log SET recipient_email = 'removed', content = '[removed]', variables = '{}'::jsonb WHERE user_id = _user_id;
  DELETE FROM public.communication_preferences WHERE user_id = _user_id;
  DELETE FROM public.signup_attribution WHERE user_id = _user_id;
  DELETE FROM public.billing_checkouts WHERE user_id = _user_id;
  DELETE FROM public.video_progress WHERE user_id = _user_id;
  DELETE FROM public.workout_logs WHERE user_id = _user_id;
  DELETE FROM public.member_workout_plans WHERE user_id = _user_id;
  DELETE FROM public.user_roles WHERE user_id = _user_id;
  DELETE FROM public.pilot_members WHERE email = v_email;
  DELETE FROM public.leads WHERE lower(email) = v_email;
  DELETE FROM public.contact_submissions WHERE lower(email) = v_email;
  DELETE FROM public.member_imports WHERE email = v_email AND status <> 'claimed';
  UPDATE public.member_imports SET email = 'deleted-' || id::text || '@deleted.invalid', first_name = NULL, last_name = NULL, phone = NULL, updated_at = now() WHERE claimed_by = _user_id;
  UPDATE public.member_contracts SET ip_address = NULL, user_agent = NULL WHERE user_id = _user_id;
  UPDATE public.profiles SET email = v_placeholder, first_name = 'Deleted', last_name = 'member', phone = NULL, avatar_url = NULL, date_of_birth = NULL,
         emergency_contact_name = NULL, emergency_contact_phone = NULL, health_notes = NULL, updated_at = now()
   WHERE id = _user_id;

  UPDATE public.account_requests SET status = 'completed', reason = NULL, decided_by = _actor, decided_at = now(), updated_at = now() WHERE id = _request_id;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (_actor, 'account.deleted', 'member', _user_id::text, jsonb_build_object('request_id', _request_id, 'bookings_cancelled', v_bookings, 'memberships_ended', v_memberships));
  RETURN jsonb_build_object('completed', true, 'bookings_cancelled', v_bookings, 'memberships_ended', v_memberships, 'placeholder_email', v_placeholder);
END $$;

REVOKE ALL ON FUNCTION public.export_member_data(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_account_deletion() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_account_deletion_internal(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.decline_account_deletion_internal(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.anonymize_member_internal(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.export_member_data(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_account_deletion() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_account_deletion_internal(uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.decline_account_deletion_internal(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.anonymize_member_internal(uuid, uuid, uuid) TO service_role;

INSERT INTO public.message_templates (key, name, category, subject, heading, body, cta_label, cta_path, sms_body, is_active) VALUES
('account.deletion_received', 'Privacy: deletion request received', 'essential',
 'We received your account deletion request',
 'Your deletion request',
 E'Hi {{first_name}},\n\nWe received your request to delete your Drake Fitness account. We will complete it within 30 days.\n\nWhen it is done, your profile, contact details, health notes, message settings and workout history are removed, any membership is cancelled and unused classes are given up. Payment records and your signed waiver are kept, because we are required to keep them.\n\nChanged your mind? Open your profile and choose Keep my account before the request is completed. For your privacy, we will not email you again once the deletion is done.',
 'Open my profile', '/member/profile', NULL, true),
('account.deletion_declined', 'Privacy: deletion request declined', 'essential',
 'About your account deletion request',
 'Your account has not been deleted',
 E'Hi {{first_name}},\n\nWe have not deleted your account yet.\n\n{{note}}\n\nReply to this email or call (843) 817-5420 and we will sort it out with you.',
 NULL, NULL, NULL, true)
ON CONFLICT (key) DO NOTHING;
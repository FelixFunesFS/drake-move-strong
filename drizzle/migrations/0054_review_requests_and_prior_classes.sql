ALTER TABLE public.member_imports ADD COLUMN IF NOT EXISTS prior_classes integer NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.member_imports.prior_classes IS 'Classes attended in PunchPass before the move; added to app attendance once claimed.';

CREATE OR REPLACE FUNCTION public.prior_classes_internal(_user_id uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(max(GREATEST(prior_classes, 0)), 0)::int FROM public.member_imports WHERE claimed_by = _user_id AND status = 'claimed';
$$;
REVOKE EXECUTE ON FUNCTION public.prior_classes_internal(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.member_attendance_summary()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_user uuid := auth.uid(); v_tz text; v_week date; v_result jsonb;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT timezone INTO v_tz FROM public.app_settings WHERE id = 1;
  v_tz := COALESCE(v_tz, 'America/New_York');
  v_week := date_trunc('week', now() AT TIME ZONE v_tz)::date;
  WITH attended AS (
    SELECT cs.start_time, date_trunc('week', cs.start_time AT TIME ZONE v_tz)::date AS wk
      FROM public.bookings b JOIN public.class_schedules cs ON cs.id = b.schedule_id
     WHERE b.user_id = v_user AND (b.checked_in OR b.status = 'completed'))
  SELECT jsonb_build_object(
    'attended', (SELECT count(*) FROM attended) + public.prior_classes_internal(v_user),
    'this_month', (SELECT count(*) FROM attended WHERE start_time >= (date_trunc('month', now() AT TIME ZONE v_tz) AT TIME ZONE v_tz)),
    'last_attended_at', (SELECT max(start_time) FROM attended),
    'current_week', v_week,
    'weeks', COALESCE((SELECT jsonb_agg(w.wk ORDER BY w.wk DESC) FROM (SELECT DISTINCT wk FROM attended ORDER BY wk DESC LIMIT 104) w), '[]'::jsonb))
    INTO v_result;
  RETURN v_result;
END $function$;

CREATE OR REPLACE FUNCTION public.roster_intel_internal(_schedule_ids uuid[])
RETURNS TABLE(schedule_id uuid, booking_id uuid, user_id uuid, attended_before integer, health_note text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT b.schedule_id, b.id, b.user_id,
         (SELECT count(*)::int FROM public.bookings b2 JOIN public.class_schedules s2 ON s2.id = b2.schedule_id
           WHERE b2.user_id = b.user_id AND b2.id <> b.id AND (b2.checked_in OR b2.status = 'completed') AND s2.start_time < s.start_time)
           + public.prior_classes_internal(b.user_id),
         NULLIF(btrim(p.health_notes), '')
    FROM public.bookings b
    JOIN public.class_schedules s ON s.id = b.schedule_id
    JOIN public.profiles p ON p.id = b.user_id
   WHERE b.schedule_id = ANY(_schedule_ids) AND b.status <> 'cancelled'
$$;

INSERT INTO public.message_templates (key, name, category, subject, heading, body, cta_label, cta_path, is_active)
VALUES ('review.request', 'Google review request', 'marketing', 'A quick question about your classes', 'How is training going?',
'Hi {{first_name}},

Thanks for training with us. I hope the classes are feeling good and that you are moving a little better each week.

If you have a minute, would you share your experience on Google? A few honest words help other people in Charleston find a coach they can trust. And if anything could be better, just reply. I read every message.

David', 'Share your experience on Google', 'review', true)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.message_sequences (slug, name, description, trigger_label, stop_condition, is_active)
VALUES ('review_request', 'Google review request', 'One personal note asking for a Google review, sent once per person.', 'Second free intro class or 25th class checked in', 'none', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.sequence_steps (sequence_id, step_order, delay_hours, template_key)
SELECT id, 0, 2, 'review.request' FROM public.message_sequences s
 WHERE slug = 'review_request' AND NOT EXISTS (SELECT 1 FROM public.sequence_steps st WHERE st.sequence_id = s.id);

CREATE OR REPLACE FUNCTION public.handle_internal_domain_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_total integer; v_app integer; v_intro boolean;
BEGIN
  IF NEW.event_type <> 'class.attended' THEN RETURN NEW; END IF;
  NEW.status := 'skipped'; NEW.processed_at := now();
  BEGIN
    SELECT count(*)::int INTO v_app FROM public.bookings WHERE user_id = NEW.user_id AND checked_in;
    v_total := v_app + public.prior_classes_internal(NEW.user_id);
    v_intro := EXISTS (SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id WHERE m.user_id = NEW.user_id AND p.billing_price_key = 'drake_intro_free')
           AND NOT EXISTS (SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id WHERE m.user_id = NEW.user_id AND p.billing_interval = 'four_week' AND m.status IN ('active', 'past_due', 'paused'));
    IF v_intro AND v_total = 1 THEN PERFORM public.enroll_in_sequence_internal(NEW.user_id, 'intro_class_1');
    ELSIF v_intro AND v_total = 2 THEN PERFORM public.enroll_in_sequence_internal(NEW.user_id, 'intro_offer'); END IF;
    -- One Google review ask per person: after the second intro class, or at the 25th class.
    IF (v_intro AND v_total = 2) OR v_total = 25 THEN PERFORM public.enroll_in_sequence_internal(NEW.user_id, 'review_request'); END IF;
    IF v_total IN (10, 50, 100) THEN
      INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
      VALUES ('milestone.classes', NEW.user_id, 'profile', NEW.user_id, jsonb_build_object('milestone', v_total), 'milestone.classes:' || NEW.user_id::text || ':' || v_total::text)
      ON CONFLICT (idempotency_key) DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'attendance follow-up failed for %: %', NEW.user_id, SQLERRM;
  END;
  RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.report_today_internal(_env text)
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH cfg AS (SELECT timezone AS tz FROM public.app_settings WHERE id = 1),
  day AS (SELECT ((now() AT TIME ZONE (SELECT tz FROM cfg))::date::timestamp AT TIME ZONE (SELECT tz FROM cfg)) AS starts),
  today AS (
    SELECT cs.id, cs.start_time, cs.end_time, cs.capacity, cs.status, COALESCE(NULLIF(trim(cs.instructor_name), ''), 'Unassigned') AS instructor,
           COALESCE(ct.name, 'Class') AS class_type, COALESCE(c.is_online, false) AS online,
           cs.booked_count AS booked,
           (SELECT count(*) FROM public.bookings b WHERE b.schedule_id = cs.id AND (b.checked_in OR b.status = 'completed')) AS checked_in,
           (SELECT count(*) FROM public.waitlist w WHERE w.schedule_id = cs.id) AS waitlist
      FROM public.class_schedules cs LEFT JOIN public.classes c ON c.id = cs.class_id LEFT JOIN public.class_types ct ON ct.id = c.class_type_id
     WHERE cs.start_time >= (SELECT starts FROM day) AND cs.start_time < (SELECT starts FROM day) + interval '1 day')
  SELECT jsonb_build_object(
    'classes', COALESCE((SELECT jsonb_agg(to_jsonb(today) ORDER BY today.start_time) FROM today), '[]'::jsonb),
    'hold_requests', (SELECT count(*) FROM public.membership_holds WHERE status = 'requested'),
    'consultation_requests', (SELECT count(*) FROM public.consultation_requests WHERE status = 'new'),
    'failed_messages', (SELECT count(*) FROM public.domain_events WHERE status = 'failed' AND created_at > now() - interval '48 hours'),
    'outstanding_cents', (SELECT COALESCE(sum(amount_due - amount_paid), 0) FROM public.invoices WHERE environment = _env AND status = 'open' AND amount_due > amount_paid),
    'past_due', COALESCE((SELECT jsonb_agg(jsonb_build_object('user_id', m.user_id, 'member', trim(COALESCE(pr.first_name, '') || ' ' || COALESCE(pr.last_name, '')), 'email', pr.email, 'since', m.past_due_since, 'plan', p.name) ORDER BY m.past_due_since)
                           FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id JOIN public.profiles pr ON pr.id = m.user_id WHERE m.environment = _env AND m.status = 'past_due'), '[]'::jsonb),
    'active_members', (SELECT count(*) FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id WHERE m.environment = _env AND p.billing_interval = 'four_week' AND m.stripe_subscription_id IS NOT NULL AND m.status IN ('active', 'past_due', 'paused')),
    'recurring_cents', (SELECT COALESCE(sum(round(p.price * 100)), 0) FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id WHERE m.environment = _env AND p.billing_interval = 'four_week' AND m.stripe_subscription_id IS NOT NULL AND m.status IN ('active', 'past_due', 'paused')),
    'collected_7d_cents', (SELECT COALESCE(sum(amount_paid - refunded_amount), 0) FROM public.invoices WHERE environment = _env AND status = 'paid' AND COALESCE(paid_at, created_at) > now() - interval '7 days'),
    'signups_7d', (SELECT count(*) FROM public.profiles WHERE created_at > now() - interval '7 days'),
    'checkins_7d', (SELECT count(*) FROM public.bookings b JOIN public.class_schedules cs ON cs.id = b.schedule_id WHERE (b.checked_in OR b.status = 'completed') AND cs.start_time > now() - interval '7 days'),
    'recent_signups', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC) FROM (
        SELECT pr.id, trim(COALESCE(pr.first_name, '') || ' ' || COALESCE(pr.last_name, '')) AS member, pr.email, pr.created_at, COALESCE(NULLIF(a.utm_source, ''), 'direct') AS source
          FROM public.profiles pr LEFT JOIN public.signup_attribution a ON a.user_id = pr.id ORDER BY pr.created_at DESC LIMIT 6) r), '[]'::jsonb));
$function$;
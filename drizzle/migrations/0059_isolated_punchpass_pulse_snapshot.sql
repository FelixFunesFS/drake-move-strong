CREATE TABLE public.pulse_snapshot (id integer PRIMARY KEY DEFAULT 1 CHECK(id=1), payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
REVOKE ALL ON public.pulse_snapshot FROM anon, authenticated;
GRANT SELECT ON public.pulse_snapshot TO authenticated;
GRANT ALL ON public.pulse_snapshot TO service_role;
ALTER TABLE public.pulse_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY pulse_owner_read ON public.pulse_snapshot FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(),'admin')));
COMMENT ON TABLE public.pulse_snapshot IS 'Isolated CSV reporting only. No billing, membership activation, booking, consent, enrollment or messaging effects.';
CREATE FUNCTION public.admin_replace_pulse_snapshot(_payload jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF NOT COALESCE(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Admin required'; END IF;
IF jsonb_typeof(_payload->'attendance') IS DISTINCT FROM 'array' OR jsonb_typeof(_payload->'memberships') IS DISTINCT FROM 'array' OR jsonb_typeof(_payload->'passes') IS DISTINCT FROM 'array' OR NOT ((_payload->>'as_of') ~ '^\d{4}-\d{2}-\d{2}$') THEN RAISE EXCEPTION 'Three valid exports and a snapshot date are required'; END IF;
IF jsonb_array_length(_payload->'attendance') NOT BETWEEN 1 AND 100000 OR jsonb_array_length(_payload->'memberships') > 10000 OR jsonb_array_length(_payload->'passes') > 10000 THEN RAISE EXCEPTION 'Invalid export size'; END IF;
INSERT INTO public.pulse_snapshot(id,payload) VALUES(1,_payload) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.admin_replace_pulse_snapshot(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_replace_pulse_snapshot(jsonb) TO authenticated;
CREATE FUNCTION public.report_punchpass_internal(_from timestamptz,_to timestamptz) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH snap AS (SELECT payload,updated_at FROM public.pulse_snapshot WHERE id=1),
a AS (SELECT x.* FROM snap,jsonb_to_recordset(payload->'attendance') AS x(id text, customer_id text, name text,email text,day date,time text,class text,instructor text,no_show boolean,late_cancel boolean)),
f AS (SELECT * FROM a WHERE day >= (_from AT TIME ZONE 'America/New_York')::date AND day < (_to AT TIME ZONE 'America/New_York')::date),
m AS (SELECT x.* FROM snap,jsonb_to_recordset(payload->'memberships') AS x(customer_id text,name text,email text,plan text,started date,renews date,status text)),
p AS (SELECT x.* FROM snap,jsonb_to_recordset(payload->'passes') AS x(id text,customer_id text,name text,email text,pass text,active_on date,expires_on date,punches numeric,status text,kind text)),
g AS (SELECT 'class' AS dimension,class AS label,count(*) FILTER(WHERE NOT no_show AND NOT late_cancel) AS attended,count(*) FILTER(WHERE no_show) AS no_shows,count(*) FILTER(WHERE late_cancel) AS late_cancels FROM f GROUP BY class
UNION ALL SELECT 'instructor',instructor,count(*) FILTER(WHERE NOT no_show AND NOT late_cancel),count(*) FILTER(WHERE no_show),count(*) FILTER(WHERE late_cancel) FROM f GROUP BY instructor
UNION ALL SELECT 'weekday',to_char(day,'FMDay'),count(*) FILTER(WHERE NOT no_show AND NOT late_cancel),count(*) FILTER(WHERE no_show),count(*) FILTER(WHERE late_cancel) FROM f GROUP BY 2
UNION ALL SELECT 'time',time,count(*) FILTER(WHERE NOT no_show AND NOT late_cancel),count(*) FILTER(WHERE no_show),count(*) FILTER(WHERE late_cancel) FROM f GROUP BY time),
monthly AS (SELECT to_char(day,'YYYY-MM') AS month,count(*) FILTER(WHERE NOT no_show AND NOT late_cancel) AS attended,count(DISTINCT customer_id) FILTER(WHERE NOT no_show AND NOT late_cancel) AS people FROM f GROUP BY 1),
people AS (SELECT customer_id,max(name) AS name,max(email) AS email,count(*) AS classes,min(day) AS first_class,max(day) AS last_class FROM a WHERE NOT no_show AND NOT late_cancel GROUP BY customer_id),
plans AS (SELECT plan,count(*) AS subscriptions,count(*) FILTER(WHERE status='PAID') AS paid,count(*) FILTER(WHERE status<>'PAID') AS needs_review FROM m GROUP BY plan),
pass_groups AS (SELECT kind,count(*) AS passes,count(DISTINCT customer_id) AS people,sum(punches) AS punches FROM p GROUP BY kind)
SELECT jsonb_build_object('as_of',payload->>'as_of','updated_at',updated_at,'files',payload->'files',
'stats',jsonb_build_object('attendance_rows',(SELECT count(*) FROM a),'lifetime_attended',(SELECT count(*) FROM a WHERE NOT no_show AND NOT late_cancel),'unique_attendees',(SELECT count(*) FROM people),'first_day',(SELECT min(day) FROM a),'last_day',(SELECT max(day) FROM a),'attended',(SELECT count(*) FROM f WHERE NOT no_show AND NOT late_cancel),'no_shows',(SELECT count(*) FROM f WHERE no_show),'late_cancels',(SELECT count(*) FROM f WHERE late_cancel),'period_people',(SELECT count(DISTINCT customer_id) FROM f WHERE NOT no_show AND NOT late_cancel),'subscriptions',(SELECT count(*) FROM m),'paid_subscriptions',(SELECT count(*) FROM m WHERE status='PAID'),'unpaid_subscriptions',(SELECT count(*) FROM m WHERE status<>'PAID'),'passes',(SELECT count(*) FROM p),'pass_holders',(SELECT count(DISTINCT customer_id) FROM p)),
'groups',COALESCE((SELECT jsonb_agg(to_jsonb(g) ORDER BY attended DESC,label) FROM g),'[]'::jsonb),'monthly',COALESCE((SELECT jsonb_agg(to_jsonb(monthly) ORDER BY month) FROM monthly),'[]'::jsonb),'people',COALESCE((SELECT jsonb_agg(to_jsonb(people) ORDER BY classes DESC,name) FROM people),'[]'::jsonb),'plans',COALESCE((SELECT jsonb_agg(to_jsonb(plans) ORDER BY plan) FROM plans),'[]'::jsonb),'memberships',COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY renews,name) FROM m),'[]'::jsonb),'passes',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY name,id) FROM p),'[]'::jsonb),'pass_groups',COALESCE((SELECT jsonb_agg(to_jsonb(pass_groups) ORDER BY kind) FROM pass_groups),'[]'::jsonb)) FROM snap;
$$;
REVOKE ALL ON FUNCTION public.report_punchpass_internal(timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.report_punchpass_internal(timestamptz,timestamptz) TO service_role;
CREATE OR REPLACE FUNCTION public.admin_report(_kind text,_environment text,_from timestamptz DEFAULT now()-interval '28 days',_to timestamptz DEFAULT now()) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF auth.role() IS DISTINCT FROM 'service_role' AND NOT COALESCE(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Admin required'; END IF;
IF _environment NOT IN ('sandbox','live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
IF _kind='punchpass' THEN
IF _from IS NULL OR _to IS NULL OR _to<=_from OR _to-_from>interval '100 years' THEN RAISE EXCEPTION 'Invalid report dates'; END IF;
RETURN public.report_punchpass_internal(_from,_to);
END IF;
IF _from IS NULL OR _to IS NULL OR _to<=_from OR _to-_from>interval '800 days' THEN RAISE EXCEPTION 'Choose a date range of up to two years.'; END IF;
RETURN CASE _kind WHEN 'executive' THEN public.report_executive_internal(_environment,_from,_to) WHEN 'revenue' THEN public.report_revenue_internal(_environment,_from,_to) WHEN 'memberships' THEN public.report_memberships_internal(_environment) WHEN 'funnel' THEN public.report_intro_funnel_internal(_environment,_from,_to) WHEN 'attendance' THEN public.report_attendance_internal(_environment,_from,_to) WHEN 'retention' THEN public.report_retention_internal(_environment) WHEN 'payroll' THEN public.report_payroll_internal(_environment,_from,_to) WHEN 'today' THEN public.report_today_internal(_environment) ELSE NULL END;
END $$;
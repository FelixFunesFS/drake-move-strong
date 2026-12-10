CREATE FUNCTION public.studio_overview_baseline_internal(_snapshot jsonb, _source text) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=public AS $$
DECLARE metrics jsonb; asof date;
BEGIN
IF _source='native' THEN RETURN jsonb_build_object('source','app'); END IF;
IF _snapshot IS NULL THEN RETURN jsonb_build_object('source','punchpass','available',false); END IF;
asof:=(_snapshot->>'as_of')::date;
metrics:=public.pulse_snapshot_metrics_internal(_snapshot,date_trunc('week',asof)::date,asof+1);
RETURN jsonb_build_object('source','punchpass','available',true,'as_of',asof,'current',metrics->'current','week',metrics->'week','month',metrics->'month');
END $$;
REVOKE ALL ON FUNCTION public.studio_overview_baseline_internal(jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.studio_overview_baseline_internal(jsonb,text) TO service_role;
CREATE OR REPLACE FUNCTION public.admin_report(_kind text,_environment text,_from timestamptz DEFAULT now()-interval '28 days',_to timestamptz DEFAULT now()) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; snapshot jsonb; source text;
BEGIN
IF auth.role() IS DISTINCT FROM 'service_role' AND NOT COALESCE(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Admin required'; END IF;
IF _environment IS NULL OR _environment NOT IN ('sandbox','live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
IF _kind='punchpass' THEN
IF _from IS NULL OR _to IS NULL OR _to<=_from OR _to-_from>interval '100 years' THEN RAISE EXCEPTION 'Invalid report dates'; END IF;
result:=public.report_punchpass_internal(_from,_to);
SELECT payload INTO snapshot FROM public.pulse_snapshot WHERE id=1;
RETURN jsonb_set(result,'{stats}',(result->'stats') || public.report_punchpass_period_internal(_from,_to)) || jsonb_build_object('pulse',public.pulse_snapshot_metrics_internal(snapshot,(_from AT TIME ZONE 'America/New_York')::date,(_to AT TIME ZONE 'America/New_York')::date));
END IF;
IF _from IS NULL OR _to IS NULL OR _to<=_from OR _to-_from>interval '800 days' THEN RAISE EXCEPTION 'Choose a date range of up to two years.'; END IF;
IF _kind='today' THEN
SELECT payload INTO snapshot FROM public.pulse_snapshot WHERE id=1;
SELECT public_schedule_source INTO source FROM public.app_settings WHERE id=1;
RETURN public.report_today_internal(_environment) || jsonb_build_object('studio_baseline',public.studio_overview_baseline_internal(snapshot,source));
END IF;
RETURN CASE _kind WHEN 'executive' THEN public.report_executive_internal(_environment,_from,_to) WHEN 'revenue' THEN public.report_revenue_internal(_environment,_from,_to) WHEN 'memberships' THEN public.report_memberships_internal(_environment) WHEN 'funnel' THEN public.report_intro_funnel_internal(_environment,_from,_to) WHEN 'attendance' THEN public.report_attendance_internal(_environment,_from,_to) WHEN 'retention' THEN public.report_retention_internal(_environment) WHEN 'payroll' THEN public.report_payroll_internal(_environment,_from,_to) ELSE NULL END;
END $$;
REVOKE ALL ON FUNCTION public.admin_report(text,text,timestamptz,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_report(text,text,timestamptz,timestamptz) TO authenticated,service_role;
DO $$ DECLARE s jsonb; r jsonb; BEGIN
s:='{"as_of":"2026-12-09","attendance":[],"memberships":[{"customer_id":"1","status":"PAID"},{"customer_id":"2","status":"UNPAID"}],"passes":[{"customer_id":"1","pass":"Gold Membership","punches":8},{"customer_id":"3","pass":"10 Class Pack","punches":5},{"customer_id":"4","pass":"2-Class Intro","punches":2}]}'::jsonb;
r:=public.studio_overview_baseline_internal(s,'punchpass');
IF (r#>>'{current,memberships}')::int<>1 OR (r#>>'{current,unpaid}')::int<>1 OR (r#>>'{current,packs}')::int<>1 OR (r#>>'{current,intros}')::int<>1 THEN RAISE EXCEPTION 'Overview must match snapshot tier counts'; END IF;
IF public.studio_overview_baseline_internal(s,'native')<>jsonb_build_object('source','app') THEN RAISE EXCEPTION 'Cutover must use native authority'; END IF;
IF public.studio_overview_baseline_internal(NULL,'punchpass')->>'available'<>'false' THEN RAISE EXCEPTION 'Missing snapshot must remain unavailable'; END IF;
IF has_function_privilege('authenticated','public.studio_overview_baseline_internal(jsonb,text)','EXECUTE') OR has_function_privilege('anon','public.admin_report(text,text,timestamptz,timestamptz)','EXECUTE') THEN RAISE EXCEPTION 'Owner report privileges are closed'; END IF;
END $$;
CREATE FUNCTION public.report_punchpass_period_internal(_from timestamptz, _to timestamptz) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH bounds AS (SELECT greatest((_from AT TIME ZONE 'America/New_York')::date, (SELECT min((x->>'day')::date) FROM public.pulse_snapshot s, jsonb_array_elements(s.payload->'attendance') x WHERE s.id=1)) AS first_day, least(((_to AT TIME ZONE 'America/New_York')::date - 1), (SELECT (payload->>'as_of')::date FROM public.pulse_snapshot WHERE id=1)) AS last_day),
f AS (SELECT x.* FROM public.pulse_snapshot s, jsonb_to_recordset(s.payload->'attendance') AS x(day date,no_show boolean,late_cancel boolean) WHERE s.id=1 AND day >= (_from AT TIME ZONE 'America/New_York')::date AND day < (_to AT TIME ZONE 'America/New_York')::date),
c AS (SELECT count(*) AS rows, count(*) FILTER(WHERE NOT no_show AND NOT late_cancel) AS attended, count(*) FILTER(WHERE no_show) AS no_shows, count(*) FILTER(WHERE late_cancel) AS late_cancels FROM f),
months AS (SELECT count(*) AS total FROM bounds, generate_series(date_trunc('month',first_day::timestamp),date_trunc('month',last_day::timestamp),interval '1 month'))
SELECT jsonb_build_object('period_rows',rows,'no_show_rate',round(100.0*no_shows/nullif(rows,0),1),'late_cancel_rate',round(100.0*late_cancels/nullif(rows,0),1),'avg_monthly_visits',round(attended::numeric/nullif(months.total,0),1)) FROM c,months;
$$;
REVOKE ALL ON FUNCTION public.report_punchpass_period_internal(timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.report_punchpass_period_internal(timestamptz,timestamptz) TO service_role;
CREATE OR REPLACE FUNCTION public.admin_report(_kind text,_environment text,_from timestamptz DEFAULT now()-interval '28 days',_to timestamptz DEFAULT now()) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
IF auth.role() IS DISTINCT FROM 'service_role' AND NOT COALESCE(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'Admin required'; END IF;
IF _environment NOT IN ('sandbox','live') THEN RAISE EXCEPTION 'Invalid environment'; END IF;
IF _kind='punchpass' THEN
IF _from IS NULL OR _to IS NULL OR _to<=_from OR _to-_from>interval '100 years' THEN RAISE EXCEPTION 'Invalid report dates'; END IF;
result := public.report_punchpass_internal(_from,_to);
RETURN jsonb_set(result,'{stats}',(result->'stats') || public.report_punchpass_period_internal(_from,_to));
END IF;
IF _from IS NULL OR _to IS NULL OR _to<=_from OR _to-_from>interval '800 days' THEN RAISE EXCEPTION 'Choose a date range of up to two years.'; END IF;
RETURN CASE _kind WHEN 'executive' THEN public.report_executive_internal(_environment,_from,_to) WHEN 'revenue' THEN public.report_revenue_internal(_environment,_from,_to) WHEN 'memberships' THEN public.report_memberships_internal(_environment) WHEN 'funnel' THEN public.report_intro_funnel_internal(_environment,_from,_to) WHEN 'attendance' THEN public.report_attendance_internal(_environment,_from,_to) WHEN 'retention' THEN public.report_retention_internal(_environment) WHEN 'payroll' THEN public.report_payroll_internal(_environment,_from,_to) WHEN 'today' THEN public.report_today_internal(_environment) ELSE NULL END;
END $$;
DO $$ DECLARE r jsonb; g jsonb; payload jsonb;
BEGIN
payload:=jsonb_build_object('as_of','2026-12-09','memberships','[{"customer_id":"m1","status":"PAID"},{"customer_id":"m2","status":"Latest Pass UNPAID"}]'::jsonb,'passes','[{"customer_id":"m1","pass":"GOLD MEMBERSHIP 2027","punches":3},{"customer_id":"p1","pass":"10-pack","punches":7},{"customer_id":"p2","pass":"10-pack","punches":0},{"customer_id":"i1","pass":"3-Class Intro Experience","active_on":"2026-12-08"},{"customer_id":"s1","pass":"One week special","active_on":"2026-12-08"}]'::jsonb,'attendance','[{"id":"1","customer_id":"a","day":"2026-12-07","time":"07:00 am","class":"KB STrong Group Fitness","no_show":false,"late_cancel":false},{"id":"2","customer_id":"b","day":"2026-12-07","time":"07:00 am","class":"ZOOM KB STrong   ","no_show":false,"late_cancel":false},{"id":"3","customer_id":"a","day":"2026-12-07","time":"07:00 am","class":"ZOOM KB STrong","no_show":false,"late_cancel":false},{"id":"4","customer_id":"c","day":"2026-12-09","time":"07:00 am","class":"KB STrong Group Fitness","no_show":true,"late_cancel":false}]'::jsonb);
r:=public.pulse_snapshot_metrics_internal(payload,'2026-12-07','2026-12-10');
SELECT x INTO g FROM jsonb_array_elements(r->'sessions') x WHERE x->>'dimension'='class';
IF (g->>'sessions')::int IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Hybrid date/time must count once'; END IF;
IF (g->>'attended')::int IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Same person on both channels must deduplicate'; END IF;
IF (g->>'average')::numeric IS DISTINCT FROM 1.0 THEN RAISE EXCEPTION 'Recorded no-show-only slot must count'; END IF;
IF EXISTS (SELECT 1 FROM jsonb_array_elements(r->'sessions') x WHERE x->>'dimension'='weekday' AND x->>'label'='Tuesday') THEN RAISE EXCEPTION 'Missing Tuesday must not be invented'; END IF;
IF (r#>>'{current,memberships}')::int IS DISTINCT FROM 1 OR (r#>>'{current,unpaid}')::int IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Unpaid must remain separate'; END IF;
IF (r#>>'{current,packs}')::int IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Cycle and exhausted passes must not count as active packs'; END IF;
IF (r#>>'{current,intro_starts}')::int IS DISTINCT FROM 1 OR (r#>>'{current,promo_starts}')::int IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Intro and promo starts must remain separate'; END IF;
IF public.pulse_class_label_internal('ZOOM INTRO TO MOBILITY AND STRENGTH WITH THE KB') IS DISTINCT FROM public.pulse_class_label_internal('Intro to Kettlebell Mobility and Strength!') THEN RAISE EXCEPTION 'Known mobility aliases must pair'; END IF;
IF public.pulse_class_label_internal('Yoga with Misty')=public.pulse_class_label_internal('Kettlebell Flow') THEN RAISE EXCEPTION 'Unrelated classes must stay separate'; END IF;
IF has_function_privilege('authenticated','public.pulse_snapshot_metrics_internal(jsonb,date,date)','EXECUTE') THEN RAISE EXCEPTION 'Internal calculations must be closed to members'; END IF;
END $$;
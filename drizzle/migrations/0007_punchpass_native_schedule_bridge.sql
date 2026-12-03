ALTER TABLE public.app_settings ADD COLUMN studio_class_capacity integer NOT NULL DEFAULT 0 CHECK (studio_class_capacity >= 0), ADD COLUMN online_class_capacity integer NOT NULL DEFAULT 0 CHECK (online_class_capacity >= 0);
ALTER TABLE public.class_types ADD COLUMN punchpass_type_key text;
CREATE UNIQUE INDEX class_types_punchpass_type_key ON public.class_types(punchpass_type_key);
ALTER TABLE public.classes ADD COLUMN punchpass_template_key text;
CREATE UNIQUE INDEX classes_punchpass_template_key ON public.classes(punchpass_template_key);
ALTER TABLE public.class_schedules ADD COLUMN punchpass_source_key text, ADD COLUMN instructor_name text, ADD COLUMN source_spots_remaining integer, ADD COLUMN source_synced_at timestamptz;
CREATE UNIQUE INDEX class_schedules_punchpass_source_key ON public.class_schedules(punchpass_source_key);
CREATE OR REPLACE FUNCTION public.refresh_native_punchpass_schedule(_prune boolean DEFAULT false) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_type uuid; v_class uuid; v_key text; v_cap integer; v_start timestamptz; v_end timestamptz; v_count integer:=0; cfg public.app_settings%ROWTYPE;
BEGIN
IF auth.role() IS DISTINCT FROM 'service_role' AND NOT coalesce(public.has_role(auth.uid(),'admin'),false) AND current_user <> 'postgres' THEN RAISE EXCEPTION 'Admin required'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended('native-punchpass-sync',0));
SELECT * INTO cfg FROM public.app_settings WHERE id=1;
FOR r IN SELECT * FROM public.punchpass_schedule WHERE (class_date+start_time) AT TIME ZONE cfg.timezone >= now() AND punchpass_url IS NOT NULL LOOP
v_key:=lower(trim(r.class_name))||':'||coalesce(r.is_online,false)::text;
v_cap:=coalesce(r.spots_total,CASE WHEN r.is_online THEN cfg.online_class_capacity ELSE cfg.studio_class_capacity END,0);
v_start:=(r.class_date+r.start_time) AT TIME ZONE cfg.timezone;
v_end:=CASE WHEN r.end_time IS NOT NULL THEN ((r.class_date+CASE WHEN r.end_time<=r.start_time THEN 1 ELSE 0 END)+r.end_time) AT TIME ZONE cfg.timezone ELSE v_start+make_interval(mins=>coalesce(r.duration_minutes,60)) END;
INSERT INTO public.class_types(name,default_duration,default_capacity,difficulty_level,is_active,punchpass_type_key) VALUES(r.class_name,coalesce(r.duration_minutes,60),v_cap,'all_levels',true,v_key) ON CONFLICT(punchpass_type_key) DO UPDATE SET name=excluded.name,default_duration=excluded.default_duration RETURNING id INTO v_type;
INSERT INTO public.classes(class_type_id,location,is_online,punchpass_template_key) VALUES(v_type,r.location,coalesce(r.is_online,false),v_key) ON CONFLICT(punchpass_template_key) DO UPDATE SET location=excluded.location,is_online=excluded.is_online RETURNING id INTO v_class;
INSERT INTO public.class_schedules(class_id,start_time,end_time,capacity,status,punchpass_source_key,instructor_name,source_spots_remaining,source_synced_at) VALUES(v_class,v_start,v_end,v_cap,CASE WHEN v_cap>0 THEN 'scheduled' ELSE 'pending_capacity' END,r.punchpass_url,r.instructor,r.spots_remaining,r.last_synced_at)
ON CONFLICT(punchpass_source_key) DO UPDATE SET start_time=excluded.start_time,end_time=excluded.end_time,instructor_name=excluded.instructor_name,source_spots_remaining=excluded.source_spots_remaining,source_synced_at=excluded.source_synced_at,capacity=CASE WHEN excluded.capacity>0 THEN excluded.capacity ELSE public.class_schedules.capacity END,status=CASE WHEN public.class_schedules.status='pending_capacity' AND excluded.capacity>0 THEN 'scheduled' ELSE public.class_schedules.status END;
v_count:=v_count+1;
END LOOP;
IF _prune THEN UPDATE public.class_schedules s SET status='source_removed' WHERE s.punchpass_source_key IS NOT NULL AND s.start_time>=now() AND s.status IN ('scheduled','pending_capacity') AND NOT EXISTS(SELECT 1 FROM public.punchpass_schedule p WHERE p.punchpass_url=s.punchpass_source_key); END IF;
RETURN v_count;
END; $$;
REVOKE ALL ON FUNCTION public.refresh_native_punchpass_schedule(boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_native_punchpass_schedule(boolean) TO authenticated,service_role;
SELECT public.refresh_native_punchpass_schedule(false);
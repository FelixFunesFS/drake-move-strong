CREATE FUNCTION public.admin_stage_return_contacts(_rows jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; n integer := 0;
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;
 IF jsonb_typeof(_rows) <> 'array' OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Load between 1 and 2000 contacts'; END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP
 INSERT INTO public.winback_contacts(contact_key,email,full_name,phone,source,last_attended,classes,segment,review_status)
 VALUES(left(r->>'contact_key',254),nullif(lower(trim(r->>'email')),''),left(coalesce(r->>'full_name',''),160),left(r->>'phone',40),left(r->>'source',200),nullif(r->>'last_attended','')::date,coalesce((r->>'classes')::integer,0),r->>'segment',CASE WHEN r->>'segment'='active' THEN 'excluded_active' WHEN coalesce(r->>'email','') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN 'no_email' ELSE 'pending' END)
 ON CONFLICT(contact_key) DO UPDATE SET email=excluded.email,full_name=excluded.full_name,phone=excluded.phone,source=excluded.source,last_attended=excluded.last_attended,classes=excluded.classes,segment=excluded.segment,review_status=excluded.review_status,imported_at=now();
 n := n+1;
 END LOOP;
 INSERT INTO public.audit_log(actor_id,action,target_type,target_id,metadata) VALUES(auth.uid(),'return_audience.staged','return_audience','snapshot',jsonb_build_object('contacts',n));
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.admin_stage_return_contacts(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_stage_return_contacts(jsonb) TO authenticated,service_role;
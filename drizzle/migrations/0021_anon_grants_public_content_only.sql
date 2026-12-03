DO $$
DECLARE t record; v_anon text[];
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relrowsecurity LOOP
    -- A visitor can only ever satisfy a rule that does not depend on being signed in.
    SELECT COALESCE(array_agg(DISTINCT x.cmd), '{}') INTO v_anon
      FROM pg_policies p
      CROSS JOIN LATERAL unnest(CASE WHEN p.cmd = 'ALL' THEN ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE'] ELSE ARRAY[p.cmd] END) AS x(cmd)
     WHERE p.schemaname = 'public' AND p.tablename = t.relname AND p.roles && ARRAY['anon', 'public']::name[]
       AND (COALESCE(p.qual, '') || ' ' || COALESCE(p.with_check, '')) !~ 'auth\.(uid|role|jwt)\(';
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t.relname);
    IF COALESCE(array_length(v_anon, 1), 0) > 0 THEN EXECUTE format('GRANT %s ON public.%I TO anon', array_to_string(v_anon, ', '), t.relname); END IF;
  END LOOP;
END $$;
NOTIFY pgrst, 'reload schema';
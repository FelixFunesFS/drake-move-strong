DO $$
DECLARE t record; v_anon text[]; v_auth text[];
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relrowsecurity LOOP
    SELECT COALESCE(array_agg(DISTINCT x.cmd) FILTER (WHERE p.roles && ARRAY['anon', 'public']::name[]), '{}'),
           COALESCE(array_agg(DISTINCT x.cmd) FILTER (WHERE p.roles && ARRAY['authenticated', 'public']::name[]), '{}')
      INTO v_anon, v_auth
      FROM pg_policies p
      CROSS JOIN LATERAL unnest(CASE WHEN p.cmd = 'ALL' THEN ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE'] ELSE ARRAY[p.cmd] END) AS x(cmd)
     WHERE p.schemaname = 'public' AND p.tablename = t.relname;
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t.relname);
    IF COALESCE(array_length(v_anon, 1), 0) > 0 THEN EXECUTE format('GRANT %s ON public.%I TO anon', array_to_string(v_anon, ', '), t.relname); END IF;
    IF COALESCE(array_length(v_auth, 1), 0) > 0 THEN EXECUTE format('GRANT %s ON public.%I TO authenticated', array_to_string(v_auth, ', '), t.relname); END IF;
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t.relname);
  END LOOP;
END $$;

REVOKE ALL ON public.member_balances FROM anon, authenticated;
GRANT SELECT ON public.member_balances TO authenticated;
NOTIFY pgrst, 'reload schema';
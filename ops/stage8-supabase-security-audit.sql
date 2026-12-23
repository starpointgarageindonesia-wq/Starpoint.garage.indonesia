-- STARPOINT GARAGE STAGE 8 — READ-ONLY SUPABASE SECURITY INSPECTION.
-- PRECONDITION: Supabase Dashboard project ID in URL MUST be
-- msvdxyicostwztisvbvl. Do not run in similarly named lscw... project.
-- Does not inspect customer rows, passwords or payment evidence.
-- No CREATE/ALTER/DROP/INSERT/UPDATE/DELETE.
BEGIN TRANSACTION READ ONLY;

-- 1. RLS coverage for all exposed public tables and partitioned tables.
SELECT n.nspname AS schema_name,c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,c.relforcerowsecurity AS force_rls,
       CASE WHEN c.relrowsecurity THEN 'REVIEW_POLICIES' ELSE 'CRITICAL_RLS_DISABLED' END AS audit_status
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p')
ORDER BY audit_status,table_name;

-- 2. Existing RLS policy metadata. Examine permissive policies, overlaps and ownership.
SELECT schemaname,tablename,policyname,permissive,roles,cmd,
       qual AS using_expression,with_check AS with_check_expression
FROM pg_policies
WHERE schemaname='public'
ORDER BY tablename,policyname;

-- 3. SECURITY DEFINER privileges on transaction-sensitive RPCs.
-- Review each exposed member_*, owner_*, technician_* and staff_* entry.
SELECT n.nspname AS schema_name,p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS argument_signature,
       p.prosecdef AS security_definer,
       pg_get_userbyid(p.proowner) AS function_owner,
       pg_get_function_result(p.oid) AS return_type,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_can_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_can_execute,
       COALESCE(array_to_string(p.proconfig,','),'') AS function_settings
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname IN ('public','api')
  AND p.proname ~ '^(member|owner|technician|staff|booking|voucher|point|payment)_'
ORDER BY p.prosecdef DESC,n.nspname,p.proname;

-- 4. Views that do not explicitly use security_invoker. Review access and grants.
SELECT n.nspname AS schema_name,c.relname AS view_name,
       COALESCE(array_to_string(c.reloptions,','),'') AS view_options
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind='v'
  AND NOT COALESCE('security_invoker=true'=ANY(c.reloptions),false)
ORDER BY c.relname;

-- 5. Storage bucket visibility, important for private payment proofs.
SELECT id AS bucket_id,name AS bucket_name,public AS is_public
FROM storage.buckets
ORDER BY id;

-- 6. Storage object RLS policy metadata; no customer file paths or objects read.
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies
WHERE schemaname='storage' AND tablename='objects'
ORDER BY policyname;

ROLLBACK;

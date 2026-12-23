-- Audit agregat tiga portal Starpoint — READ ONLY.
-- Hanya dijalankan pada Supabase project msvdxyicostwztisvbvl.
SELECT
 (SELECT count(*) FROM public.bookings) AS bookings,
 (SELECT count(*) FROM public.bookings WHERE is_home_service) AS home_service_bookings,
 (SELECT count(*) FROM public.bookings WHERE is_home_service AND
   (home_service_address IS NULL OR home_service_maps_url IS NULL)) AS incomplete_home_locations,
 (SELECT count(*) FROM (SELECT booking_id FROM public.service_transactions
   WHERE booking_id IS NOT NULL GROUP BY booking_id HAVING count(*)>1) d) AS duplicate_transactions_per_booking,
 (SELECT count(*) FROM public.service_transactions
   WHERE final_total<0 OR amount_paid<0 OR amount_paid>final_total) AS invalid_financial_totals,
 (SELECT count(*) FROM public.bookings WHERE voucher_id IS NOT NULL AND points_reserved>0) AS stacked_voucher_points,
 (SELECT count(*) FROM private.spg_push_subscriptions) AS subscribed_devices,
 (SELECT count(*) FROM private.spg_push_queue WHERE sent_at IS NULL) AS pending_push,
 (SELECT count(*) FROM private.spg_push_queue WHERE sent_at IS NOT NULL) AS delivered_push;
-- Privileged function grant audit, metadata only:
SELECT p.proname,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_can_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS signed_in_can_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS server_can_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname LIKE 'spg_push_%'
ORDER BY p.proname;

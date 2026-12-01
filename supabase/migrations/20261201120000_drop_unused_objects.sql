-- Drop database objects that nothing calls any more, and the table privileges the API
-- never needs.
--
-- Unused since access moved to entitlement_grants, AI limits to ai_usage /
-- consume_ai_quota, and the landing page, its demo, web payments and web push were
-- removed from the app. No CASCADE: if anything unexpected still depends on one of
-- these objects, the migration fails instead of dropping it silently.

DROP FUNCTION IF EXISTS public.admin_funnel_metrics(integer);
DROP FUNCTION IF EXISTS public.demo_rate_check(text, integer, integer);
DROP FUNCTION IF EXISTS public.consume_ai_session(integer);
DROP FUNCTION IF EXISTS public.consume_ai_generation(integer);

-- Callable wrappers kept only for the two functions above; policies and the remaining
-- functions use the helpers in schema private.
DROP FUNCTION IF EXISTS public.is_companion(uuid);
DROP FUNCTION IF EXISTS public.shares_group_with(uuid, uuid);

DROP TABLE IF EXISTS public.entitlements;
DROP TABLE IF EXISTS public.landing_events;
DROP TABLE IF EXISTS public.demo_rate_limits;
DROP TABLE IF EXISTS public.push_subscriptions;
DROP TABLE IF EXISTS public.notification_logs;
DROP TABLE IF EXISTS public.ai_usage_daily;
DROP TABLE IF EXISTS public.ai_aux_usage_daily;

-- PostgREST never truncates, references or creates triggers on behalf of a client.
-- SELECT / INSERT / UPDATE / DELETE grants and default privileges stay as they are;
-- row level security decides what those can reach.
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

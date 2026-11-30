-- S10: the caller chose the IP and the limit; only the server (service role) may call it.
REVOKE EXECUTE ON FUNCTION public.demo_rate_check(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.demo_rate_check(text, integer, integer) TO service_role;

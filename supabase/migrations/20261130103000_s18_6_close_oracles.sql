-- S18.6: no anonymous membership/subscription oracle; a signed-in user may ask only about
-- themselves. Definer callers (consume_ai_*) pass auth.uid(), the service role is unrestricted.
CREATE OR REPLACE FUNCTION public.is_companion(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT (_user_id = auth.uid() OR auth.role() = 'service_role')
     AND private.is_companion(_user_id);
$$;

CREATE OR REPLACE FUNCTION public.shares_group_with(_a uuid, _b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT _a IS NOT NULL AND _b IS NOT NULL
     AND (auth.uid() IN (_a, _b) OR auth.role() = 'service_role')
     AND EXISTS (
       SELECT 1 FROM public.group_members m1
       JOIN public.group_members m2 ON m1.group_id = m2.group_id
       WHERE m1.user_id = _a AND m2.user_id = _b
     );
$$;

REVOKE EXECUTE ON FUNCTION public.is_companion(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.shares_group_with(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_companion(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.shares_group_with(uuid, uuid) TO authenticated, service_role;

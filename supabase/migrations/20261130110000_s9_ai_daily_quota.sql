-- S9: one daily counter per user and AI feature kind, for every tier. Only the Edge
-- Functions (service role) count; users may read their own counters.
CREATE TABLE public.ai_usage (
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  usage_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('ask', 'generate', 'embed', 'flag')),
  count integer NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (user_id, usage_date, kind)
);

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ai_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.ai_usage TO authenticated;
GRANT ALL ON public.ai_usage TO service_role;

CREATE POLICY "read own ai usage" ON public.ai_usage
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Count one use of `_kind` for `_user_id` today (UTC) if it stays within the limit of
-- the user's tier. The limits are passed in by the caller (the Edge Functions keep
-- them in one place); the tier is decided here.
CREATE FUNCTION public.consume_ai_quota(
  _user_id uuid,
  _kind text,
  _free_limit integer,
  _companion_limit integer
)
RETURNS TABLE (allowed boolean, used integer, day_limit integer, companion boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'utc')::date;
  v_companion boolean;
  v_limit integer;
  v_used integer;
BEGIN
  IF _user_id IS NULL OR _kind IS NULL OR _free_limit IS NULL OR _companion_limit IS NULL
     OR _free_limit < 0 OR _companion_limit < 0 THEN
    RAISE EXCEPTION 'consume_ai_quota: invalid arguments';
  END IF;

  v_companion := private.is_companion(_user_id);
  v_limit := CASE WHEN v_companion THEN _companion_limit ELSE _free_limit END;

  IF v_limit > 0 THEN
    INSERT INTO public.ai_usage AS u (user_id, usage_date, kind, count)
    VALUES (_user_id, v_today, _kind, 1)
    ON CONFLICT (user_id, usage_date, kind)
      DO UPDATE SET count = u.count + 1
      WHERE u.count < v_limit
    RETURNING u.count INTO v_used;
  END IF;

  IF v_used IS NOT NULL THEN
    RETURN QUERY SELECT true, v_used, v_limit, v_companion;
    RETURN;
  END IF;

  SELECT u.count INTO v_used
  FROM public.ai_usage u
  WHERE u.user_id = _user_id AND u.usage_date = v_today AND u.kind = _kind;
  RETURN QUERY SELECT false, COALESCE(v_used, 0), v_limit, v_companion;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.consume_ai_quota(uuid, text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota(uuid, text, integer, integer) TO service_role;

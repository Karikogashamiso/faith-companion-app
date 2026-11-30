-- S12: posts go through a definer RPC that sets author, name and counter; clients can no
-- longer insert directly or read author_id (column grants: RLS cannot hide a column).
CREATE OR REPLACE FUNCTION public.post_global_prayer(_body text, _anonymous boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_body text := btrim(_body);
  v_name text;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF v_body IS NULL OR v_body = '' OR char_length(v_body) > 600 THEN
    RAISE EXCEPTION 'invalid_body';
  END IF;
  IF coalesce(_anonymous, false) THEN
    v_name := 'Anonymous';
  ELSE
    SELECT left(nullif(btrim(display_name), ''), 60) INTO v_name
      FROM public.profiles WHERE id = v_uid;
    v_name := coalesce(v_name, 'Friend');
  END IF;
  INSERT INTO public.global_prayers (author_id, author_name, body)
    VALUES (v_uid, v_name, v_body)
    RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.post_global_prayer(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.post_global_prayer(text, boolean) TO authenticated, service_role;

DROP POLICY IF EXISTS "post own prayer" ON public.global_prayers;
REVOKE ALL ON public.global_prayers FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, author_name, body, prayed_count, status, created_at) ON public.global_prayers TO authenticated;
GRANT DELETE ON public.global_prayers TO authenticated;

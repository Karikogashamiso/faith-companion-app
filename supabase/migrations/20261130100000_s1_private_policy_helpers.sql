-- S1: policies call these helpers, so the querying role needs EXECUTE. They live in a
-- schema PostgREST does not expose, which keeps them out of the public RPC surface.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION private.is_group_member(_group_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members WHERE group_id = _group_id AND user_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION private.can_access_request(_request_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.prayer_requests pr
    WHERE pr.id = _request_id AND private.is_group_member(pr.group_id, _user_id)
  )
$$;

REVOKE ALL ON FUNCTION private.has_role(uuid, public.app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_group_member(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.can_access_request(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_group_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_access_request(uuid, uuid) TO authenticated, service_role;

-- Repoint every policy that called the revoked public helpers.
ALTER POLICY "admins read all roles" ON public.user_roles
  USING (private.has_role(auth.uid(), 'admin'));
ALTER POLICY "admins write versions" ON public.bible_versions
  USING (private.has_role(auth.uid(), 'admin')) WITH CHECK (private.has_role(auth.uid(), 'admin'));
ALTER POLICY "admins write verses" ON public.verses
  USING (private.has_role(auth.uid(), 'admin')) WITH CHECK (private.has_role(auth.uid(), 'admin'));
ALTER POLICY "admins write plans" ON public.reading_plans
  USING (private.has_role(auth.uid(), 'admin')) WITH CHECK (private.has_role(auth.uid(), 'admin'));
ALTER POLICY "admins write plan_days" ON public.plan_days
  USING (private.has_role(auth.uid(), 'admin')) WITH CHECK (private.has_role(auth.uid(), 'admin'));
ALTER POLICY "admins write churches" ON public.churches
  USING (private.has_role(auth.uid(), 'admin')) WITH CHECK (private.has_role(auth.uid(), 'admin'));
ALTER POLICY "signed in see verified churches" ON public.churches
  USING (verified = true OR private.has_role(auth.uid(), 'admin'));
ALTER POLICY "admins manage audio catalog" ON public.audio_tracks
  USING (private.has_role(auth.uid(), 'admin')) WITH CHECK (private.has_role(auth.uid(), 'admin'));
ALTER POLICY "staff read all flags" ON public.flagged_answers
  USING (private.has_role(auth.uid(), 'admin') OR private.has_role(auth.uid(), 'moderator'));
ALTER POLICY "staff resolve flags" ON public.flagged_answers
  USING (private.has_role(auth.uid(), 'admin') OR private.has_role(auth.uid(), 'moderator'))
  WITH CHECK (private.has_role(auth.uid(), 'admin') OR private.has_role(auth.uid(), 'moderator'));

ALTER POLICY "lookup group by join_code or membership" ON public.groups
  USING (private.is_group_member(id, auth.uid()) OR owner_id = auth.uid());
ALTER POLICY "members read group roster" ON public.group_members
  USING (private.is_group_member(group_id, auth.uid()));
ALTER POLICY "members read prayer requests" ON public.prayer_requests
  USING (private.is_group_member(group_id, auth.uid()));
ALTER POLICY "members create prayer requests" ON public.prayer_requests
  WITH CHECK (author_id = auth.uid() AND private.is_group_member(group_id, auth.uid()));
ALTER POLICY "members read responses" ON public.prayer_responses
  USING (private.can_access_request(request_id, auth.uid()));
ALTER POLICY "members create responses" ON public.prayer_responses
  WITH CHECK (responder_id = auth.uid() AND private.can_access_request(request_id, auth.uid()));

ALTER POLICY "admins upload audio" ON storage.objects
  WITH CHECK (bucket_id = 'audio' AND private.has_role(auth.uid(), 'admin'));
ALTER POLICY "admins update audio" ON storage.objects
  USING (bucket_id = 'audio' AND private.has_role(auth.uid(), 'admin'))
  WITH CHECK (bucket_id = 'audio' AND private.has_role(auth.uid(), 'admin'));
ALTER POLICY "admins delete audio" ON storage.objects
  USING (bucket_id = 'audio' AND private.has_role(auth.uid(), 'admin'));

-- Definer functions that used the old helpers.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT private.has_role(auth.uid(), 'admin');
$$;

CREATE OR REPLACE FUNCTION public.admin_funnel_metrics(_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_since timestamptz := now() - make_interval(days => GREATEST(_days, 1));
  v_result jsonb;
BEGIN
  IF NOT private.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'forbidden: admin role required';
  END IF;

  SELECT jsonb_build_object(
    'days', GREATEST(_days, 1),
    'views',          count(DISTINCT anon_id) FILTER (WHERE event = 'landing_view'),
    'cta_clickers',   count(DISTINCT anon_id) FILTER (WHERE event = 'cta_click'),
    'demo_users',     count(DISTINCT anon_id) FILTER (WHERE event = 'demo_ask'),
    'store_clickers', count(DISTINCT anon_id) FILTER (WHERE event = 'store_badge_click'),
    'cta_by_location', (
      SELECT COALESCE(jsonb_object_agg(loc, c), '{}'::jsonb)
      FROM (
        SELECT COALESCE(props->>'location', 'unknown') AS loc,
               count(DISTINCT anon_id) AS c
        FROM public.landing_events
        WHERE event = 'cta_click' AND created_at > v_since
        GROUP BY 1
      ) s
    )
  )
  INTO v_result
  FROM public.landing_events
  WHERE created_at > v_since;

  v_result := COALESCE(v_result, '{}'::jsonb) || jsonb_build_object(
    'signups', (
      SELECT count(DISTINCT props->>'anon_id')
      FROM public.analytics_events
      WHERE event = 'landing_conversion' AND created_at > v_since
    ),
    'paywall_views', (
      SELECT count(*)
      FROM public.analytics_events
      WHERE event = 'paywall_viewed' AND created_at > v_since
    )
  );

  RETURN v_result;
END;
$function$

;

-- Nothing references the public copies any more; without CASCADE this fails if something still does.
DROP FUNCTION public.can_access_request(uuid, uuid);
DROP FUNCTION public.is_group_member(uuid, uuid);
DROP FUNCTION public.has_role(uuid, public.app_role);

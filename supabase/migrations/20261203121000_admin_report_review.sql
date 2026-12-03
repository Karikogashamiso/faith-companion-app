-- The admin review list of reported content and the two decisions on an item.

CREATE OR REPLACE FUNCTION private.content_exists(_kind public.reportable_kind, _item_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT CASE _kind
    WHEN 'wall_post' THEN EXISTS (SELECT 1 FROM public.global_prayers WHERE id = _item_id)
    WHEN 'group_request' THEN EXISTS (SELECT 1 FROM public.prayer_requests WHERE id = _item_id)
    WHEN 'group_response' THEN EXISTS (SELECT 1 FROM public.prayer_responses WHERE id = _item_id)
  END
$$;
REVOKE ALL ON FUNCTION private.content_exists(public.reportable_kind, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.content_exists(public.reportable_kind, uuid) TO service_role;

-- Items with open reports, most reported first.
CREATE OR REPLACE FUNCTION public.admin_list_reports()
RETURNS TABLE (
  kind public.reportable_kind,
  item_id uuid,
  body text,
  author_name text,
  shown_where text,
  report_count integer,
  reports jsonb,
  first_reported_at timestamptz,
  last_reported_at timestamptz,
  hidden_for_everyone boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
  IF NOT private.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'forbidden: admin role required';
  END IF;

  RETURN QUERY
  WITH open_reports AS (
    SELECT r.kind, r.item_id,
           count(*)::integer AS report_count,
           jsonb_agg(
             jsonb_build_object('reason', r.reason, 'note', r.note, 'created_at', r.created_at)
             ORDER BY r.created_at
           ) AS reports,
           min(r.created_at) AS first_reported_at,
           max(r.created_at) AS last_reported_at
    FROM public.content_reports r
    WHERE r.resolution IS NULL
    GROUP BY r.kind, r.item_id
  ),
  items AS (
    SELECT 'wall_post'::public.reportable_kind AS kind, g.id AS item_id, g.body,
           g.author_name, 'Prayer Wall'::text AS shown_where
    FROM public.global_prayers g
    WHERE g.id IN (SELECT o.item_id FROM open_reports o WHERE o.kind = 'wall_post')
    UNION ALL
    SELECT 'group_request', pr.id,
           pr.body || coalesce(E'\n\nTestimony: ' || pr.testimony, ''),
           coalesce(nullif(btrim(p.display_name), ''), 'Member'), grp.name
    FROM public.prayer_requests pr
    JOIN public.groups grp ON grp.id = pr.group_id
    LEFT JOIN public.profiles p ON p.id = pr.author_id
    WHERE pr.id IN (SELECT o.item_id FROM open_reports o WHERE o.kind = 'group_request')
    UNION ALL
    SELECT 'group_response', rs.id, coalesce(rs.note, ''),
           coalesce(nullif(btrim(p.display_name), ''), 'Member'), grp.name
    FROM public.prayer_responses rs
    JOIN public.prayer_requests pr ON pr.id = rs.request_id
    JOIN public.groups grp ON grp.id = pr.group_id
    LEFT JOIN public.profiles p ON p.id = rs.responder_id
    WHERE rs.id IN (SELECT o.item_id FROM open_reports o WHERE o.kind = 'group_response')
  )
  SELECT o.kind, o.item_id, i.body, i.author_name, i.shown_where, o.report_count, o.reports,
         o.first_reported_at, o.last_reported_at,
         o.report_count >= private.report_hide_threshold()
  FROM open_reports o
  JOIN items i ON i.kind = o.kind AND i.item_id = o.item_id
  ORDER BY o.report_count DESC, o.last_reported_at DESC
  LIMIT 200;
END;
$$;

-- 'removed': gone for everyone except admins (the row is kept). 'kept': the open reports
-- are closed and the item is visible again, except to its reporters and to users who
-- blocked its author. Returns the number of reports closed.
CREATE OR REPLACE FUNCTION public.admin_resolve_reports(
  _kind public.reportable_kind,
  _item_id uuid,
  _resolution public.report_resolution
)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_closed integer;
BEGIN
  IF NOT private.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'forbidden: admin role required';
  END IF;
  IF _kind IS NULL OR _item_id IS NULL OR _resolution IS NULL THEN
    RAISE EXCEPTION 'invalid_decision';
  END IF;

  IF _resolution = 'removed' THEN
    IF private.content_exists(_kind, _item_id) IS NOT TRUE THEN
      RAISE EXCEPTION 'not_found';
    END IF;
    INSERT INTO public.content_removals (kind, item_id, removed_by)
      VALUES (_kind, _item_id, v_uid)
      ON CONFLICT (kind, item_id) DO NOTHING;
    IF _kind = 'wall_post' THEN
      UPDATE public.global_prayers SET status = 'removed' WHERE id = _item_id;
    END IF;
  END IF;

  UPDATE public.content_reports
    SET resolution = _resolution, resolved_by = v_uid, resolved_at = now()
    WHERE kind = _kind AND item_id = _item_id AND resolution IS NULL;
  GET DIAGNOSTICS v_closed = ROW_COUNT;
  RETURN v_closed;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_list_reports() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_resolve_reports(public.reportable_kind, uuid, public.report_resolution)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_reports() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_resolve_reports(public.reportable_kind, uuid, public.report_resolution)
  TO authenticated, service_role;

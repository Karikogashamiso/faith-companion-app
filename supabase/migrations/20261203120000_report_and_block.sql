-- Reports of user content (Prayer Wall posts, group prayer requests, group responses) and
-- blocks between users. Clients reach both only through the functions below: they cannot
-- read anyone's reports or blocks directly, and a block never hands the blocker an author id.
--
-- Who sees an item (private.can_see_content, used by the read policies):
--   removed by an admin          -> admins only
--   the author                   -> always
--   reported by the viewer       -> not the viewer
--   author blocked by the viewer -> not the viewer
--   open reports >= threshold    -> the author and admins only, until an admin reviews it

CREATE TYPE public.reportable_kind AS ENUM ('wall_post', 'group_request', 'group_response');
CREATE TYPE public.report_reason AS ENUM ('spam', 'harassment', 'sexual_or_violent', 'other');
CREATE TYPE public.report_resolution AS ENUM ('removed', 'kept');

CREATE TABLE public.content_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind public.reportable_kind NOT NULL,
  item_id uuid NOT NULL,
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason public.report_reason NOT NULL,
  note text CHECK (note IS NULL OR char_length(note) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Set when an admin reviews the item; the row stays so the decision can be audited.
  resolution public.report_resolution,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  UNIQUE (kind, item_id, reporter_id),
  CHECK ((resolution IS NULL) = (resolved_at IS NULL))
);
CREATE INDEX content_reports_open_idx ON public.content_reports (kind, item_id)
  WHERE resolution IS NULL;
CREATE INDEX content_reports_reporter_idx ON public.content_reports (reporter_id);

COMMENT ON TABLE public.content_reports IS
  'One report per user per item. Written through report_content, reviewed through admin_resolve_reports.';

-- Kept apart from the reports so a removal survives reporters deleting their accounts.
CREATE TABLE public.content_removals (
  kind public.reportable_kind NOT NULL,
  item_id uuid NOT NULL,
  removed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  removed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, item_id)
);

COMMENT ON TABLE public.content_removals IS
  'Items an admin removed. The item rows are kept; only admins can still read them.';

CREATE TABLE public.user_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- What the blocker saw on the item when blocking, so the list never names an anonymous author.
  shown_name text NOT NULL CHECK (char_length(shown_name) BETWEEN 1 AND 80),
  shown_where text NOT NULL CHECK (char_length(shown_where) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX user_blocks_blocked_idx ON public.user_blocks (blocked_id);

COMMENT ON TABLE public.user_blocks IS
  'One-directional: the blocker stops seeing the blocked user''s content. Read through list_my_blocks.';

ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_removals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.content_reports, public.content_removals, public.user_blocks
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.content_reports, public.content_removals, public.user_blocks TO service_role;

-- The number of different users whose open reports hide an item for everyone.
CREATE OR REPLACE FUNCTION private.report_hide_threshold()
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT 3
$$;

CREATE OR REPLACE FUNCTION private.can_see_content(
  _kind public.reportable_kind, _item_id uuid, _author_id uuid, _user_id uuid
)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE
    WHEN _user_id IS NULL THEN false
    WHEN EXISTS (
      SELECT 1 FROM public.content_removals r WHERE r.kind = _kind AND r.item_id = _item_id
    ) THEN private.has_role(_user_id, 'admin')
    WHEN _author_id = _user_id THEN true
    WHEN EXISTS (
      SELECT 1 FROM public.content_reports r
      WHERE r.kind = _kind AND r.item_id = _item_id AND r.reporter_id = _user_id
    ) THEN false
    WHEN EXISTS (
      SELECT 1 FROM public.user_blocks b WHERE b.blocker_id = _user_id AND b.blocked_id = _author_id
    ) THEN false
    WHEN (
      SELECT count(*) FROM public.content_reports r
      WHERE r.kind = _kind AND r.item_id = _item_id AND r.resolution IS NULL
    ) >= private.report_hide_threshold() THEN private.has_role(_user_id, 'admin')
    ELSE true
  END
$$;

-- The author of an item the user may act on (report or block), or NULL. "May act on" is
-- the same access the read policies give, plus, with _or_reported, an item the user
-- already reported (it is hidden for them, but they may still block its author).
CREATE OR REPLACE FUNCTION private.actionable_content_author(
  _kind public.reportable_kind, _item_id uuid, _user_id uuid, _or_reported boolean
)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_author uuid;
BEGIN
  IF _user_id IS NULL OR _item_id IS NULL THEN RETURN NULL; END IF;

  IF _kind = 'wall_post' THEN
    SELECT g.author_id INTO v_author FROM public.global_prayers g
      WHERE g.id = _item_id AND g.status = 'open';
  ELSIF _kind = 'group_request' THEN
    SELECT pr.author_id INTO v_author FROM public.prayer_requests pr
      WHERE pr.id = _item_id AND private.is_group_member(pr.group_id, _user_id);
  ELSIF _kind = 'group_response' THEN
    SELECT r.responder_id INTO v_author FROM public.prayer_responses r
      WHERE r.id = _item_id AND private.can_access_request(r.request_id, _user_id);
  END IF;

  IF v_author IS NULL THEN RETURN NULL; END IF;
  IF private.can_see_content(_kind, _item_id, v_author, _user_id) THEN RETURN v_author; END IF;
  IF _or_reported
     AND NOT EXISTS (
       SELECT 1 FROM public.content_removals r WHERE r.kind = _kind AND r.item_id = _item_id
     )
     AND EXISTS (
       SELECT 1 FROM public.content_reports r
       WHERE r.kind = _kind AND r.item_id = _item_id AND r.reporter_id = _user_id
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.user_blocks b WHERE b.blocker_id = _user_id AND b.blocked_id = v_author
     ) THEN
    RETURN v_author;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.report_hide_threshold() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.can_see_content(public.reportable_kind, uuid, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.actionable_content_author(public.reportable_kind, uuid, uuid, boolean)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.report_hide_threshold() TO service_role;
GRANT EXECUTE ON FUNCTION private.can_see_content(public.reportable_kind, uuid, uuid, uuid)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.actionable_content_author(public.reportable_kind, uuid, uuid, boolean)
  TO service_role;

-- Read policies: the existing access rule and the moderation rule above.
ALTER POLICY "read open prayers" ON public.global_prayers
  USING (
    (status = 'open' OR private.has_role(auth.uid(), 'admin'))
    AND private.can_see_content('wall_post', id, author_id, auth.uid())
  );
ALTER POLICY "members read prayer requests" ON public.prayer_requests
  USING (
    private.is_group_member(group_id, auth.uid())
    AND private.can_see_content('group_request', id, author_id, auth.uid())
  );
ALTER POLICY "members read responses" ON public.prayer_responses
  USING (
    private.can_access_request(request_id, auth.uid())
    AND private.can_see_content('group_response', id, responder_id, auth.uid())
  );

-- Authors edit only what the app edits; ids, groups and authors stay fixed, so a report
-- keeps pointing at the item it was made on.
REVOKE UPDATE ON public.prayer_requests FROM anon, authenticated;
GRANT UPDATE (body, status, testimony, answered_at) ON public.prayer_requests TO authenticated;
REVOKE UPDATE ON public.prayer_responses FROM anon, authenticated;
GRANT UPDATE (note, prayed) ON public.prayer_responses TO authenticated;

-- When an item is deleted (by its author, or with its group or account), its reports go too.
CREATE OR REPLACE FUNCTION private.forget_content_moderation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_kind public.reportable_kind := TG_ARGV[0]::public.reportable_kind;
BEGIN
  DELETE FROM public.content_reports WHERE kind = v_kind AND item_id = OLD.id;
  DELETE FROM public.content_removals WHERE kind = v_kind AND item_id = OLD.id;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION private.forget_content_moderation() FROM PUBLIC;

CREATE TRIGGER global_prayers_forget_moderation AFTER DELETE ON public.global_prayers
  FOR EACH ROW EXECUTE FUNCTION private.forget_content_moderation('wall_post');
CREATE TRIGGER prayer_requests_forget_moderation AFTER DELETE ON public.prayer_requests
  FOR EACH ROW EXECUTE FUNCTION private.forget_content_moderation('group_request');
CREATE TRIGGER prayer_responses_forget_moderation AFTER DELETE ON public.prayer_responses
  FOR EACH ROW EXECUTE FUNCTION private.forget_content_moderation('group_response');

-- One report per user per item; reporting the same item again succeeds without a new row.
CREATE OR REPLACE FUNCTION public.report_content(
  _kind public.reportable_kind,
  _item_id uuid,
  _reason public.report_reason,
  _note text DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_note text := nullif(btrim(_note), '');
  v_author uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF _kind IS NULL OR _reason IS NULL THEN RAISE EXCEPTION 'invalid_report'; END IF;
  IF char_length(v_note) > 300 THEN RAISE EXCEPTION 'invalid_note'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.content_reports
    WHERE kind = _kind AND item_id = _item_id AND reporter_id = v_uid
  ) THEN
    RETURN;
  END IF;

  v_author := private.actionable_content_author(_kind, _item_id, v_uid, false);
  IF v_author IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  IF v_author = v_uid THEN RAISE EXCEPTION 'own_content'; END IF;

  INSERT INTO public.content_reports (kind, item_id, reporter_id, reason, note)
    VALUES (_kind, _item_id, v_uid, _reason, v_note)
    ON CONFLICT (kind, item_id, reporter_id) DO NOTHING;
END;
$$;

-- Blocks the author of an item; the server finds the author, the caller never learns who it is.
CREATE OR REPLACE FUNCTION public.block_author(_kind public.reportable_kind, _item_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_author uuid;
  v_name text;
  v_where text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF _kind IS NULL THEN RAISE EXCEPTION 'invalid_report'; END IF;

  v_author := private.actionable_content_author(_kind, _item_id, v_uid, true);
  IF v_author IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  IF v_author = v_uid THEN RAISE EXCEPTION 'own_content'; END IF;

  -- The name the app shows on the item. Group screens cannot read other members'
  -- profiles, so they show every other member as "Member".
  IF _kind = 'wall_post' THEN
    SELECT author_name, 'Prayer Wall' INTO v_name, v_where
      FROM public.global_prayers WHERE id = _item_id;
  ELSIF _kind = 'group_request' THEN
    SELECT 'Member', g.name INTO v_name, v_where
      FROM public.prayer_requests pr JOIN public.groups g ON g.id = pr.group_id
      WHERE pr.id = _item_id;
  ELSE
    SELECT 'Member', g.name INTO v_name, v_where
      FROM public.prayer_responses r
      JOIN public.prayer_requests pr ON pr.id = r.request_id
      JOIN public.groups g ON g.id = pr.group_id
      WHERE r.id = _item_id;
  END IF;

  INSERT INTO public.user_blocks (blocker_id, blocked_id, shown_name, shown_where)
    VALUES (
      v_uid,
      v_author,
      left(coalesce(nullif(btrim(v_name), ''), 'Member'), 80),
      left(coalesce(nullif(btrim(v_where), ''), 'Group'), 120)
    )
    ON CONFLICT (blocker_id, blocked_id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_my_blocks()
RETURNS TABLE (id uuid, shown_name text, shown_where text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT b.id, b.shown_name, b.shown_where, b.created_at
  FROM public.user_blocks b
  WHERE b.blocker_id = auth.uid()
  ORDER BY b.created_at DESC
$$;

CREATE OR REPLACE FUNCTION public.unblock(_block_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  DELETE FROM public.user_blocks WHERE id = _block_id AND blocker_id = auth.uid();
END;
$$;

-- The caller's own open Prayer Wall posts, so the app leaves the report menu off them
-- without receiving author ids.
CREATE OR REPLACE FUNCTION public.my_wall_post_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT id FROM public.global_prayers WHERE author_id = auth.uid() AND status = 'open'
$$;

-- "I prayed" only on posts the caller can see.
CREATE OR REPLACE FUNCTION public.pray_for_global(_prayer_id uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_new boolean;
  v_count int;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.global_prayers g
    WHERE g.id = _prayer_id AND g.status = 'open'
      AND private.can_see_content('wall_post', g.id, g.author_id, v_uid)
  ) THEN
    RAISE EXCEPTION 'not_found';
  END IF;

  INSERT INTO public.global_prayer_prayed (prayer_id, user_id)
    VALUES (_prayer_id, v_uid)
    ON CONFLICT (prayer_id, user_id) DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;

  IF v_new THEN
    UPDATE public.global_prayers
      SET prayed_count = prayed_count + 1
      WHERE id = _prayer_id
      RETURNING prayed_count INTO v_count;
  ELSE
    SELECT prayed_count INTO v_count FROM public.global_prayers WHERE id = _prayer_id;
  END IF;

  RETURN COALESCE(v_count, 0);
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.report_content(public.reportable_kind, uuid, public.report_reason, text)
  FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.block_author(public.reportable_kind, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.list_my_blocks() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.unblock(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_wall_post_ids() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.pray_for_global(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_content(public.reportable_kind, uuid, public.report_reason, text)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.block_author(public.reportable_kind, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_my_blocks() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.unblock(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_wall_post_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pray_for_global(uuid) TO authenticated, service_role;

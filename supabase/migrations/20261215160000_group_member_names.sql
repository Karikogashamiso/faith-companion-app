-- Members of a group see each other's names. Names are read through list_group_people only:
-- the policies on public.profiles stay as they are, so a profile row is still private.

-- 1. A name comes from the person or from their sign-in provider, never from the email.
-- Other people now see it, and the part before the "@" gives most of the address away.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  meta jsonb := coalesce(NEW.raw_user_meta_data, '{}'::jsonb);
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    coalesce(
      nullif(btrim(meta->>'display_name'), ''),
      nullif(btrim(meta->>'full_name'), ''),
      nullif(btrim(meta->>'name'), '')
    )
  );
  RETURN NEW;
END;
$$;

-- 2. Take back the names the old version of handle_new_user made from an email. A name that
-- is also in the metadata came from the person or the provider and stays. Any other name in
-- the metadata was saved after the profile was made, as with Apple, so it proves nothing.
-- Someone who typed exactly this in Settings cannot be told apart and loses it.
UPDATE public.profiles p
SET display_name = NULL
FROM auth.users u
WHERE u.id = p.id
  AND p.display_name = split_part(u.email, '@', 1)
  AND coalesce(
    nullif(btrim(u.raw_user_meta_data->>'display_name'), ''),
    nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data->>'name'), '')
  ) IS DISTINCT FROM p.display_name;

-- 3. The name as other people see it, or NULL. Same rule as in post_global_prayer.
CREATE OR REPLACE FUNCTION private.shown_name(_display_name text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT left(nullif(btrim(_display_name), ''), 60)
$$;
REVOKE ALL ON FUNCTION private.shown_name(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.shown_name(text) TO service_role;

-- The people a member meets in a group: its current members, and those who left while a
-- request or a response of theirs is still visible to the caller. Who sees a post is decided
-- by the same rule as in the read policies, so a hidden or removed post never names anyone.
-- A caller who is not a member gets no rows, the same as for a group that does not exist.
CREATE OR REPLACE FUNCTION public.list_group_people(_group_id uuid)
RETURNS TABLE (user_id uuid, display_name text, share_progress boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH people AS (
    SELECT m.user_id AS id, true AS is_member
    FROM public.group_members m
    WHERE m.group_id = _group_id
    UNION ALL
    SELECT pr.author_id, false
    FROM public.prayer_requests pr
    WHERE pr.group_id = _group_id
      AND private.can_see_content('group_request', pr.id, pr.author_id, auth.uid())
    UNION ALL
    SELECT r.responder_id, false
    FROM public.prayer_responses r
    JOIN public.prayer_requests pr ON pr.id = r.request_id
    WHERE pr.group_id = _group_id
      AND private.can_see_content('group_response', r.id, r.responder_id, auth.uid())
  )
  SELECT p.id, private.shown_name(p.display_name), p.share_progress AND bool_or(people.is_member)
  FROM people
  JOIN public.profiles p ON p.id = people.id
  WHERE private.is_group_member(_group_id, auth.uid())
  GROUP BY p.id
$$;
REVOKE EXECUTE ON FUNCTION public.list_group_people(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_group_people(uuid) TO authenticated, service_role;

-- 4. A block made in a group keeps the name the group screens show. The Prayer Wall branch
-- is unchanged: it keeps the name on the post, so an anonymous author is never named.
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

  -- The name the app shows on the item; the group screens take it from list_group_people.
  IF _kind = 'wall_post' THEN
    SELECT author_name, 'Prayer Wall' INTO v_name, v_where
      FROM public.global_prayers WHERE id = _item_id;
  ELSE
    SELECT private.shown_name(p.display_name) INTO v_name
      FROM public.profiles p WHERE p.id = v_author;
    IF _kind = 'group_request' THEN
      SELECT g.name INTO v_where
        FROM public.prayer_requests pr JOIN public.groups g ON g.id = pr.group_id
        WHERE pr.id = _item_id;
    ELSE
      SELECT g.name INTO v_where
        FROM public.prayer_responses r
        JOIN public.prayer_requests pr ON pr.id = r.request_id
        JOIN public.groups g ON g.id = pr.group_id
        WHERE r.id = _item_id;
    END IF;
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

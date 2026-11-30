-- S13: join codes come from the database CSPRNG (10 symbols x 5 bits = 50 bits, was 6 symbols
-- from Math.random in the client), clients cannot choose or change them, and failed join
-- attempts are rate-limited per user.

CREATE OR REPLACE FUNCTION private.generate_join_code()
RETURNS text LANGUAGE plpgsql VOLATILE SET search_path = ''
AS $$
DECLARE
  c_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 32 symbols: byte % 32 has no bias
  v_bytes bytea := extensions.gen_random_bytes(10);
  v_code text := '';
BEGIN
  FOR i IN 0..9 LOOP
    v_code := v_code || substr(c_alphabet, get_byte(v_bytes, i) % 32 + 1, 1);
  END LOOP;
  RETURN v_code;
END;
$$;
REVOKE ALL ON FUNCTION private.generate_join_code() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.generate_join_code() TO authenticated, service_role;

-- Old codes were guessable: rotate them. Members already in a group are unaffected.
UPDATE public.groups SET join_code = private.generate_join_code();

ALTER TABLE public.groups ALTER COLUMN join_code SET DEFAULT private.generate_join_code();

-- Definer so the uniqueness check sees groups the creator cannot read.
CREATE OR REPLACE FUNCTION private.groups_set_join_code()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  LOOP
    NEW.join_code := private.generate_join_code();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.groups WHERE join_code = NEW.join_code);
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.groups_set_join_code() FROM PUBLIC;

CREATE OR REPLACE FUNCTION private.groups_keep_join_code()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    NEW.join_code := OLD.join_code;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.groups_keep_join_code() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.groups_keep_join_code() TO authenticated;

CREATE TRIGGER groups_set_join_code BEFORE INSERT ON public.groups
  FOR EACH ROW EXECUTE FUNCTION private.groups_set_join_code();
CREATE TRIGGER groups_keep_join_code BEFORE UPDATE OF join_code ON public.groups
  FOR EACH ROW EXECUTE FUNCTION private.groups_keep_join_code();

-- Joining happens only through join_group_by_code (the owner row comes from a definer trigger).
DROP POLICY IF EXISTS "self joins group" ON public.group_members;
REVOKE INSERT ON public.group_members FROM anon, authenticated;

CREATE TABLE private.join_attempts (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX join_attempts_user_time_idx ON private.join_attempts (user_id, attempted_at);
REVOKE ALL ON private.join_attempts FROM PUBLIC;
ALTER TABLE private.join_attempts ENABLE ROW LEVEL SECURITY;

-- Returns the group id, or NULL for a wrong code. It does not raise on a wrong code because
-- raising would roll back the recorded attempt.
CREATE OR REPLACE FUNCTION public.join_group_by_code(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  c_max_failed constant int := 10;
  c_window constant interval := interval '1 hour';
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_group_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('join_group_by_code'), hashtext(v_uid::text));

  IF (SELECT count(*) FROM private.join_attempts
      WHERE user_id = v_uid AND attempted_at > now() - c_window) >= c_max_failed THEN
    RAISE EXCEPTION 'too_many_attempts';
  END IF;

  IF length(v_code) BETWEEN 1 AND 64 THEN
    SELECT id INTO v_group_id FROM public.groups WHERE join_code = v_code;
  END IF;

  IF v_group_id IS NULL THEN
    DELETE FROM private.join_attempts WHERE user_id = v_uid AND attempted_at < now() - interval '1 day';
    INSERT INTO private.join_attempts (user_id) VALUES (v_uid);
    RETURN NULL;
  END IF;

  INSERT INTO public.group_members (group_id, user_id, role)
    VALUES (v_group_id, v_uid, 'member')
    ON CONFLICT (group_id, user_id) DO NOTHING;
  RETURN v_group_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_group_by_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_group_by_code(text) TO authenticated, service_role;

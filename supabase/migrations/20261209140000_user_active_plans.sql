-- The reading plans a person follows, one row per plan. Free accounts follow one at a time;
-- Companion members follow up to private.active_plan_limit, and only they start Companion
-- plans. Both are checked on every insert. Losing Companion deletes nothing: the plans stay,
-- but no new one can be added while the person is over the free limit.
-- profiles.active_plan_id is no longer used.

CREATE TABLE public.user_active_plans (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.reading_plans(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_id)
);
CREATE INDEX user_active_plans_plan_idx ON public.user_active_plans (plan_id);

COMMENT ON TABLE public.user_active_plans IS
  'Reading plans a person follows. Started through start_reading_plan; the limit is enforced by a trigger.';

ALTER TABLE public.user_active_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_active_plans FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.user_active_plans TO authenticated;
GRANT ALL ON public.user_active_plans TO service_role;

CREATE POLICY "users read own active plans" ON public.user_active_plans
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "users add own active plans" ON public.user_active_plans
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users stop own active plans" ON public.user_active_plans
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- How many plans a person may follow at once. The app shows the same numbers
-- (src/lib/reading-plans.ts).
CREATE OR REPLACE FUNCTION private.active_plan_limit(_user_id uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE WHEN private.is_companion(_user_id) THEN 5 ELSE 1 END
$$;
REVOKE ALL ON FUNCTION private.active_plan_limit(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.active_plan_limit(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.enforce_active_plan_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  -- Someone else's row is left to the insert policy, so the limit never tells about others.
  IF auth.uid() IS NOT NULL AND NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RETURN NEW;
  END IF;
  IF NOT private.is_companion(NEW.user_id) AND EXISTS (
    SELECT 1 FROM public.reading_plans p WHERE p.id = NEW.plan_id AND p.is_premium
  ) THEN
    RAISE EXCEPTION 'companion_plan' USING ERRCODE = 'insufficient_privilege';
  END IF;
  -- Serialises a person's concurrent starts so two inserts cannot both pass the count.
  PERFORM pg_advisory_xact_lock(hashtextextended('user_active_plans:' || NEW.user_id::text, 0));
  IF (SELECT count(*) FROM public.user_active_plans WHERE user_id = NEW.user_id)
     >= private.active_plan_limit(NEW.user_id) THEN
    RAISE EXCEPTION 'active_plan_limit' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.enforce_active_plan_limit() FROM PUBLIC;

-- The plans each person had before this change, before the limit applies.
INSERT INTO public.user_active_plans (user_id, plan_id)
SELECT p.id, p.active_plan_id
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE p.active_plan_id IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE TRIGGER user_active_plans_limit
  BEFORE INSERT ON public.user_active_plans
  FOR EACH ROW EXECUTE FUNCTION private.enforce_active_plan_limit();

-- Starts a plan for the caller. With a limit of one, the new plan replaces the current one;
-- otherwise it is added, and the trigger refuses it at the limit.
CREATE OR REPLACE FUNCTION public.start_reading_plan(_plan_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.user_active_plans WHERE user_id = v_uid AND plan_id = _plan_id
  ) THEN
    RETURN;
  END IF;
  IF private.active_plan_limit(v_uid) = 1
     AND (SELECT count(*) FROM public.user_active_plans WHERE user_id = v_uid) = 1 THEN
    DELETE FROM public.user_active_plans WHERE user_id = v_uid;
  END IF;
  INSERT INTO public.user_active_plans (user_id, plan_id) VALUES (v_uid, _plan_id);
END;
$$;
REVOKE ALL ON FUNCTION public.start_reading_plan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_reading_plan(uuid) TO authenticated;

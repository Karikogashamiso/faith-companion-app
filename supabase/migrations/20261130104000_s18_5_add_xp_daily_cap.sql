-- S18.5: add_xp had a per-call clamp but no call limit. Cap what it grants per user per UTC day.
-- Legit use is ~15 XP for the daily check-in plus 10 per challenge day; achievements are not counted.
CREATE TABLE private.xp_daily (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL,
  earned int NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
REVOKE ALL ON private.xp_daily FROM PUBLIC;
ALTER TABLE private.xp_daily ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.add_xp(_amount integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  c_daily_cap constant int := 200;
  v_uid uuid := auth.uid();
  v_day date := (now() AT TIME ZONE 'utc')::date;
  v_earned int;
  v_grant int;
  v_xp int;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF _amount IS NULL OR _amount < 0 THEN _amount := 0; END IF;
  IF _amount > 100 THEN _amount := 100; END IF;

  INSERT INTO private.xp_daily (user_id, day) VALUES (v_uid, v_day)
    ON CONFLICT (user_id, day) DO NOTHING;
  SELECT earned INTO v_earned FROM private.xp_daily
    WHERE user_id = v_uid AND day = v_day FOR UPDATE;
  v_grant := LEAST(_amount, GREATEST(c_daily_cap - v_earned, 0));
  UPDATE private.xp_daily SET earned = earned + v_grant
    WHERE user_id = v_uid AND day = v_day;
  DELETE FROM private.xp_daily WHERE user_id = v_uid AND day < v_day - 7;

  INSERT INTO public.user_stats (user_id, xp)
    VALUES (v_uid, v_grant)
    ON CONFLICT (user_id)
    DO UPDATE SET xp = public.user_stats.xp + v_grant, updated_at = now()
    RETURNING xp INTO v_xp;
  RETURN v_xp;
END;
$$;

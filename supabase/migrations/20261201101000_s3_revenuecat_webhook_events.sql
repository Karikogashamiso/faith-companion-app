-- S3: RevenueCat webhook deliveries. Every event id is recorded once, so a repeated
-- delivery changes nothing, and each grant row remembers the newest event applied to
-- it, so an older event that arrives late does not overwrite it.
CREATE TABLE public.revenuecat_events (
  event_id text PRIMARY KEY CHECK (length(event_id) BETWEEN 1 AND 200),
  event_type text NOT NULL,
  event_at timestamptz NOT NULL,
  environment text,
  store text,
  app_user_id text,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decision text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX revenuecat_events_user_idx ON public.revenuecat_events (user_id, event_at);

ALTER TABLE public.revenuecat_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.revenuecat_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.revenuecat_events TO service_role;

-- Applies one decided event atomically. The webhook decides what the event means
-- (supabase/functions/_shared/revenuecat.ts); this function resolves the user, keeps
-- deliveries idempotent and ordered, and writes the store rows.
--   _user_ids       candidate Supabase ids: the subject, or the transfer destination
--   _from_user_ids  transfer only: the ids the purchases were taken from
--   _action         grant | grace | keep | revoke | transfer | none
CREATE FUNCTION public.apply_revenuecat_event(
  _event_id text,
  _event_type text,
  _event_at timestamptz,
  _environment text,
  _store text,
  _app_user_id text,
  _user_ids uuid[],
  _action text,
  _reason text,
  _source_ref text,
  _product_id text,
  _expires_at timestamptz,
  _trial_ends_at timestamptz,
  _will_renew boolean,
  _from_user_ids uuid[],
  _allow_sandbox boolean
)
RETURNS TABLE (decision text, user_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_users uuid[];
  v_user uuid;
  v_decision text;
  v_rows integer := 0;
  v_moved integer := 0;
  v_copied integer := 0;
  r record;
BEGIN
  IF _event_id IS NULL OR _event_type IS NULL OR _event_at IS NULL
     OR _action NOT IN ('grant', 'grace', 'keep', 'revoke', 'transfer', 'none')
     OR (_action IN ('grant', 'grace', 'keep', 'revoke') AND (_source_ref IS NULL OR _environment IS NULL)) THEN
    RAISE EXCEPTION 'apply_revenuecat_event: invalid arguments';
  END IF;

  INSERT INTO public.revenuecat_events
    (event_id, event_type, event_at, environment, store, app_user_id, decision)
  VALUES (_event_id, _event_type, _event_at, _environment, _store, left(_app_user_id, 200), 'pending')
  ON CONFLICT (event_id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN QUERY
      SELECT 'duplicate'::text, e.user_id FROM public.revenuecat_events e WHERE e.event_id = _event_id;
    RETURN;
  END IF;

  SELECT array_agg(DISTINCT u.id) INTO v_users
  FROM auth.users u WHERE u.id = ANY (coalesce(_user_ids, '{}'));
  IF cardinality(v_users) = 1 THEN
    v_user := v_users[1];
  END IF;

  IF _action = 'none' THEN
    v_decision := coalesce(_reason, 'ignored');

  ELSIF _action = 'transfer' THEN
    -- The purchases leave the source users; each source row is closed and, when there
    -- is exactly one known destination, copied to it.
    FOR r IN
      SELECT g.* FROM public.entitlement_grants g
      WHERE g.source = 'revenuecat'
        AND g.user_id = ANY (coalesce(_from_user_ids, '{}'))
        AND g.user_id IS DISTINCT FROM v_user
        AND (_store IS NULL OR g.store = _store)
        AND (_environment IS NULL OR g.environment = _environment)
        AND g.last_event_at <= _event_at
      FOR UPDATE
    LOOP
      UPDATE public.entitlement_grants
      SET active = false, will_renew = false, last_event_id = _event_id, last_event_at = _event_at,
          updated_at = now()
      WHERE id = r.id;
      v_moved := v_moved + 1;

      IF v_user IS NOT NULL AND r.active AND (r.environment = 'PRODUCTION' OR coalesce(_allow_sandbox, false)) THEN
        INSERT INTO public.entitlement_grants AS g
          (user_id, source, source_ref, active, expires_at, trial_ends_at, will_renew, product_id,
           store, environment, last_event_id, last_event_at)
        VALUES (v_user, 'revenuecat', r.source_ref, true, r.expires_at, r.trial_ends_at, r.will_renew,
                r.product_id, r.store, r.environment, _event_id, _event_at)
        ON CONFLICT (user_id, source, source_ref) DO UPDATE
        SET active = true, expires_at = EXCLUDED.expires_at, trial_ends_at = EXCLUDED.trial_ends_at,
            will_renew = EXCLUDED.will_renew, product_id = EXCLUDED.product_id, store = EXCLUDED.store,
            environment = EXCLUDED.environment, last_event_id = EXCLUDED.last_event_id,
            last_event_at = EXCLUDED.last_event_at, updated_at = now()
        WHERE g.last_event_at <= EXCLUDED.last_event_at;
        GET DIAGNOSTICS v_rows = ROW_COUNT;
        v_copied := v_copied + v_rows;
      END IF;
    END LOOP;
    v_decision := CASE
      WHEN v_copied > 0 THEN 'transferred'
      WHEN v_moved > 0 THEN 'transfer_revoked'
      ELSE 'transfer_nothing_to_move'
    END;

  ELSIF v_user IS NULL THEN
    v_decision := CASE WHEN coalesce(cardinality(v_users), 0) = 0 THEN 'unknown_user' ELSE 'ambiguous_user' END;

  ELSIF _action = 'revoke' THEN
    -- Inserts a closed row when there is none, so an older grant arriving later is stale.
    INSERT INTO public.entitlement_grants AS g
      (user_id, source, source_ref, active, expires_at, will_renew, product_id, store, environment,
       last_event_id, last_event_at)
    VALUES (v_user, 'revenuecat', _source_ref, false, _expires_at, false, _product_id, _store,
            _environment, _event_id, _event_at)
    ON CONFLICT (user_id, source, source_ref) DO UPDATE
    SET active = false, will_renew = false, last_event_id = EXCLUDED.last_event_id,
        last_event_at = EXCLUDED.last_event_at, updated_at = now()
    WHERE g.last_event_at <= EXCLUDED.last_event_at;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_decision := CASE WHEN v_rows > 0 THEN 'revoked' ELSE 'stale' END;

  ELSIF _action = 'keep' THEN
    -- Cancelled but paid up: access stays until the end of the period.
    INSERT INTO public.entitlement_grants AS g
      (user_id, source, source_ref, active, expires_at, trial_ends_at, will_renew, product_id, store,
       environment, last_event_id, last_event_at)
    VALUES (v_user, 'revenuecat', _source_ref, true, _expires_at, _trial_ends_at, false, _product_id,
            _store, _environment, _event_id, _event_at)
    ON CONFLICT (user_id, source, source_ref) DO UPDATE
    SET will_renew = false, last_event_id = EXCLUDED.last_event_id,
        last_event_at = EXCLUDED.last_event_at, updated_at = now()
    WHERE g.last_event_at <= EXCLUDED.last_event_at;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_decision := CASE WHEN v_rows > 0 THEN 'kept_until_expiry' ELSE 'stale' END;

  ELSIF _action = 'grace' THEN
    INSERT INTO public.entitlement_grants AS g
      (user_id, source, source_ref, active, expires_at, trial_ends_at, will_renew, product_id, store,
       environment, last_event_id, last_event_at)
    VALUES (v_user, 'revenuecat', _source_ref, true, _expires_at, _trial_ends_at, _will_renew,
            _product_id, _store, _environment, _event_id, _event_at)
    ON CONFLICT (user_id, source, source_ref) DO UPDATE
    SET active = true, expires_at = EXCLUDED.expires_at, last_event_id = EXCLUDED.last_event_id,
        last_event_at = EXCLUDED.last_event_at, updated_at = now()
    WHERE g.last_event_at <= EXCLUDED.last_event_at;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_decision := CASE WHEN v_rows > 0 THEN 'grace' ELSE 'stale' END;

  ELSE -- grant
    INSERT INTO public.entitlement_grants AS g
      (user_id, source, source_ref, active, expires_at, trial_ends_at, will_renew, product_id, store,
       environment, last_event_id, last_event_at)
    VALUES (v_user, 'revenuecat', _source_ref, true, _expires_at, _trial_ends_at, _will_renew,
            _product_id, _store, _environment, _event_id, _event_at)
    ON CONFLICT (user_id, source, source_ref) DO UPDATE
    SET active = true, expires_at = EXCLUDED.expires_at, trial_ends_at = EXCLUDED.trial_ends_at,
        will_renew = coalesce(EXCLUDED.will_renew, g.will_renew), product_id = EXCLUDED.product_id,
        last_event_id = EXCLUDED.last_event_id, last_event_at = EXCLUDED.last_event_at,
        updated_at = now()
    WHERE g.last_event_at <= EXCLUDED.last_event_at;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_decision := CASE WHEN v_rows > 0 THEN 'granted' ELSE 'stale' END;
  END IF;

  UPDATE public.revenuecat_events e SET decision = v_decision, user_id = v_user
  WHERE e.event_id = _event_id;

  RETURN QUERY SELECT v_decision, v_user;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_revenuecat_event(
  text, text, timestamptz, text, text, text, uuid[], text, text, text, text, timestamptz,
  timestamptz, boolean, uuid[], boolean
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_revenuecat_event(
  text, text, timestamptz, text, text, text, uuid[], text, text, text, text, timestamptz,
  timestamptz, boolean, uuid[], boolean
) TO service_role;

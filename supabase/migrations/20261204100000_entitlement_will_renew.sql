-- The app says whether a subscription renews or ends with the period, so the caller's
-- access also carries will_renew. A new column in the result needs the function dropped
-- and created again; its body is unchanged apart from that column.
--   true:  a store subscription renews on the date shown (the latest end of the access);
--   false: the access ends on that date and nothing live renews it;
--   null:  free, a gift, access without an end date, or not known (a store has not said,
--          or a subscription renews on an earlier date than the one shown).
DROP FUNCTION public.get_my_entitlement();

-- The caller's own access, summarised for the app. Store subscriptions are listed so
-- the app can say where to cancel them.
CREATE FUNCTION public.get_my_entitlement()
RETURNS TABLE (
  tier text,
  is_companion boolean,
  expires_at timestamptz,
  trial_ends_at timestamptz,
  store_subscriptions text[],
  will_renew boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH live AS (
    SELECT g.source, g.expires_at, g.trial_ends_at, g.store, g.will_renew,
           g.source IN ('revenuecat', 'stripe') AS renewable
    FROM public.entitlement_grants g
    WHERE g.user_id = auth.uid()
      AND g.active
      AND (g.expires_at IS NULL OR g.expires_at > now())
  )
  SELECT
    CASE
      WHEN NOT EXISTS (SELECT 1 FROM live) THEN 'free'
      WHEN EXISTS (SELECT 1 FROM live WHERE source <> 'gift') THEN 'companion'
      ELSE 'companion_gift'
    END,
    EXISTS (SELECT 1 FROM live),
    CASE WHEN EXISTS (SELECT 1 FROM live WHERE live.expires_at IS NULL) THEN NULL
         ELSE (SELECT max(live.expires_at) FROM live) END,
    CASE WHEN EXISTS (SELECT 1 FROM live WHERE live.trial_ends_at IS NULL) THEN NULL
         ELSE (SELECT max(live.trial_ends_at) FROM live) END,
    ARRAY(
      SELECT DISTINCT live.store FROM live
      WHERE live.source = 'revenuecat' AND live.expires_at IS NOT NULL AND live.store IS NOT NULL
      ORDER BY live.store
    ),
    CASE
      WHEN NOT EXISTS (SELECT 1 FROM live WHERE live.source <> 'gift') THEN NULL
      WHEN EXISTS (SELECT 1 FROM live WHERE live.expires_at IS NULL) THEN NULL
      WHEN EXISTS (
        SELECT 1 FROM live
        WHERE live.renewable AND live.will_renew
          AND live.expires_at = (SELECT max(l.expires_at) FROM live l)
      ) THEN true
      WHEN EXISTS (
        SELECT 1 FROM live WHERE live.renewable AND live.will_renew IS DISTINCT FROM false
      ) THEN NULL
      ELSE false
    END
$$;

REVOKE ALL ON FUNCTION public.get_my_entitlement() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_entitlement() TO authenticated;

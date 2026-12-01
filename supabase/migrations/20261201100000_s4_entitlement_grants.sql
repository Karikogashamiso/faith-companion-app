-- S4: every source of access (store subscription, web, gift, promo, manual grant) keeps
-- its own rows, and access is computed from all of them, so the end of one source no
-- longer takes away access that another one granted.
CREATE TABLE public.entitlement_grants (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('revenuecat', 'stripe', 'gift', 'promo', 'manual')),
  -- What the row stands for within its source. RevenueCat: environment/store/product.
  source_ref text NOT NULL CHECK (length(source_ref) BETWEEN 1 AND 300),
  active boolean NOT NULL,
  -- NULL means no end date (a manual grant or a lifetime purchase).
  expires_at timestamptz,
  trial_ends_at timestamptz,
  will_renew boolean,
  product_id text,
  store text,
  environment text CHECK (environment IN ('PRODUCTION', 'SANDBOX')),
  -- The newest source event applied to this row; older events are not applied over it.
  last_event_id text,
  last_event_at timestamptz NOT NULL DEFAULT now(),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, source, source_ref)
);

COMMENT ON TABLE public.entitlement_grants IS
  'Access to Companion, one row per user, source and source item. Written by the server only.';

ALTER TABLE public.entitlement_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.entitlement_grants FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.entitlement_grants TO service_role;

-- Carry over every row that granted access. The single-row table stays for the
-- Stripe customer id, but no longer decides access and is not readable by clients.
INSERT INTO public.entitlement_grants
  (user_id, source, source_ref, active, expires_at, trial_ends_at, product_id, store,
   last_event_at, note, created_at, updated_at)
SELECT
  e.user_id,
  CASE
    WHEN e.source IN ('revenuecat', 'stripe') THEN e.source
    WHEN e.tier = 'companion_gift' THEN 'gift'
    ELSE 'manual'
  END,
  'legacy',
  true,
  e.expires_at,
  e.trial_ends_at,
  e.product_id,
  e.store,
  e.updated_at,
  'Carried over from public.entitlements (source ' || coalesce(e.source, 'none') || ')',
  e.updated_at,
  now()
FROM public.entitlements e
WHERE e.tier IN ('companion', 'companion_gift')
ON CONFLICT (user_id, source, source_ref) DO NOTHING;

COMMENT ON TABLE public.entitlements IS
  'Superseded by entitlement_grants for access. Kept for stripe_customer_id until web payments are decided.';
DROP POLICY IF EXISTS "user reads own entitlement" ON public.entitlements;
REVOKE ALL ON public.entitlements FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.is_companion(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.entitlement_grants g
    WHERE g.user_id = _user_id
      AND g.active
      AND (g.expires_at IS NULL OR g.expires_at > now())
  )
$$;

-- The caller's own access, summarised for the app. Store subscriptions are listed so
-- the app can say where to cancel them.
CREATE FUNCTION public.get_my_entitlement()
RETURNS TABLE (
  tier text,
  is_companion boolean,
  expires_at timestamptz,
  trial_ends_at timestamptz,
  store_subscriptions text[]
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH live AS (
    SELECT g.source, g.expires_at, g.trial_ends_at, g.store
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
    )
$$;

REVOKE ALL ON FUNCTION public.get_my_entitlement() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_entitlement() TO authenticated;

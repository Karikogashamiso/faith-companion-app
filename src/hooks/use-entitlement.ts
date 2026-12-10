import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { reloadOnReturn } from "@/lib/app-foreground";
import { deviceOffline, storedSessionUser } from "@/lib/auth/session-user";
import { loadSavedEntitlement, saveEntitlement } from "@/lib/entitlement-cache";
import { followAppReturns } from "@/lib/store-return";
import { AI_DAILY_LIMITS } from "../../supabase/functions/_shared/ai-limits.ts";

export type Entitlement = {
  tier: "free" | "companion" | "companion_gift";
  trial_ends_at: string | null;
  expires_at: string | null;
  isCompanion: boolean;
  /** Stores (APP_STORE, PLAY_STORE, ...) with a subscription that gives access now. */
  storeSubscriptions: string[];
  /** Whether the access renews on its end date; null when that does not apply or is not known. */
  willRenew: boolean | null;
};

/** The TanStack Query key of the caller's access, for screens that read it through a query. */
export const entitlementQueryKey = (userId: string) => ["entitlement", userId] as const;

/**
 * The caller's access, computed on the server from every source (`get_my_entitlement`).
 * Each answer is kept on the device for its user, to be shown while offline.
 */
export async function fetchEntitlement(): Promise<Entitlement> {
  // Read before the call, so the answer is kept for the user it was asked for.
  const user = await storedSessionUser();
  const { data, error } = await supabase.rpc("get_my_entitlement");
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  const entitlement: Entitlement = {
    tier: (row?.tier as Entitlement["tier"] | undefined) ?? "free",
    trial_ends_at: row?.trial_ends_at ?? null,
    expires_at: row?.expires_at ?? null,
    isCompanion: row?.is_companion ?? false,
    storeSubscriptions: row?.store_subscriptions ?? [],
    // Absent until the database has the column.
    willRenew: typeof row?.will_renew === "boolean" ? row.will_renew : null,
  };
  if (user) saveEntitlement(user.id, entitlement);
  return entitlement;
}

/**
 * Wait until the access is Companion: a store purchase reaches the database through a
 * webhook, a moment after the store confirms it. False when it has not arrived in time.
 */
export async function waitForCompanion(tries = 10, delayMs = 2000): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    try {
      if ((await fetchEntitlement()).isCompanion) return true;
    } catch (err) {
      console.error("[entitlement] check failed", err);
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return false;
}

export function useEntitlement() {
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [aiUsedToday, setAiUsedToday] = useState<number>(0);
  const latestLoad = useRef(0);
  const lastLoadAt = useRef<number | null>(null);
  const loading = useRef(0);

  useEffect(() => {
    void load();
    const reload = () => void load();
    window.addEventListener("online", reload);
    // A cancel, an expiry or a purchase elsewhere happens while the app is in the background.
    const stopFollowing = followAppReturns({
      read: () => refresh(),
      onReturn: () => {
        if (reloadOnReturn(lastLoadAt.current, loading.current > 0)) void load();
      },
    });
    return () => {
      window.removeEventListener("online", reload);
      stopFollowing();
    };
  }, []);

  /** Starts a load; only the newest one is shown, so an older answer cannot overwrite it. */
  function begin() {
    lastLoadAt.current = Date.now();
    loading.current++;
    return ++latestLoad.current;
  }

  async function refresh(): Promise<Entitlement> {
    const run = begin();
    try {
      const next = await fetchEntitlement();
      if (run === latestLoad.current) setEntitlement(next);
      return next;
    } finally {
      loading.current--;
    }
  }

  async function load() {
    const run = begin();
    try {
      const user = await storedSessionUser();
      if (!user) return;

      // Offline, the last access the server gave this user on this device.
      const saved = () => {
        const access = loadSavedEntitlement(user.id);
        if (access && run === latestLoad.current) setEntitlement(access);
      };
      // Shown at once: the server call below fails only after supabase-js stops retrying.
      if (deviceOffline()) saved();

      try {
        const next = await fetchEntitlement();
        if (run === latestLoad.current) setEntitlement(next);
      } catch (err) {
        console.error("[entitlement] load failed", err);
        saved();
      }

      // The server counts study questions per UTC day.
      const today = new Date().toISOString().slice(0, 10);
      const { data: usage, error: usageError } = await supabase
        .from("ai_usage")
        .select("count")
        .eq("user_id", user.id)
        .eq("usage_date", today)
        .eq("kind", "ask")
        .maybeSingle();
      if (usageError) console.error("[entitlement] study usage load failed", usageError);
      else if (run === latestLoad.current) {
        setAiUsedToday((usage?.count as number | undefined) ?? 0);
      }
    } finally {
      loading.current--;
    }
  }

  const aiDailyLimit = entitlement?.isCompanion
    ? AI_DAILY_LIMITS.ask.companion
    : AI_DAILY_LIMITS.ask.free;

  return { entitlement, aiUsedToday, aiDailyLimit, reload: load };
}

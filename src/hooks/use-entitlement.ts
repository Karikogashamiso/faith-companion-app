import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AI_DAILY_LIMITS } from "../../supabase/functions/_shared/ai-limits.ts";

export type Entitlement = {
  tier: "free" | "companion" | "companion_gift";
  trial_ends_at: string | null;
  expires_at: string | null;
  isCompanion: boolean;
  /** Stores (APP_STORE, PLAY_STORE, ...) with a subscription that gives access now. */
  storeSubscriptions: string[];
};

/** The caller's access, computed on the server from every source (`get_my_entitlement`). */
export async function fetchEntitlement(): Promise<Entitlement> {
  const { data, error } = await supabase.rpc("get_my_entitlement");
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    tier: (row?.tier as Entitlement["tier"] | undefined) ?? "free",
    trial_ends_at: row?.trial_ends_at ?? null,
    expires_at: row?.expires_at ?? null,
    isCompanion: row?.is_companion ?? false,
    storeSubscriptions: row?.store_subscriptions ?? [],
  };
}

export function useEntitlement() {
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [aiUsedToday, setAiUsedToday] = useState<number>(0);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;

    try {
      setEntitlement(await fetchEntitlement());
    } catch (err) {
      console.error("[entitlement] load failed", err);
    }

    // The server counts study questions per UTC day.
    const today = new Date().toISOString().slice(0, 10);
    const { data: usage } = await supabase
      .from("ai_usage")
      .select("count")
      .eq("user_id", u.user.id)
      .eq("usage_date", today)
      .eq("kind", "ask")
      .maybeSingle();
    setAiUsedToday((usage?.count as number | undefined) ?? 0);
  }

  const aiDailyLimit = entitlement?.isCompanion
    ? AI_DAILY_LIMITS.ask.companion
    : AI_DAILY_LIMITS.ask.free;

  return { entitlement, aiUsedToday, aiDailyLimit, reload: load };
}

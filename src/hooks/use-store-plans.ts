import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { canBuyInApp, loadStorePlans } from "@/lib/native-iap";
import { PLAN_IDS } from "@/lib/pricing";
import type { StorePlans } from "@/lib/store-plans";

/** The two plans as the store sells them to the signed-in user, where the app can sell. */
export function useStorePlans(): { plans: StorePlans; userId: string | null; retry: () => void } {
  const selling = canBuyInApp();
  const [plans, setPlans] = useState<StorePlans>(
    selling ? { status: "loading" } : { status: "off" },
  );
  const [userId, setUserId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!selling) return;
    let stale = false;
    setPlans({ status: "loading" });
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const id = data.session?.user.id;
        if (!id) throw new Error("no session");
        if (!stale) setUserId(id);
        const list = await loadStorePlans(id);
        const monthly = list.find((p) => p.id === PLAN_IDS.monthly);
        const yearly = list.find((p) => p.id === PLAN_IDS.yearly);
        if (!monthly || !yearly) throw new Error("the current offering lacks a plan");
        if (stale) return;
        setPlans({ status: "ready", monthly, yearly });
      } catch (err) {
        console.error("[store-plans] load failed", err);
        if (!stale) setPlans({ status: "failed" });
      }
    })();
    return () => {
      stale = true;
    };
  }, [selling, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { plans, userId, retry };
}

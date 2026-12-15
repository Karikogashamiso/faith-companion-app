import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { sendQuery } from "./send-query";

export function announceAchievement(): void {
  toast("🏅 Achievement unlocked!", { description: "See it on your Progress page." });
}

/** Unlocks an achievement and says so the first time; the server ignores one already earned. */
export async function unlockAchievement(code: "intercessor" | "plan_started" | "seeker") {
  const isNew = await sendQuery(
    `[achievements] unlocking ${code}`,
    supabase.rpc("unlock_achievement", { _code: code }),
  );
  if (isNew) announceAchievement();
}

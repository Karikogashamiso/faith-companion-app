import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { clearOfflineAudio } from "./audio-offline";
import { clearLandingVisitor } from "./landing-analytics";
import { clearPlanDayProgress } from "./plan-day-progress";
import { clearReadingPosition } from "./reading-position";
import { clearRecentSearches } from "./recent-searches";

/**
 * Remove what belongs to the signed-in user from this device. Device settings
 * (theme, reader typography) and the cached public Bible text stay.
 */
export async function clearUserLocalData(queryClient: QueryClient): Promise<void> {
  queryClient.clear();
  clearRecentSearches();
  clearReadingPosition();
  clearPlanDayProgress();
  clearLandingVisitor();
  await clearOfflineAudio();
}

/**
 * The only way to sign out: ends the session and clears the previous user's
 * data on this device. Every sign-out button and flow calls this.
 */
export async function signOut(queryClient: QueryClient): Promise<void> {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) {
      // The server call failed (offline, say); still end the session on this device.
      console.error("[sign-out] server sign-out failed", error);
      const { error: localError } = await supabase.auth.signOut({ scope: "local" });
      if (localError) console.error("[sign-out] local sign-out failed", localError);
    }

    // Hook point for native purchases: log the store SDK out here so it is not
    // left bound to this user.
  } finally {
    await clearUserLocalData(queryClient);
  }
}

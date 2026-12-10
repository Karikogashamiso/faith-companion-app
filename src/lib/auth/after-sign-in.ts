import { supabase } from "@/integrations/supabase/client";
import { deviceOffline } from "@/lib/auth/session-user";
import { signedInPath, type SignedInPath } from "@/lib/onboarding";

/**
 * Where a user goes once signed in: after a sign-in, an OAuth or email-link return, and
 * when the app opens with a session. If the answer cannot be read, offline too, the user
 * goes to the app rather than through onboarding again; an unfinished onboarding resumes
 * next time.
 */
export async function pathAfterSignIn(): Promise<SignedInPath> {
  if (deviceOffline()) return "/home";
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) console.error("[auth] reading the session failed", sessionError);
  const userId = sessionData.session?.user.id;
  if (!userId) return "/home";

  const { data, error } = await supabase
    .from("onboarding_answers")
    .select("completed_at, goal, journey_stage, struggles")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("[auth] reading onboarding progress failed", error);
    return "/home";
  }
  return signedInPath(data);
}

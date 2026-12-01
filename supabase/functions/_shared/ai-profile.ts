import type { SupabaseClient } from "./deps.ts";
import { ApiError } from "./errors.ts";

export type AiProfile = { tradition: string; defaultVersionId: string | null };

/**
 * The caller's AI settings, read under RLS. Refuses with `ai_disabled` when the user
 * turned AI off. A user without a profile row gets the defaults.
 */
export async function requireAiEnabled(db: SupabaseClient, userId: string): Promise<AiProfile> {
  const { data, error } = await db
    .from("profiles")
    .select("ai_enabled, tradition, default_version_id")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new ApiError("internal", { cause: error });
  if (data && data.ai_enabled === false) {
    throw new ApiError("ai_disabled", { cause: new Error("AI turned off in profile") });
  }
  return {
    tradition: (data?.tradition as string | undefined) ?? "unspecified",
    defaultVersionId: (data?.default_version_id as string | null | undefined) ?? null,
  };
}

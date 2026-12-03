import type { SupabaseClient } from "./deps.ts";
import { ApiError } from "./errors.ts";

export type AiProfile = { tradition: string; defaultVersionId: string | null };

/**
 * Whether the caller turned AI on, read under RLS. AI is off until the person turns it
 * on, so anything but a stored true (no profile row included) is off.
 */
export async function isAiEnabled(db: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await db
    .from("profiles")
    .select("ai_enabled")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new ApiError("internal", { cause: error });
  return data?.ai_enabled === true;
}

/**
 * The caller's AI settings, read under RLS. Refuses with `ai_disabled` unless the user
 * turned AI on.
 */
export async function requireAiEnabled(db: SupabaseClient, userId: string): Promise<AiProfile> {
  const { data, error } = await db
    .from("profiles")
    .select("ai_enabled, tradition, default_version_id")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new ApiError("internal", { cause: error });
  if (data?.ai_enabled !== true) {
    throw new ApiError("ai_disabled", { cause: new Error("AI not turned on in profile") });
  }
  return {
    tradition: (data?.tradition as string | undefined) ?? "unspecified",
    defaultVersionId: (data?.default_version_id as string | null | undefined) ?? null,
  };
}

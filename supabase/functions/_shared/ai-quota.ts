import { AI_DAILY_LIMITS, type AiQuotaKind } from "./ai-limits.ts";
import { ApiError } from "./errors.ts";
import { adminClient } from "./supabase.ts";

export type QuotaResult = { allowed: boolean; used: number; limit: number; companion: boolean };

/**
 * Count one use of `kind` for the user today. The counter is service-role only, so
 * the user id must come from the verified token.
 */
export async function consumeQuota(userId: string, kind: AiQuotaKind): Promise<QuotaResult> {
  const limits = AI_DAILY_LIMITS[kind];
  const { data, error } = await adminClient().rpc("consume_ai_quota", {
    _user_id: userId,
    _kind: kind,
    _free_limit: limits.free,
    _companion_limit: limits.companion,
  });
  if (error) throw new ApiError("internal", { cause: error });
  const row = (Array.isArray(data) ? data[0] : data) as
    | { allowed: boolean; used: number; day_limit: number; companion: boolean }
    | undefined;
  if (!row)
    throw new ApiError("internal", { cause: new Error("consume_ai_quota returned no row") });
  return { allowed: row.allowed, used: row.used, limit: row.day_limit, companion: row.companion };
}

const LIMIT_MESSAGES: Record<AiQuotaKind, string> = {
  ask: "study questions",
  generate: "AI reflections and chapter explanations",
  embed: "meaning searches",
  flag: "answer reports",
};

/** Count one use, or refuse with `ai_limit_reached` and a message the user can read. */
export async function requireQuota(userId: string, kind: AiQuotaKind): Promise<QuotaResult> {
  const quota = await consumeQuota(userId, kind);
  if (!quota.allowed) {
    const upsell = quota.companion ? "" : " Companion members get more each day.";
    throw new ApiError("ai_limit_reached", {
      message: `You've used today's ${quota.limit} ${LIMIT_MESSAGES[kind]}. The count resets tomorrow.${upsell}`,
      cause: new Error(`Quota ${kind} reached: ${quota.used}/${quota.limit}`),
    });
  }
  return quota;
}

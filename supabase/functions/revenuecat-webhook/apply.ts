import { ApiError } from "../_shared/errors.ts";
import type { RcDecision } from "../_shared/revenuecat.ts";
import { adminClient } from "../_shared/supabase.ts";

export type Applied = { decision: string; userId: string | null };

/** Record the event and apply the decision in one transaction (`apply_revenuecat_event`). */
export async function applyDecision(d: RcDecision, allowSandbox: boolean): Promise<Applied> {
  const { data, error } = await adminClient().rpc("apply_revenuecat_event", {
    _event_id: d.eventId,
    _event_type: d.type,
    _event_at: d.eventAt,
    _environment: d.environment,
    _store: d.store,
    _app_user_id: d.appUserId,
    _user_ids: d.userIds,
    _action: d.action,
    _reason: d.reason,
    _source_ref: d.sourceRef,
    _product_id: d.productId,
    _expires_at: d.expiresAt,
    _trial_ends_at: d.trialEndsAt,
    _will_renew: d.willRenew,
    _from_user_ids: d.fromUserIds,
    _allow_sandbox: allowSandbox,
  });
  if (error) throw new ApiError("internal", { cause: error });
  const row = (Array.isArray(data) ? data[0] : data) as
    | { decision: string; user_id: string | null }
    | undefined;
  if (!row) {
    throw new ApiError("internal", { cause: new Error("apply_revenuecat_event returned no row") });
  }
  return { decision: row.decision, userId: row.user_id };
}

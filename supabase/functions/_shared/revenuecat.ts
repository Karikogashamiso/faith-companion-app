// What a RevenueCat webhook event means for a user's store access. Pure: no I/O, so
// the mapping is unit-tested (tests/revenuecat-webhook.test.ts).
// Event types and fields: https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields
// Event flows: https://www.revenuecat.com/docs/integrations/webhooks/event-flows

import { ApiError } from "./errors.ts";

/** Entitlement identifier in the RevenueCat dashboard that unlocks Companion. */
export const DEFAULT_ENTITLEMENT_ID = "companion";

/** Webhook bodies are a few KB; subscriber attributes make the largest ones. */
export const MAX_WEBHOOK_BODY_BYTES = 128 * 1024;

/** An event stamped further ahead than this is not trusted to order anything. */
const MAX_CLOCK_SKEW_MS = 60 * 60 * 1000;

export type RcAction = "grant" | "grace" | "keep" | "revoke" | "transfer" | "none";

export type RcEvent = Record<string, unknown> & {
  id: string;
  type: string;
  event_timestamp_ms: number;
};

export type RcDecision = {
  eventId: string;
  type: string;
  eventAt: string;
  environment: string | null;
  store: string | null;
  appUserId: string | null;
  action: RcAction;
  /** Why the event changes nothing; recorded as the decision. */
  reason: string | null;
  /** Candidate Supabase user ids: the subject, or the transfer destination. */
  userIds: string[];
  /** Transfer only: the ids the purchases were taken from. */
  fromUserIds: string[];
  sourceRef: string | null;
  productId: string | null;
  expiresAt: string | null;
  trialEndsAt: string | null;
  willRenew: boolean | null;
};

export type DecideOptions = {
  entitlementId: string;
  /** Off by default: sandbox purchases grant nothing unless this is on. */
  allowSandbox: boolean;
  nowMs: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Events that put or keep a subscription or purchase in force. */
const GRANTING = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "UNCANCELLATION",
  "SUBSCRIPTION_EXTENDED",
  "REFUND_REVERSED",
  "NON_RENEWING_PURCHASE",
]);

/** Documented events that never change access. */
const NO_ACCESS_CHANGE = new Set([
  // The change takes effect with the RENEWAL or INITIAL_PURCHASE that follows it.
  "PRODUCT_CHANGE",
  // Access is revoked by the EXPIRATION at the end of the period, not by the pause.
  "SUBSCRIPTION_PAUSED",
  "INVOICE_ISSUANCE",
  "VIRTUAL_CURRENCY_TRANSACTION",
  "EXPERIMENT_ENROLLMENT",
  "PURCHASE_REDEEMED",
  "SUBSCRIBER_ALIAS",
  "PRICE_INCREASE_CONSENT_REQUIRED",
  "PRICE_INCREASE_CONSENT_APPROVED",
]);

function invalid(reason: string): ApiError {
  return new ApiError("invalid_input", { cause: new Error(`RevenueCat event: ${reason}`) });
}

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function str(v: unknown, max = 200): string | null {
  return typeof v === "string" && v.length > 0 && v.length <= max ? v : null;
}

function ms(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

function iso(v: number | null): string | null {
  return v === null ? null : new Date(v).toISOString();
}

function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

/** Supabase ids among the given App User IDs; anonymous RevenueCat ids are skipped. */
export function supabaseIds(...ids: unknown[]): string[] {
  const out = new Set<string>();
  for (const id of ids.flatMap((v) => (Array.isArray(v) ? v : [v]))) {
    if (typeof id === "string" && UUID.test(id)) out.add(id.toLowerCase());
  }
  return [...out];
}

/** The envelope RevenueCat posts: `{ api_version, event: { id, type, event_timestamp_ms, ... } }`. */
export function parseWebhookBody(body: unknown): RcEvent {
  if (!isObject(body) || !isObject(body.event)) throw invalid("no event object");
  const event = body.event;
  if (!str(event.id)) throw invalid("no id");
  if (!str(event.type, 100)) throw invalid("no type");
  if (ms(event.event_timestamp_ms) === null) throw invalid("no event_timestamp_ms");
  return event as RcEvent;
}

/**
 * Decide what one event does to the store source of access. Grants need the
 * Companion entitlement in `entitlement_ids` and an allowed environment; anything
 * that ends access is applied whatever the environment, since it can only remove.
 */
export function decideEvent(event: RcEvent, opts: DecideOptions): RcDecision {
  const environment = str(event.environment, 20);
  const store = str(event.store, 40);
  const productId = str(event.product_id);
  const expiration = ms(event.expiration_at_ms);
  const base: RcDecision = {
    eventId: event.id,
    type: event.type,
    eventAt: new Date(event.event_timestamp_ms).toISOString(),
    environment,
    store,
    appUserId: str(event.app_user_id),
    action: "none",
    reason: null,
    userIds: supabaseIds(event.app_user_id, event.original_app_user_id, event.aliases),
    fromUserIds: [],
    sourceRef: null,
    productId,
    expiresAt: iso(expiration),
    trialEndsAt: event.period_type === "TRIAL" ? iso(expiration) : null,
    willRenew: null,
  };
  const none = (reason: string): RcDecision => ({ ...base, action: "none", reason });

  if (event.event_timestamp_ms > opts.nowMs + MAX_CLOCK_SKEW_MS) return none("future_timestamp");
  if (event.type === "TEST") return none("test_event");
  if (NO_ACCESS_CHANGE.has(event.type)) return none("no_access_change");
  // Issued during a store outage without environment, entitlements or expiry; the
  // INITIAL_PURCHASE or EXPIRATION that follows settles it.
  if (event.type === "TEMPORARY_ENTITLEMENT_GRANT") return none("temporary_grant_not_applied");

  if (event.type === "TRANSFER") {
    const sandbox = environment === "SANDBOX";
    return {
      ...base,
      action: "transfer",
      userIds: sandbox && !opts.allowSandbox ? [] : supabaseIds(event.transferred_to),
      fromUserIds: supabaseIds(event.transferred_from),
    };
  }

  const lifecycle =
    GRANTING.has(event.type) ||
    ["CANCELLATION", "EXPIRATION", "BILLING_ISSUE"].includes(event.type);
  if (!lifecycle) return none("unknown_type");

  if (environment !== "PRODUCTION" && environment !== "SANDBOX") return none("unknown_environment");
  if (!productId) return none("no_product_id");
  const subject = { ...base, sourceRef: `${environment}/${store ?? "UNKNOWN"}/${productId}` };

  const refund =
    event.type === "CANCELLATION" &&
    (event.cancel_reason === "CUSTOMER_SUPPORT" ||
      (typeof event.price === "number" && event.price < 0));
  if (event.type === "EXPIRATION" || refund) return { ...subject, action: "revoke" };

  if (environment === "SANDBOX" && !opts.allowSandbox) return none("sandbox_not_allowed");
  if (store === "TEST_STORE" && environment !== "SANDBOX") return none("unknown_environment");
  if (!strings(event.entitlement_ids).includes(opts.entitlementId)) {
    return none("not_companion_entitlement");
  }

  if (event.type === "CANCELLATION") {
    if (expiration === null) return none("no_expiration");
    return { ...subject, action: "keep", willRenew: false };
  }

  if (event.type === "BILLING_ISSUE") {
    // Access continues through the store's grace period, if there is one.
    const grace = ms(event.grace_period_expiration_at_ms);
    const end = Math.max(expiration ?? 0, grace ?? 0);
    if (end === 0) return none("no_expiration");
    return { ...subject, action: "grace", expiresAt: iso(end), trialEndsAt: null };
  }

  if (event.type === "NON_RENEWING_PURCHASE") {
    // A one-time purchase: no expiration means it does not end (a lifetime product).
    return { ...subject, action: "grant", willRenew: false };
  }

  // A subscription event without an end date would grant forever: refuse it.
  if (expiration === null) return none("no_expiration");
  const renews = ["INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION"].includes(event.type);
  return { ...subject, action: "grant", willRenew: renews ? true : null };
}

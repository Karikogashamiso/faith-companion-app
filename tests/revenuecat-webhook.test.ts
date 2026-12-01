import { describe, expect, it } from "bun:test";
import {
  decideEvent,
  parseWebhookBody,
  type RcEvent,
  supabaseIds,
} from "../supabase/functions/_shared/revenuecat.ts";
import { safeEqual, verifySignature } from "../supabase/functions/_shared/webhook-auth.ts";
import samples from "./fixtures/revenuecat-webhook-samples.json";

type SampleName = Exclude<keyof typeof samples, "_source">;

const USER = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const NOW = Date.UTC(2026, 11, 1, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const OPTS = { entitlementId: "companion", allowSandbox: false, nowMs: NOW };

/** A documented sample with our entitlement and user; everything else stays as documented. */
function sample(name: SampleName, patch: Record<string, unknown> = {}): RcEvent {
  const event = structuredClone(samples[name].event) as Record<string, unknown>;
  if ("entitlement_ids" in event && event.entitlement_ids !== null) {
    event.entitlement_ids = ["companion"];
  }
  if ("app_user_id" in event) event.app_user_id = USER;
  return parseWebhookBody({ api_version: "1.0", event: { ...event, ...patch } });
}

describe("parseWebhookBody", () => {
  it("accepts every documented sample", () => {
    for (const [name, body] of Object.entries(samples)) {
      if (name === "_source") continue;
      expect(parseWebhookBody(body).type).toBe((body as { event: { type: string } }).event.type);
    }
  });

  it("refuses bodies without an event id, type or timestamp", () => {
    const good = samples.initial_purchase.event;
    for (const bad of [
      null,
      [],
      {},
      { event: null },
      { event: { ...good, id: "" } },
      { event: { ...good, type: 42 } },
      { event: { ...good, event_timestamp_ms: "1658726378679" } },
    ]) {
      expect(() => parseWebhookBody(bad)).toThrow("The request was not valid.");
    }
  });
});

describe("supabaseIds", () => {
  it("keeps UUIDs and skips anonymous RevenueCat ids", () => {
    expect(
      supabaseIds(USER.toUpperCase(), "$RCAnonymousID:8069238d6049ce87cc529853916d624c", [
        USER,
        "user_1234",
      ]),
    ).toEqual([USER]);
  });
});

describe("decideEvent: purchases and renewals", () => {
  it("INITIAL_PURCHASE grants until the documented expiration", () => {
    const d = decideEvent(sample("initial_purchase"), OPTS);
    expect(d.action).toBe("grant");
    expect(d.userIds).toEqual([USER]);
    expect(d.expiresAt).toBe(
      new Date(samples.initial_purchase.event.expiration_at_ms).toISOString(),
    );
    expect(d.sourceRef).toBe("PRODUCTION/APP_STORE/com.subscription.weekly");
    expect(d.willRenew).toBe(true);
    expect(d.trialEndsAt).toBeNull();
  });

  it("a trial purchase records the trial end", () => {
    const d = decideEvent(sample("trial_started"), OPTS);
    expect(d.action).toBe("grant");
    expect(d.trialEndsAt).toBe(d.expiresAt);
    expect(d.sourceRef).toBe("PRODUCTION/PLAY_STORE/com.subscription.yearly");
  });

  for (const name of [
    "renewal",
    "uncancellation",
    "subscription_extended",
    "refund_reversed",
  ] as const) {
    it(`${samples[name].event.type} grants until the event's expiration`, () => {
      const d = decideEvent(sample(name), OPTS);
      expect(d.action).toBe("grant");
      expect(d.expiresAt).toBe(new Date(samples[name].event.expiration_at_ms).toISOString());
    });
  }

  it("a subscription event without an expiration grants nothing", () => {
    const d = decideEvent(sample("renewal", { expiration_at_ms: null }), OPTS);
    expect(d).toMatchObject({ action: "none", reason: "no_expiration" });
  });

  it("NON_RENEWING_PURCHASE (lifetime) grants with no end and no renewal", () => {
    const d = decideEvent(sample("non_renewing_purchase"), OPTS);
    expect(d).toMatchObject({ action: "grant", expiresAt: null, willRenew: false });
  });

  it("a purchase without the Companion entitlement grants nothing", () => {
    const d = decideEvent(sample("initial_purchase", { entitlement_ids: ["other"] }), OPTS);
    expect(d).toMatchObject({ action: "none", reason: "not_companion_entitlement" });
    const unmapped = decideEvent(sample("initial_purchase", { entitlement_ids: null }), OPTS);
    expect(unmapped.reason).toBe("not_companion_entitlement");
  });

  it("the deprecated entitlement_id alone grants nothing", () => {
    const d = decideEvent(
      sample("initial_purchase", { entitlement_id: "companion", entitlement_ids: [] }),
      OPTS,
    );
    expect(d.action).toBe("none");
  });
});

describe("decideEvent: cancellations, refunds and expiry", () => {
  it("CANCELLATION (unsubscribe) keeps access until the period ends", () => {
    const d = decideEvent(sample("cancellation"), OPTS);
    expect(d).toMatchObject({ action: "keep", willRenew: false });
    expect(decideEvent(sample("trial_cancelled"), OPTS).action).toBe("keep");
  });

  it("CANCELLATION with reason CUSTOMER_SUPPORT (refund) revokes", () => {
    expect(decideEvent(sample("refund"), OPTS).action).toBe("revoke");
  });

  it("a negative price on CANCELLATION is a refund too", () => {
    const d = decideEvent(sample("cancellation", { cancel_reason: "UNKNOWN", price: -4.99 }), OPTS);
    expect(d.action).toBe("revoke");
  });

  it("EXPIRATION revokes", () => {
    const d = decideEvent(sample("expiration"), OPTS);
    expect(d.action).toBe("revoke");
    expect(d.sourceRef).toBe("PRODUCTION/APP_STORE/com.subscription.weekly");
  });

  it("BILLING_ISSUE keeps access through the grace period", () => {
    const d = decideEvent(sample("billing_issue"), OPTS);
    expect(d.action).toBe("grace");
    expect(d.expiresAt).toBe(
      new Date(samples.billing_issue.event.grace_period_expiration_at_ms).toISOString(),
    );
  });

  it("BILLING_ISSUE without a grace period keeps only the paid period", () => {
    const d = decideEvent(sample("billing_issue", { grace_period_expiration_at_ms: null }), OPTS);
    expect(d.expiresAt).toBe(new Date(samples.billing_issue.event.expiration_at_ms).toISOString());
  });
});

describe("decideEvent: sandbox", () => {
  it("a sandbox purchase grants nothing by default", () => {
    const d = decideEvent(sample("initial_purchase", { environment: "SANDBOX" }), OPTS);
    expect(d).toMatchObject({ action: "none", reason: "sandbox_not_allowed" });
  });

  it("a sandbox purchase grants with the switch on, as its own row", () => {
    const d = decideEvent(sample("initial_purchase", { environment: "SANDBOX" }), {
      ...OPTS,
      allowSandbox: true,
    });
    expect(d.action).toBe("grant");
    expect(d.sourceRef).toBe("SANDBOX/APP_STORE/com.subscription.weekly");
  });

  it("a sandbox expiration is applied even with the switch off", () => {
    expect(decideEvent(sample("expiration", { environment: "SANDBOX" }), OPTS).action).toBe(
      "revoke",
    );
  });

  it("a missing or unknown environment grants nothing", () => {
    for (const environment of [undefined, null, "STAGING"]) {
      const d = decideEvent(sample("initial_purchase", { environment }), OPTS);
      expect(d).toMatchObject({ action: "none", reason: "unknown_environment" });
    }
  });

  it("a TEST_STORE purchase claiming production grants nothing", () => {
    const d = decideEvent(sample("initial_purchase", { store: "TEST_STORE" }), OPTS);
    expect(d.action).toBe("none");
  });
});

describe("decideEvent: users and transfers", () => {
  it("finds the Supabase id among aliases when app_user_id is anonymous", () => {
    const d = decideEvent(
      sample("cancellation", {
        app_user_id: "$RCAnonymousID:12345678-1234-1234-1234-123456789123",
        aliases: ["$RCAnonymousID:12345678-1234-ABCD-1234-123456789123", USER],
      }),
      OPTS,
    );
    expect(d.userIds).toEqual([USER]);
  });

  it("an anonymous-only customer has no Supabase id", () => {
    const anon = decideEvent(
      sample("initial_purchase", {
        app_user_id: "$RCAnonymousID:8069238d6049ce87cc529853916d624c",
      }),
      OPTS,
    );
    expect(anon.action).toBe("grant");
    expect(anon.userIds).toEqual([]);
  });

  it("TRANSFER moves from transferred_from to transferred_to", () => {
    const from = "00005a1c-6091-4f81-be77-f0a83a271ab6";
    const d = decideEvent(
      sample("transfer", { event_timestamp_ms: NOW, transferred_to: [USER] }),
      OPTS,
    );
    expect(d).toMatchObject({ action: "transfer", userIds: [USER], fromUserIds: [from] });
  });

  it("a sandbox TRANSFER with the switch off only takes access away", () => {
    const d = decideEvent(
      sample("transfer", {
        event_timestamp_ms: NOW,
        environment: "SANDBOX",
        transferred_to: [USER],
      }),
      OPTS,
    );
    expect(d.userIds).toEqual([]);
    expect(d.fromUserIds.length).toBe(1);
  });
});

describe("decideEvent: events that change nothing", () => {
  const cases: [SampleName, string][] = [
    ["product_change", "no_access_change"],
    ["subscription_paused", "no_access_change"],
    ["invoice_issuance", "no_access_change"],
    ["virtual_currency_transaction", "no_access_change"],
    ["experiment_enrollment", "no_access_change"],
    ["purchase_redeemed", "no_access_change"],
    ["temporary_entitlement_grant", "temporary_grant_not_applied"],
  ];
  for (const [name, reason] of cases) {
    it(`${samples[name].event.type} -> ${reason}`, () => {
      expect(decideEvent(sample(name, { event_timestamp_ms: NOW }), OPTS)).toMatchObject({
        action: "none",
        reason,
      });
    });
  }

  it("TEST, SUBSCRIBER_ALIAS, price consent and unknown types change nothing", () => {
    for (const type of [
      "TEST",
      "SUBSCRIBER_ALIAS",
      "PRICE_INCREASE_CONSENT_REQUIRED",
      "PRICE_INCREASE_CONSENT_APPROVED",
      "SOMETHING_NEW",
    ]) {
      expect(decideEvent(sample("initial_purchase", { type }), OPTS).action).toBe("none");
    }
  });

  it("the old trial event names are not webhook events", () => {
    for (const type of ["TRIAL_STARTED", "TRIAL_CONVERTED", "TRIAL_CANCELLED"]) {
      const d = decideEvent(sample("trial_started", { type }), OPTS);
      expect(d).toMatchObject({ action: "none", reason: "unknown_type" });
    }
  });

  it("an event stamped far in the future changes nothing", () => {
    const d = decideEvent(sample("initial_purchase", { event_timestamp_ms: NOW + 2 * DAY }), OPTS);
    expect(d).toMatchObject({ action: "none", reason: "future_timestamp" });
  });
});

describe("webhook authentication", () => {
  it("safeEqual matches only the exact value", async () => {
    expect(await safeEqual("Bearer abc", "Bearer abc")).toBe(true);
    expect(await safeEqual("Bearer abd", "Bearer abc")).toBe(false);
    expect(await safeEqual("Bearer ab", "Bearer abc")).toBe(false);
    expect(await safeEqual("", "Bearer abc")).toBe(false);
  });

  async function sign(secret: string, t: number, body: string): Promise<string> {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`));
    return Buffer.from(sig).toString("hex");
  }

  it("verifySignature follows the documented t=,v1= scheme", async () => {
    const body = JSON.stringify(samples.initial_purchase);
    const t = 1_764_590_400;
    const v1 = await sign("whsec", t, body);
    expect(await verifySignature(`t=${t},v1=${v1}`, body, "whsec", t + 10)).toBe(true);
    expect(await verifySignature(`t=${t},v1=${v1}`, body + " ", "whsec", t)).toBe(false);
    expect(await verifySignature(`t=${t},v1=${v1}`, body, "other", t)).toBe(false);
    expect(await verifySignature(`t=${t},v1=${v1}`, body, "whsec", t + 301)).toBe(false);
    expect(await verifySignature(`v1=${v1}`, body, "whsec", t)).toBe(false);
    expect(await verifySignature(null, body, "whsec", t)).toBe(false);
  });
});

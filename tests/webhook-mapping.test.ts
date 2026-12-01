import { describe, expect, it } from "bun:test";
import { subscriptionToEntitlement } from "../src/lib/stripe.server";

const NOW = "2026-06-18T12:00:00.000Z";
const periodEnd = 1_800_000_000; // epoch seconds

describe("subscriptionToEntitlement (Stripe)", () => {
  it("active subscription → companion with period end as expiry", () => {
    const f = subscriptionToEntitlement({
      sub: {
        status: "active",
        current_period_end: periodEnd,
        items: { data: [{ price: { id: "price_123" } }] },
      },
      deleted: false,
      nowIso: NOW,
    });
    expect(f.tier).toBe("companion");
    expect(f.expires_at).toBe(new Date(periodEnd * 1000).toISOString());
    expect(f.product_id).toBe("price_123");
  });

  it("trialing subscription → companion and carries trial_ends_at", () => {
    const trialEnd = 1_750_000_000;
    const f = subscriptionToEntitlement({
      sub: { status: "trialing", current_period_end: periodEnd, trial_end: trialEnd },
      deleted: false,
      nowIso: NOW,
    });
    expect(f.tier).toBe("companion");
    expect(f.trial_ends_at).toBe(new Date(trialEnd * 1000).toISOString());
  });

  it("past_due (grace) keeps companion", () => {
    const f = subscriptionToEntitlement({
      sub: { status: "past_due", current_period_end: periodEnd },
      deleted: false,
      nowIso: NOW,
    });
    expect(f.tier).toBe("companion");
  });

  it("canceled status → free, expires now", () => {
    const f = subscriptionToEntitlement({
      sub: { status: "canceled", current_period_end: periodEnd },
      deleted: false,
      nowIso: NOW,
    });
    expect(f.tier).toBe("free");
    expect(f.expires_at).toBe(NOW);
  });

  it("deleted event → free regardless of status", () => {
    const f = subscriptionToEntitlement({
      sub: { status: "active", current_period_end: periodEnd },
      deleted: true,
      nowIso: NOW,
    });
    expect(f.tier).toBe("free");
    expect(f.expires_at).toBe(NOW);
  });

  it("reads item-level period end when top-level is absent", () => {
    const f = subscriptionToEntitlement({
      sub: { status: "active", items: { data: [{ current_period_end: periodEnd }] } },
      deleted: false,
      nowIso: NOW,
    });
    expect(f.expires_at).toBe(new Date(periodEnd * 1000).toISOString());
  });
});

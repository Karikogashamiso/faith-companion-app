import { describe, expect, it } from "bun:test";
import {
  alwaysFree,
  companionBenefits,
  companionStatus,
  purchaseLabel,
  renewalTerms,
  subscriptionLine,
} from "../src/lib/companion-offer";
import { AI_DAILY_LIMITS } from "../supabase/functions/_shared/ai-limits.ts";
import { ACTIVE_PLAN_LIMIT } from "../src/lib/reading-plans";

describe("companionBenefits", () => {
  it("states both daily study numbers from the server's limits", () => {
    const [ai] = companionBenefits({ listen: false });
    expect(ai).toContain(String(AI_DAILY_LIMITS.ask.companion));
    expect(ai).toContain(String(AI_DAILY_LIMITS.ask.free));
  });
  it("lists audio only while the Listen screen is on", () => {
    expect(companionBenefits({ listen: false }).some((b) => /audio/i.test(b))).toBe(false);
    expect(companionBenefits({ listen: true }).some((b) => /audio/i.test(b))).toBe(true);
  });
  it("states how many plans Companion follows at once", () => {
    expect(companionBenefits({ listen: false })).toContain(
      `Follow up to ${ACTIVE_PLAN_LIMIT.companion} reading plans at once, each with its own day`,
    );
  });
  it("promises nothing that is not built", () => {
    const all = companionBenefits({ listen: true }).join(" ");
    expect(all).not.toMatch(/leader|early access|multiple|notes/i);
  });
});

describe("alwaysFree", () => {
  it("states the free daily study number", () => {
    expect(alwaysFree().join(" ")).toContain(`${AI_DAILY_LIMITS.ask.free} AI study questions`);
  });
});

describe("purchaseLabel", () => {
  it("names the trial when there is one", () => {
    expect(purchaseLabel(7)).toBe("Start 7-day free trial");
    expect(purchaseLabel(null)).toBe("Subscribe");
  });
});

describe("renewalTerms", () => {
  it("says the plan renews at its price and where to cancel", () => {
    const text = renewalTerms({
      price: "$39.99",
      period: "year",
      trialDays: null,
      platform: "ios",
    });
    expect(text).toContain("Renews automatically at $39.99 a year");
    expect(text).toContain("App Store");
    expect(text).not.toMatch(/trial/i);
  });
  it("mentions the trial only when the plan has one", () => {
    const text = renewalTerms({
      price: "$4.99",
      period: "month",
      trialDays: 7,
      platform: "android",
    });
    expect(text).toContain("Free for 7 days, then $4.99 a month");
    expect(text).toContain("Google Play");
  });
});

describe("companionStatus", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  const base = {
    isCompanion: true,
    tier: "companion",
    trial_ends_at: null,
    expires_at: null,
    willRenew: null,
  };
  it("is null without Companion", () => {
    expect(companionStatus(null, now)).toBeNull();
    expect(companionStatus({ ...base, isCompanion: false }, now)).toBeNull();
  });
  it("tells a gift, a running trial and a paid subscription apart", () => {
    expect(companionStatus({ ...base, tier: "companion_gift" }, now)).toBe("Gift");
    expect(companionStatus({ ...base, trial_ends_at: "2026-12-10T00:00:00Z" }, now)).toBe(
      "Free trial",
    );
    expect(companionStatus({ ...base, trial_ends_at: "2026-11-01T00:00:00Z" }, now)).toBe("Active");
    expect(companionStatus(base, now)).toBe("Active");
  });
  it("shows the end date of a subscription or trial that won't renew", () => {
    const ending = { ...base, expires_at: "2026-12-20T12:00:00Z", willRenew: false };
    expect(companionStatus(ending, now)).toBe("Ends Dec 20");
    expect(companionStatus({ ...ending, trial_ends_at: "2026-12-20T12:00:00Z" }, now)).toBe(
      "Ends Dec 20",
    );
    expect(companionStatus({ ...ending, tier: "companion_gift" }, now)).toBe("Gift");
  });
  it("keeps the plain status when renewal is on or not known", () => {
    const paid = { ...base, expires_at: "2026-12-20T12:00:00Z" };
    expect(companionStatus({ ...paid, willRenew: true }, now)).toBe("Active");
    expect(companionStatus(paid, now)).toBe("Active");
    expect(companionStatus({ ...base, willRenew: false }, now)).toBe("Active");
  });
});

describe("subscriptionLine", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  const paid = {
    isCompanion: true,
    tier: "companion",
    trial_ends_at: null,
    expires_at: "2027-01-04T12:00:00Z",
    willRenew: null,
  };
  const trial = {
    ...paid,
    trial_ends_at: "2026-12-11T12:00:00Z",
    expires_at: "2026-12-11T12:00:00Z",
  };

  it("leaves a gift as it was", () => {
    const gift = { ...paid, tier: "companion_gift", willRenew: false };
    expect(subscriptionLine(gift, now)).toBe("Companion was given to you as a gift.");
  });
  it("says whether a trial goes on to a paid plan", () => {
    expect(subscriptionLine({ ...trial, willRenew: true }, now)).toBe(
      "Your free trial runs until December 11, 2026.",
    );
    expect(subscriptionLine(trial, now)).toBe("Your free trial runs until December 11, 2026.");
    expect(subscriptionLine({ ...trial, willRenew: false }, now)).toBe(
      "Your free trial ends December 11, 2026. It won't renew.",
    );
  });
  it("says whether a paid period renews or ends", () => {
    expect(subscriptionLine({ ...paid, willRenew: true }, now)).toBe("Renews on January 4, 2027.");
    expect(subscriptionLine({ ...paid, willRenew: false }, now)).toBe(
      "Ends on January 4, 2027. It won't renew.",
    );
    expect(subscriptionLine(paid, now)).toBe("Current period ends January 4, 2027.");
  });
  it("names no date that has passed or does not exist", () => {
    expect(subscriptionLine({ ...paid, expires_at: null, willRenew: false }, now)).toBeNull();
    expect(subscriptionLine({ ...paid, expires_at: "2026-12-01T12:00:00Z" }, now)).toBeNull();
    expect(
      subscriptionLine({ ...trial, trial_ends_at: "2026-12-01T12:00:00Z", willRenew: true }, now),
    ).toBe("Renews on December 11, 2026.");
  });
});

import { describe, expect, it } from "bun:test";
import {
  alwaysFree,
  companionBenefits,
  companionStatus,
  purchaseLabel,
  renewalTerms,
} from "../src/lib/companion-offer";
import { AI_DAILY_LIMITS } from "../supabase/functions/_shared/ai-limits.ts";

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
  const base = { isCompanion: true, tier: "companion", trial_ends_at: null };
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
});

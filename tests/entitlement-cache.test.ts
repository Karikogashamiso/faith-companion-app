import { describe, expect, it } from "bun:test";
import type { Entitlement } from "../src/hooks/use-entitlement";
import { entitlementFromSaved, type SavedEntitlement } from "../src/lib/entitlement-cache";

const NOW = Date.parse("2026-12-10T12:00:00Z");

const companion = (expires_at: string | null): Entitlement => ({
  tier: "companion",
  trial_ends_at: null,
  expires_at,
  isCompanion: true,
  storeSubscriptions: ["APP_STORE"],
  willRenew: true,
});

const saved = (userId: string, entitlement: Entitlement): SavedEntitlement => ({
  userId,
  savedAt: "2026-12-09T12:00:00Z",
  entitlement,
});

describe("entitlementFromSaved", () => {
  it("gives the saved access to the user it was saved for", () => {
    const access = companion("2027-01-09T12:00:00Z");
    expect(entitlementFromSaved(saved("u1", access), "u1", NOW)).toEqual(access);
  });

  it("gives nothing to another user", () => {
    expect(entitlementFromSaved(saved("u1", companion(null)), "u2", NOW)).toBeNull();
  });

  it("gives nothing when nothing was saved", () => {
    expect(entitlementFromSaved(null, "u1", NOW)).toBeNull();
  });

  it("keeps access without an end date", () => {
    expect(entitlementFromSaved(saved("u1", companion(null)), "u1", NOW)?.isCompanion).toBe(true);
  });

  it("ends Companion at its end date, as the server does", () => {
    const access = entitlementFromSaved(saved("u1", companion("2026-12-10T12:00:00Z")), "u1", NOW);
    expect(access?.isCompanion).toBe(false);
    expect(access?.tier).toBe("free");
    expect(access?.storeSubscriptions).toEqual([]);
  });

  it("keeps a free user free", () => {
    const free: Entitlement = {
      tier: "free",
      trial_ends_at: null,
      expires_at: null,
      isCompanion: false,
      storeSubscriptions: [],
      willRenew: null,
    };
    expect(entitlementFromSaved(saved("u1", free), "u1", NOW)).toEqual(free);
  });
});

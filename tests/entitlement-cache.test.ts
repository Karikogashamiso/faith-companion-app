import { describe, expect, it, spyOn } from "bun:test";
import type { Entitlement } from "../src/hooks/use-entitlement";
import {
  entitlementFromSaved,
  showSavedThenServer,
  type SavedEntitlement,
} from "../src/lib/entitlement-cache";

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

  it("ends Companion when the device clock is earlier than the moment it was saved", () => {
    const back = { ...saved("u1", companion(null)), savedAt: "2026-12-11T12:00:00Z" };
    const access = entitlementFromSaved(back, "u1", NOW);
    expect(access?.isCompanion).toBe(false);
    expect(access?.tier).toBe("free");
  });

  it("ends Companion when the saved time cannot be read", () => {
    const broken = { ...saved("u1", companion(null)), savedAt: "not a date" };
    expect(entitlementFromSaved(broken, "u1", NOW)?.isCompanion).toBe(false);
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

describe("showSavedThenServer", () => {
  const savedAccess = companion(null);
  const serverAccess = { ...companion(null), tier: "companion_gift" as const };

  it("shows the saved access before the server answers", async () => {
    const shown: Entitlement[] = [];
    let answer: (e: Entitlement) => void = () => {};
    const done = showSavedThenServer(
      "u1",
      () => new Promise<Entitlement>((resolve) => (answer = resolve)),
      (e) => shown.push(e),
      () => savedAccess,
    );
    expect(shown).toEqual([savedAccess]);
    answer(serverAccess);
    await done;
    expect(shown).toEqual([savedAccess, serverAccess]);
  });

  it("asks the saved access for the same user", async () => {
    const asked: string[] = [];
    await showSavedThenServer(
      "u1",
      async () => serverAccess,
      () => {},
      (userId) => {
        asked.push(userId);
        return null;
      },
    );
    expect(asked).toEqual(["u1"]);
  });

  it("keeps the saved access when the server call fails", async () => {
    const logged = spyOn(console, "error").mockImplementation(() => {});
    const shown: Entitlement[] = [];
    await showSavedThenServer(
      "u1",
      () => Promise.reject(new Error("Failed to fetch")),
      (e) => shown.push(e),
      () => savedAccess,
    );
    expect(shown).toEqual([savedAccess]);
    logged.mockRestore();
  });

  it("shows only the server's answer when nothing is saved", async () => {
    const shown: Entitlement[] = [];
    await showSavedThenServer(
      "u1",
      async () => serverAccess,
      (e) => shown.push(e),
      () => null,
    );
    expect(shown).toEqual([serverAccess]);
  });
});

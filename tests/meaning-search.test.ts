import { describe, expect, it } from "bun:test";
import { meaningSearchNote } from "../src/lib/meaning-search";
import { embeddingBlockedBy } from "../supabase/functions/_shared/embedding-gate.ts";

describe("meaning search with AI off", () => {
  it("never sends a query to the provider while the user has AI off", () => {
    expect(embeddingBlockedBy({ aiEnabled: false, configured: true })).toBe("ai_off");
    expect(embeddingBlockedBy({ aiEnabled: false, configured: false })).toBe("ai_off");
  });

  it("sends it only with AI on and a configured provider", () => {
    expect(embeddingBlockedBy({ aiEnabled: true, configured: false })).toBe("unavailable");
    expect(embeddingBlockedBy({ aiEnabled: true, configured: true })).toBeNull();
  });

  it("says plainly that keyword results come from AI being off, and where to turn it on", () => {
    expect(meaningSearchNote("ai_off")).toContain("AI is off");
    expect(meaningSearchNote("ai_off")).toContain("Settings");
    expect(meaningSearchNote("limit")).toContain("today's meaning searches");
    expect(meaningSearchNote(null)).toBeNull();
    expect(meaningSearchNote(undefined)).toBeNull();
  });
});

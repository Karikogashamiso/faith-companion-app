import { describe, expect, it } from "bun:test";
import { resolveVersionId, sortVersions } from "../src/lib/bible-versions";
import type { SupabaseClient } from "../supabase/functions/_shared/deps.ts";
import { resolveUserVersionId } from "../supabase/functions/_shared/user-version.ts";

const v = (abbreviation: string) => ({
  id: `id-${abbreviation}`,
  name: abbreviation,
  abbreviation,
  language: "en",
});

// What versions_with_content() returns: ordered by abbreviation, with a language column.
const withContent = ["AKJV", "ASV", "BSB", "JPS", "KJV", "WEB", "WEBBE"].map(v);

function fakeDb(result: { data: unknown; error: unknown }) {
  const calls: string[] = [];
  const db = {
    rpc: async (name: string) => {
      calls.push(name);
      return result;
    },
  } as unknown as SupabaseClient;
  return { db, calls };
}

describe("resolveUserVersionId", () => {
  it("keeps a default that has verses", async () => {
    const { db, calls } = fakeDb({ data: withContent, error: null });
    expect(await resolveUserVersionId(db, "id-JPS")).toBe("id-JPS");
    expect(calls).toEqual(["versions_with_content"]);
  });

  it("falls back to the app's first version for a default without verses", async () => {
    const { db } = fakeDb({ data: withContent, error: null });
    expect(await resolveUserVersionId(db, "id-NIV")).toBe("id-KJV");
    expect(await resolveUserVersionId(db, null)).toBe("id-KJV");
  });

  it("gives the same answer as the app for the same profile", async () => {
    const { db } = fakeDb({ data: withContent, error: null });
    const appPickable = sortVersions(withContent);
    for (const preferred of [null, "id-NIV", "id-WEB", "id-AKJV", "id-gone"]) {
      expect(await resolveUserVersionId(db, preferred)).toBe(
        resolveVersionId(preferred, appPickable)!,
      );
    }
  });

  it("fails as internal when the list cannot be read or is empty", async () => {
    await expect(
      resolveUserVersionId(fakeDb({ data: null, error: new Error("db down") }).db, null),
    ).rejects.toMatchObject({ code: "internal" });
    await expect(
      resolveUserVersionId(fakeDb({ data: [], error: null }).db, "id-WEB"),
    ).rejects.toMatchObject({ code: "internal" });
  });
});

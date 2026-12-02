import { describe, expect, it } from "bun:test";
import {
  VERSION_DISPLAY_ORDER,
  isPickable,
  resolveVersionId,
  sortVersions,
} from "../src/lib/bible-versions";

const v = (abbreviation: string) => ({
  id: `id-${abbreviation}`,
  name: abbreviation,
  abbreviation,
});

describe("sortVersions", () => {
  it("puts the catalog in display order", () => {
    const shuffled = [...VERSION_DISPLAY_ORDER].reverse().map(v);
    expect(sortVersions(shuffled).map((x) => x.abbreviation)).toEqual([...VERSION_DISPLAY_ORDER]);
  });

  it("puts unknown versions after the known ones, alphabetically", () => {
    const sorted = sortVersions([v("ZZZ"), v("WEB"), v("AAA"), v("KJV")]);
    expect(sorted.map((x) => x.abbreviation)).toEqual(["KJV", "WEB", "AAA", "ZZZ"]);
  });

  it("does not change its input", () => {
    const input = [v("WEB"), v("KJV")];
    sortVersions(input);
    expect(input.map((x) => x.abbreviation)).toEqual(["WEB", "KJV"]);
  });
});

describe("resolveVersionId", () => {
  const pickable = sortVersions([v("WEB"), v("KJV"), v("BSB")]);

  it("keeps a preferred version that has text", () => {
    expect(resolveVersionId("id-BSB", pickable)).toBe("id-BSB");
  });

  it("falls back to the first pickable version for a version without text", () => {
    expect(resolveVersionId("id-NIV", pickable)).toBe("id-KJV");
  });

  it("falls back when there is no preference", () => {
    expect(resolveVersionId(null, pickable)).toBe("id-KJV");
    expect(resolveVersionId(undefined, pickable)).toBe("id-KJV");
  });

  it("returns null when nothing can be picked", () => {
    expect(resolveVersionId("id-WEB", [])).toBeNull();
  });
});

describe("isPickable", () => {
  it("is true only for listed versions", () => {
    const pickable = [v("WEB")];
    expect(isPickable("id-WEB", pickable)).toBe(true);
    expect(isPickable("id-NIV", pickable)).toBe(false);
    expect(isPickable(null, pickable)).toBe(false);
  });
});

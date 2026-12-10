import { describe, expect, it } from "bun:test";
import { verseTextSize } from "../src/lib/verse-card";

describe("verseTextSize", () => {
  it("keeps the large size for short and typical verses", () => {
    expect(verseTextSize("Jesus wept.")).toBe("text-xl");
    expect(verseTextSize("x".repeat(160))).toBe("text-xl");
  });

  it("steps down for long verses", () => {
    expect(verseTextSize("x".repeat(161))).toBe("text-lg");
    expect(verseTextSize("x".repeat(320))).toBe("text-lg");
  });

  it("steps down again for the longest verses", () => {
    expect(verseTextSize("x".repeat(321))).toBe("text-base");
    expect(verseTextSize("x".repeat(546))).toBe("text-base");
  });
});

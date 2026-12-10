import { describe, expect, it } from "bun:test";
import { FEATURES } from "../src/lib/features";

describe("FEATURES", () => {
  it("shows Listen now that its tracks are recorded", () => {
    expect(FEATURES.listen).toBe(true);
  });
});

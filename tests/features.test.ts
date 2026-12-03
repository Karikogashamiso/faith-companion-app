import { describe, expect, it } from "bun:test";
import { FEATURES } from "../src/lib/features";

describe("FEATURES", () => {
  it("keeps Listen off until its tracks have recordings", () => {
    expect(FEATURES.listen).toBe(false);
  });
});

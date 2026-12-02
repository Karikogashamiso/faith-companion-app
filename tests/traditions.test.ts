import { describe, expect, it } from "bun:test";
import { Constants } from "../src/integrations/supabase/types";
import { OFFERED_TRADITIONS, SETTINGS_TRADITIONS, TRADITION_LABELS } from "../src/lib/traditions";

describe("tradition labels", () => {
  it("names every value of the tradition enum", () => {
    expect(Object.keys(TRADITION_LABELS).sort()).toEqual(
      [...Constants.public.Enums.tradition].sort(),
    );
  });

  it("calls the default answer what onboarding calls it", () => {
    expect(TRADITION_LABELS.unspecified).toBe("Just exploring");
    expect(TRADITION_LABELS.non_denominational).toBe("Non-denominational");
  });

  it("gives each tradition its own name", () => {
    const labels = Object.values(TRADITION_LABELS);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("lets Settings show any answer onboarding can save", () => {
    for (const t of OFFERED_TRADITIONS) expect(SETTINGS_TRADITIONS).toContain(t);
    expect(SETTINGS_TRADITIONS).toContain("other");
    expect(OFFERED_TRADITIONS).not.toContain("other");
  });
});

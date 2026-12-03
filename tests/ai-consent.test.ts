import { describe, expect, it } from "bun:test";
import { aiEnabledPatch, canLeaveAiStep, isAiOn, savedAiChoice } from "../src/lib/ai-consent";

describe("AI consent", () => {
  it("counts only a stored true as AI on", () => {
    expect(isAiOn(true)).toBe(true);
    for (const v of [false, null, undefined, "true", 1]) expect(isAiOn(v)).toBe(false);
  });

  it("starts the AI step with nothing chosen, also for progress saved by older versions", () => {
    expect(savedAiChoice(null)).toBeNull();
    expect(savedAiChoice({})).toBeNull();
    expect(savedAiChoice({ step: 1, ai_enabled: true })).toBeNull();
    expect(savedAiChoice({ ai_choice: null })).toBeNull();
  });

  it("keeps an answer the person gave", () => {
    expect(savedAiChoice({ ai_choice: true })).toBe(true);
    expect(savedAiChoice({ ai_choice: false })).toBe(false);
  });

  it("writes ai_enabled only for an answer, so skipping never turns AI on", () => {
    expect(aiEnabledPatch(null)).toEqual({});
    expect(aiEnabledPatch(true)).toEqual({ ai_enabled: true });
    expect(aiEnabledPatch(false)).toEqual({ ai_enabled: false });
  });

  it("lets the person leave the AI step only after Yes or No", () => {
    expect(canLeaveAiStep(null)).toBe(false);
    expect(canLeaveAiStep(true)).toBe(true);
    expect(canLeaveAiStep(false)).toBe(true);
  });
});

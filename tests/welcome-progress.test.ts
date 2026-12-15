import { describe, expect, it } from "bun:test";
import { saveLatest } from "../src/lib/save-latest";
import { resumeWelcome, welcomeDonePatch, welcomeStepPatch } from "../src/lib/welcome-progress";

const profile = { tradition: null, ai_enabled: false };

describe("resumeWelcome", () => {
  it("starts at the first step with the profile's tradition", () => {
    expect(resumeWelcome({ ...profile, tradition: "catholic" }, {})).toEqual({
      step: 0,
      tradition: "catholic",
      aiChoice: null,
      planId: null,
    });
  });

  it("resumes the saved step with its answers", () => {
    const saved = { step: 1, tradition: "baptist", ai_choice: false, plan_id: "p" } as const;
    expect(resumeWelcome({ ...profile, tradition: "baptist" }, saved)).toEqual({
      step: 1,
      tradition: "baptist",
      aiChoice: false,
      planId: "p",
    });
  });

  it("keeps a tradition picked but not yet confirmed", () => {
    const saved = { step: 0, tradition: "lutheran" } as const;
    expect(resumeWelcome({ ...profile, tradition: "catholic" }, saved).tradition).toBe("lutheran");
  });

  it("takes what Settings changed since for the steps already left", () => {
    const saved = { step: 2, tradition: "baptist", ai_choice: true } as const;
    const resumed = resumeWelcome({ tradition: "orthodox", ai_enabled: false }, saved);
    expect(resumed.tradition).toBe("orthodox");
    expect(resumed.aiChoice).toBe(false);
  });

  it("asks again for a Yes while AI is off, and otherwise shows what the profile has", () => {
    const choice = (ai_choice: boolean, ai_enabled: boolean) =>
      [0, 1].map((step) => resumeWelcome({ ...profile, ai_enabled }, { step, ai_choice }).aiChoice);
    expect(choice(true, false)).toEqual([null, null]);
    expect(choice(true, true)).toEqual([true, true]);
    expect(choice(false, true)).toEqual([true, true]);
    expect(choice(false, false)).toEqual([false, false]);
  });

  it("keeps the AI step unanswered and the step in range", () => {
    expect(resumeWelcome({ ...profile, ai_enabled: true }, { step: 2 }).aiChoice).toBeNull();
    expect(resumeWelcome(profile, { step: 9 }).step).toBe(2);
  });
});

describe("what a step saves", () => {
  const answers = { step: 0, tradition: "baptist", aiChoice: true, planId: null } as const;

  it("puts an answer in the profile only once its step is left", () => {
    expect(welcomeStepPatch(answers)).toEqual({
      welcome_progress: { step: 0, tradition: "baptist", ai_choice: true, plan_id: null },
    });
    expect(welcomeStepPatch({ ...answers, step: 1 })).toMatchObject({ tradition: "baptist" });
    expect(welcomeStepPatch({ ...answers, step: 1 })).not.toHaveProperty("ai_enabled");
    expect(welcomeStepPatch({ ...answers, step: 2 })).toMatchObject({ ai_enabled: true });
  });

  it("turns AI off at once when the person goes back and changes Yes to No", () => {
    const left = welcomeStepPatch({ ...answers, step: 2 });
    const back = welcomeStepPatch({ ...answers, step: 1 });
    const changed = welcomeStepPatch({ ...answers, step: 1, aiChoice: false });
    expect({ ...left, ...back, ...changed }.ai_enabled).toBe(false);
    expect(welcomeStepPatch({ ...answers, aiChoice: false })).toMatchObject({ ai_enabled: false });
  });

  it("marks the end, and leaves AI as it is without an answer", () => {
    const done = welcomeDonePatch({ ...answers, aiChoice: null }, "2026-12-15T10:00:00Z");
    expect(done.welcome_progress.completed_at).toBe("2026-12-15T10:00:00Z");
    expect(done.tradition).toBe("baptist");
    expect(done).not.toHaveProperty("ai_enabled");
  });
});

describe("saveLatest", () => {
  it("never runs two saves at once and skips to the newest value", async () => {
    const finish: Array<() => void> = [];
    const saved: number[] = [];
    const steps = saveLatest<number>((value) => {
      saved.push(value);
      return new Promise<void>((resolve) => finish.push(resolve));
    });
    steps.push(1);
    steps.push(2);
    steps.push(3);
    expect(saved).toEqual([1]);
    finish[0]();
    await Bun.sleep(0);
    expect(saved).toEqual([1, 3]);
    finish[1]();
    await Bun.sleep(0);
    steps.push(4);
    expect(saved).toEqual([1, 3, 4]);
  });

  it("drops the waiting value", async () => {
    let finish = () => {};
    const saved: number[] = [];
    const steps = saveLatest<number>((value) => {
      saved.push(value);
      return new Promise<void>((resolve) => (finish = resolve));
    });
    steps.push(1);
    steps.push(2);
    steps.clear();
    finish();
    await Bun.sleep(0);
    expect(saved).toEqual([1]);
  });
});

import { describe, expect, it } from "bun:test";
import {
  ONBOARDING_STEPS,
  isOnboardingFinished,
  onboardingBackButtonGoesBack,
  onboardingHasBack,
  offersWelcomeSetUp,
  onboardingResumeStep,
  signedInPath,
  type OnboardingAnswers,
} from "../src/lib/onboarding";

const started: OnboardingAnswers = {
  completed_at: null,
  goal: null,
  journey_stage: null,
  struggles: [],
};

describe("signedInPath", () => {
  it("sends a user who finished or skipped onboarding to the app", () => {
    const done = { ...started, completed_at: "2026-12-01T10:00:00Z" };
    expect(isOnboardingFinished(done)).toBe(true);
    expect(signedInPath(done)).toBe("/home");
  });

  it("sends a user who has not finished to onboarding", () => {
    expect(signedInPath(null)).toBe("/onboarding");
    expect(signedInPath(started)).toBe("/onboarding");
    expect(signedInPath({ ...started, goal: "habit", journey_stage: "new" })).toBe("/onboarding");
  });
});

describe("onboardingResumeStep", () => {
  it("starts at the beginning without answers", () => {
    expect(onboardingResumeStep(null)).toBe(1);
    expect(onboardingResumeStep(started)).toBe(1);
  });

  it("resumes on the first question without an answer", () => {
    expect(onboardingResumeStep({ ...started, goal: "habit" })).toBe(3);
    expect(onboardingResumeStep({ ...started, goal: "habit", journey_stage: "new" })).toBe(5);
    expect(
      onboardingResumeStep({
        ...started,
        goal: "habit",
        journey_stage: "new",
        struggles: ["time"],
      }),
    ).toBe(6);
  });

  it("treats missing struggles like none chosen", () => {
    expect(
      onboardingResumeStep({ ...started, goal: "habit", journey_stage: "new", struggles: null }),
    ).toBe(5);
  });

  it("starts over when a finished user opens onboarding again", () => {
    expect(
      onboardingResumeStep({
        completed_at: "2026-12-01T10:00:00Z",
        goal: "habit",
        journey_stage: "new",
        struggles: ["time"],
      }),
    ).toBe(1);
  });
});

describe("onboardingHasBack", () => {
  it("goes back from every screen between the first and the offer", () => {
    for (let step = 2; step < ONBOARDING_STEPS; step++) {
      expect(onboardingHasBack(step)).toBe(true);
    }
  });

  it("has no way back on the first screen or the offer", () => {
    expect(onboardingHasBack(1)).toBe(false);
    expect(onboardingHasBack(ONBOARDING_STEPS)).toBe(false);
  });
});

describe("onboardingBackButtonGoesBack", () => {
  it("goes back from every screen after the first, the offer included", () => {
    for (let step = 2; step <= ONBOARDING_STEPS; step++) {
      expect(onboardingBackButtonGoesBack(step)).toBe(true);
    }
  });

  it("leaves the app from the first screen", () => {
    expect(onboardingBackButtonGoesBack(1)).toBe(false);
  });
});

describe("offersWelcomeSetUp", () => {
  const done = "2026-12-02T10:00:00Z";
  const fresh = { activePlanId: null, welcomeCompleted: false };

  it("is off after onboarding went past the tradition screen", () => {
    expect(
      offersWelcomeSetUp({ ...fresh, onboarding: { completed_at: done, journey_stage: "new" } }),
    ).toBe(false);
  });

  it("stays on for a user who skipped onboarding before it", () => {
    expect(
      offersWelcomeSetUp({ ...fresh, onboarding: { completed_at: done, journey_stage: null } }),
    ).toBe(true);
    expect(offersWelcomeSetUp({ ...fresh, onboarding: null })).toBe(true);
  });

  it("is off once a plan is active or the set-up was done", () => {
    const skipped = { completed_at: done, journey_stage: null };
    expect(offersWelcomeSetUp({ ...fresh, activePlanId: "p1", onboarding: skipped })).toBe(false);
    expect(offersWelcomeSetUp({ ...fresh, welcomeCompleted: true, onboarding: skipped })).toBe(
      false,
    );
  });
});

/** The long onboarding flow (`/onboarding`): ten screens, the offer last. */
export const ONBOARDING_STEPS = 10;

/** What the server keeps of a user's onboarding (`onboarding_answers`). */
export type OnboardingAnswers = {
  completed_at: string | null;
  goal: string | null;
  journey_stage: string | null;
  struggles: string[] | null;
};

export type SignedInPath = "/home" | "/onboarding";

/** Onboarding counts as finished once it was completed or skipped. */
export function isOnboardingFinished(answers: OnboardingAnswers | null): boolean {
  return Boolean(answers?.completed_at);
}

/** Where a signed-in user belongs: the app once onboarding is finished, onboarding until then. */
export function signedInPath(answers: OnboardingAnswers | null): SignedInPath {
  return isOnboardingFinished(answers) ? "/home" : "/onboarding";
}

/**
 * Whether Home offers the short `/welcome` set-up (tradition, AI, a first reading plan).
 * Not once a plan is active or that set-up was done, and not for a user who went through
 * onboarding past its tradition screen: onboarding already asked the tradition and the
 * AI choice. Onboarding's Skip also sets `completed_at`, so the journey stage (the
 * screen after the tradition) tells the two apart: a user who skipped before it, or
 * has no onboarding answers, still gets the set-up.
 */
export function offersWelcomeSetUp(state: {
  activePlanId: string | null;
  welcomeCompleted: boolean;
  onboarding: Pick<OnboardingAnswers, "completed_at" | "journey_stage"> | null;
}): boolean {
  if (state.activePlanId || state.welcomeCompleted) return false;
  const pastTradition = Boolean(state.onboarding?.completed_at && state.onboarding.journey_stage);
  return !pastTradition;
}

/**
 * The screen to resume on: the first question that has no saved answer. Only the goal
 * (screen 2), the journey stage (4) and the struggles (5) tell how far a user got; the
 * tradition (3) has a default and the daily time (6) is saved from the first screen, and
 * the screens after it ask nothing, so a user who got past the struggles resumes on 6.
 */
export function onboardingResumeStep(answers: OnboardingAnswers | null): number {
  if (!answers || isOnboardingFinished(answers) || !answers.goal) return 1;
  if (!answers.journey_stage) return 3;
  if (!answers.struggles?.length) return 5;
  return 6;
}

/**
 * Whether a screen shows the header arrow back to the one before: not the first screen,
 * and not the offer, which ends onboarding.
 */
export function onboardingHasBack(step: number): boolean {
  return step > 1 && step < ONBOARDING_STEPS;
}

/**
 * Whether the Android back button goes to the screen before: on every screen but the
 * first, the offer included, although the offer shows no arrow.
 */
export function onboardingBackButtonGoesBack(step: number): boolean {
  return step > 1 && step <= ONBOARDING_STEPS;
}

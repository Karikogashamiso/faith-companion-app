import { aiEnabledPatch, isAiOn, savedAiChoice, type AiChoice } from "./ai-consent";
import type { Tradition } from "./traditions";

/** The answers of the `/welcome` set-up and the step it is on (0 to 2). */
export type WelcomeAnswers = {
  step: number;
  tradition: Tradition;
  /** Null until the person picks Yes or No. */
  aiChoice: AiChoice;
  planId: string | null;
};

/** What `profiles.welcome_progress` keeps, so the set-up resumes on any device. */
export type WelcomeProgress = {
  step?: number;
  tradition?: Tradition;
  ai_choice?: boolean | null;
  plan_id?: string | null;
  completed_at?: string | null;
};

/**
 * Where the set-up resumes. The answers of the steps already left are in the profile, and
 * Settings may have changed them since, so there the profile wins over the saved progress.
 */
export function resumeWelcome(
  profile: { tradition: Tradition | null; ai_enabled: boolean | null },
  progress: WelcomeProgress,
): WelcomeAnswers {
  const step = Math.max(0, Math.min(2, progress.step ?? 0));
  const savedTradition = step > 0 ? null : progress.tradition;
  const savedChoice = savedAiChoice(progress);
  const aiOn = isAiOn(profile.ai_enabled);
  // Not confirmed yet, or turned off in Settings since: asked again, never turned on silently.
  const unconfirmedYes = step < 2 && savedChoice === true && !aiOn;
  return {
    step,
    tradition: savedTradition ?? profile.tradition ?? progress.tradition ?? "unspecified",
    aiChoice: savedChoice === null || unconfirmedYes ? null : aiOn,
    planId: progress.plan_id ?? null,
  };
}

/**
 * The profile after a step: the progress, and the answers of the steps already left. Only a
 * No to AI does not wait: the person may go back, change Yes to No and close the app.
 */
export function welcomeStepPatch({ step, tradition, aiChoice, planId }: WelcomeAnswers) {
  const progress: WelcomeProgress = { step, tradition, ai_choice: aiChoice, plan_id: planId };
  return {
    welcome_progress: progress,
    ...(step > 0 ? { tradition } : {}),
    ...(step > 1 || aiChoice === false ? aiEnabledPatch(aiChoice) : {}),
  };
}

/** The profile once the set-up is finished or skipped. */
export function welcomeDonePatch(answers: WelcomeAnswers, completedAt: string) {
  const { tradition, aiChoice } = answers;
  const { welcome_progress } = welcomeStepPatch(answers);
  return {
    welcome_progress: { ...welcome_progress, completed_at: completedAt },
    tradition,
    ...aiEnabledPatch(aiChoice),
  };
}

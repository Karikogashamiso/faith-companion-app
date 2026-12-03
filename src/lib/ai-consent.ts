/**
 * AI features are off until the person turns them on. These rules decide what the
 * welcome and onboarding AI step show and save.
 */

/** The answer on the AI step: yes, no, or not answered yet. */
export type AiChoice = boolean | null;

/** Whether a stored `profiles.ai_enabled` means AI is on. Anything but true is off. */
export function isAiOn(value: unknown): boolean {
  return value === true;
}

/**
 * The answer the person already gave on the welcome AI step, from the saved wizard
 * progress. Only `ai_choice` counts: older progress stored `ai_enabled` even when
 * nobody touched the step, so it is not an answer.
 */
export function savedAiChoice(progress: unknown): AiChoice {
  if (!progress || typeof progress !== "object") return null;
  const choice = (progress as { ai_choice?: unknown }).ai_choice;
  return typeof choice === "boolean" ? choice : null;
}

/**
 * What to write to the profile for an answer. No answer writes nothing: a person who
 * skips keeps AI off, and one who already turned it on in Settings keeps it on.
 */
export function aiEnabledPatch(choice: AiChoice): { ai_enabled?: boolean } {
  return choice === null ? {} : { ai_enabled: choice };
}

/** The AI step moves on only after Yes or No. */
export function canLeaveAiStep(choice: AiChoice): boolean {
  return choice !== null;
}

/** What turning AI on means, in the words of the welcome screen's privacy note. */
export const AI_ON_MEANS =
  "Your questions and answers are saved to your account, and each question is sent with the conversation so far to our AI provider to write the answer.";

/** Shown when an AI feature is opened while AI is off, on the way to Settings. */
export const AI_OFF_NOTICE = 'AI study is off. Turn on "Enable AI study" in Settings to use it.';

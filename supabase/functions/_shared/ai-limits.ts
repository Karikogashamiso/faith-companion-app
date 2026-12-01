// Daily caps per user for the AI features, counted in `public.ai_usage` (UTC days).
// Every tier has a hard cap. The numbers are product assumptions; change them here
// only. The web app imports this file to show what is left.
//
// ask       study assistant questions
// generate  reflection of the day and chapter explanations not served from the cache
// embed     meaning search and related verses that need an embedding call
// flag      answer reports
export const AI_DAILY_LIMITS = {
  ask: { free: 5, companion: 50 },
  generate: { free: 20, companion: 60 },
  embed: { free: 60, companion: 300 },
  flag: { free: 10, companion: 10 },
} as const;

export type AiQuotaKind = keyof typeof AI_DAILY_LIMITS;

// Output token caps per call.
export const MAX_OUTPUT_TOKENS = {
  ask: 900,
  devotional: 300,
  explainChapter: 400,
} as const;

// Study conversations: how much earlier conversation the model sees.
export const STUDY_HISTORY_TURNS = 4;
export const STUDY_HISTORY_CHARS_PER_MESSAGE = 2000;

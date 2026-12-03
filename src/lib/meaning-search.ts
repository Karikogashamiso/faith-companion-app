/** Why the meaning search answered with keyword matches (see `search-verses`). */
export type MeaningFallback = "ai_off" | "unavailable" | "limit" | null;

const FALLBACK_NOTES: Record<Exclude<MeaningFallback, null>, string> = {
  ai_off:
    "AI is off, so these are keyword matches. Turn on AI study in Settings to search by meaning.",
  unavailable: "Meaning search isn't available right now, so these are keyword matches.",
  limit: "You've used today's meaning searches, so these are keyword matches. It resets tomorrow.",
};

/** The line shown above meaning-search results that came from keywords; null when none. */
export function meaningSearchNote(fallback: MeaningFallback | undefined): string | null {
  return fallback ? (FALLBACK_NOTES[fallback] ?? null) : null;
}

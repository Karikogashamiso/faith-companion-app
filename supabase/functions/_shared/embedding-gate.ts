// No imports: the rule is shared with the unit tests.

/**
 * Why a meaning search fell back to keywords: the user has AI off, no provider, or the
 * daily cap.
 */
export type FallbackReason = "ai_off" | "unavailable" | "limit" | null;

/**
 * Whether a query may go to the provider at all, before the daily cap is counted:
 * never while the user has AI off, and not without a configured provider.
 */
export function embeddingBlockedBy(opts: {
  aiEnabled: boolean;
  configured: boolean;
}): FallbackReason {
  if (!opts.aiEnabled) return "ai_off";
  if (!opts.configured) return "unavailable";
  return null;
}

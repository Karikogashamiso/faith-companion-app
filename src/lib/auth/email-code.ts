/**
 * Codes from the confirmation and reset emails, typed in the app. Length and expiry
 * are set on the Auth server (`otp_length`, `otp_expiry` in supabase/config.toml and
 * the hosted project's email settings).
 */

export const EMAIL_CODE_LENGTH = 6;

/**
 * Seconds before another code may be sent. The Auth server refuses a new email sooner
 * than its minimum interval (60 seconds by default on the hosted project); waiting here
 * keeps "Send again" from hitting that limit.
 */
export const RESEND_COOLDOWN_SECONDS = 60;

/** The digits of what was typed or pasted ("123 456", "Code: 123456"), at most a full code. */
export function normalizeEmailCode(input: string): string {
  return input.replace(/\D/g, "").slice(0, EMAIL_CODE_LENGTH);
}

export function isCompleteEmailCode(code: string): boolean {
  return code.length === EMAIL_CODE_LENGTH && /^\d+$/.test(code);
}

/** Whole seconds left before another code may be sent; 0 when it may be sent now. */
export function secondsUntilResend(sentAt: number | null, now: number): number {
  if (sentAt === null) return 0;
  const left = sentAt + RESEND_COOLDOWN_SECONDS * 1000 - now;
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

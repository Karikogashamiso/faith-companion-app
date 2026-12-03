import { EMAIL_CODE_LENGTH } from "./email-code";
import { PASSWORD_MIN_LENGTH } from "./password";

/**
 * Every message the sign-in screens show. Raw provider or Auth server text never
 * reaches the screen: callers log the original error and show one of these.
 * Sign-up, sign-in and password reset answer the same way whether or not an
 * account exists for the email.
 */

export type OAuthProvider = "google" | "apple";

export const PROVIDER_NAMES: Record<OAuthProvider, string> = {
  google: "Google",
  apple: "Apple",
};

/** The parts of an Auth error the messages depend on. */
export type AuthErrorLike = { code?: string | null; status?: number | null; name?: string | null };

export const AUTH_MESSAGES = {
  generic: "Something went wrong. Please try again.",
  network: "We couldn't reach the server. Check your connection and try again.",
  tooManyRequests: "Too many attempts. Please wait a minute and try again.",

  signInFailed: "That email and password don't match. Try again, or reset your password.",
  emailNotConfirmed:
    "Please confirm your email first: enter the code we sent you, or send a new one.",
  weakPassword: `Choose a stronger password: at least ${PASSWORD_MIN_LENGTH} characters.`,
  samePassword: "Choose a password you haven't used for this account.",

  codeInvalid: "That code is wrong or has expired. Check the latest email, or send a new code.",
  codeIncomplete: `Enter all ${EMAIL_CODE_LENGTH} digits of the code.`,
  codeResent: "We've sent a new code. It can take a minute to arrive.",
  signUpCodeHint:
    "If this email can be used for a new account, a code is on its way. Already have an account? Go back and sign in.",
  resetCodeHint: "If there's an account for this email, a code is on its way.",

  linkInvalid:
    "This link has expired or was already used. You can ask for a new one on the sign-in screen.",
  linkIncomplete: "This link is incomplete. Open it again from your email, or ask for a new one.",
  linkOtherBrowser:
    "This link only works in the browser where you started. If it was confirming your email, you can sign in now; to reset your password, ask for a new link.",
  emailConfirmed: "Your email is confirmed. Welcome!",
  recoveryExpired: "Your reset link has expired. Ask for a new one.",
  passwordUpdated: "Your password has been changed.",

  oauthCancelled: "Sign-in was cancelled. You can try again or use your email.",
  oauthFailed: "We couldn't finish signing you in. Please try again or use your email.",
  oauthExpired:
    "That sign-in took too long or was started in another browser. Please start again here.",
} as const;

export function providerUnavailableMessage(provider: OAuthProvider): string {
  return `Signing in with ${PROVIDER_NAMES[provider]} isn't available right now. Please use your email.`;
}

function isNetworkError(error: AuthErrorLike): boolean {
  return error.name === "AuthRetryableFetchError" || error.status === 0;
}

function isRateLimited(error: AuthErrorLike): boolean {
  return error.status === 429 || error.code === "over_request_rate_limit";
}

function isWeakPassword(error: AuthErrorLike): boolean {
  return error.code === "weak_password" || error.name === "AuthWeakPasswordError";
}

/**
 * Sign-up. `null` means "answer as if it worked": an existing account, or a
 * confirmation email already on its way, must look the same as a new sign-up.
 */
export function signUpMessage(error: AuthErrorLike): string | null {
  if (
    error.code === "user_already_exists" ||
    error.code === "email_exists" ||
    error.code === "over_email_send_rate_limit"
  ) {
    return null;
  }
  if (isWeakPassword(error)) return AUTH_MESSAGES.weakPassword;
  if (isNetworkError(error)) return AUTH_MESSAGES.network;
  if (isRateLimited(error)) return AUTH_MESSAGES.tooManyRequests;
  return AUTH_MESSAGES.generic;
}

/**
 * Sign-in with email and password. Unknown email and wrong password read the
 * same; "not confirmed" is only ever returned for the right password.
 */
export function signInMessage(error: AuthErrorLike): string {
  if (error.code === "email_not_confirmed") return AUTH_MESSAGES.emailNotConfirmed;
  if (isNetworkError(error)) return AUTH_MESSAGES.network;
  if (isRateLimited(error)) return AUTH_MESSAGES.tooManyRequests;
  return AUTH_MESSAGES.signInFailed;
}

/**
 * Password reset request. `null` means "answer as if it worked": the per-email
 * send limit only ever applies to an existing account.
 */
export function resetRequestMessage(error: AuthErrorLike): string | null {
  if (error.code === "over_email_send_rate_limit") return null;
  if (isNetworkError(error)) return AUTH_MESSAGES.network;
  if (isRateLimited(error)) return AUTH_MESSAGES.tooManyRequests;
  return AUTH_MESSAGES.generic;
}

/**
 * A code from the confirmation or reset email. The Auth server answers a wrong code
 * and an expired one the same way (`otp_expired`), so the message covers both.
 */
export function emailCodeMessage(error: AuthErrorLike): string {
  if (isNetworkError(error)) return AUTH_MESSAGES.network;
  if (isRateLimited(error)) return AUTH_MESSAGES.tooManyRequests;
  return AUTH_MESSAGES.codeInvalid;
}

/**
 * Sending a new code. `null` means "answer as if it worked": the per-email send
 * limit only ever applies to an existing account.
 */
export function resendCodeMessage(error: AuthErrorLike): string | null {
  return resetRequestMessage(error);
}

/** Opening a confirmation or reset link. */
export function emailLinkMessage(error: AuthErrorLike): string {
  if (isNetworkError(error)) return AUTH_MESSAGES.network;
  if (isRateLimited(error)) return AUTH_MESSAGES.tooManyRequests;
  if (error.name === "AuthPKCECodeVerifierMissingError") return AUTH_MESSAGES.linkOtherBrowser;
  return AUTH_MESSAGES.linkInvalid;
}

/** Setting the new password in a recovery session. */
export function newPasswordMessage(error: AuthErrorLike): string {
  if (isWeakPassword(error)) return AUTH_MESSAGES.weakPassword;
  if (error.code === "same_password") return AUTH_MESSAGES.samePassword;
  if (isNetworkError(error)) return AUTH_MESSAGES.network;
  if (isRateLimited(error)) return AUTH_MESSAGES.tooManyRequests;
  if (
    error.code === "session_not_found" ||
    error.code === "session_expired" ||
    error.code === "reauthentication_needed" ||
    error.name === "AuthSessionMissingError" ||
    error.status === 401 ||
    error.status === 403
  ) {
    return AUTH_MESSAGES.recoveryExpired;
  }
  return AUTH_MESSAGES.generic;
}

/**
 * Onboarding's note on the other ways in. Signing in with Google or Apple later reaches
 * this same account only through Supabase's automatic linking by email, so the note says
 * so. `offered` are the buttons of this platform and build, `linked` the providers the
 * account already has (`app_metadata.providers`); `null` when there is nothing to add.
 */
export function laterSignInHint(
  offered: readonly OAuthProvider[],
  linked: readonly string[],
): string | null {
  const names = offered.filter((p) => !linked.includes(p)).map((p) => PROVIDER_NAMES[p]);
  if (!names.length) return null;
  return `Next time you can also sign in with ${names.join(" or ")}, if it uses this same email.`;
}

/** The error code the sign-in plugin gives when the person closes the system sheet. */
export const NATIVE_SIGN_IN_CANCELLED = "USER_CANCELLED";

/**
 * A failed sign-in with the system Google or Apple sheet, or the token exchange after it.
 * `null` when the person closed the sheet: that is not an error and shows nothing.
 */
export function nativeSignInMessage(error: AuthErrorLike): string | null {
  if (error.code === NATIVE_SIGN_IN_CANCELLED) return null;
  if (isNetworkError(error)) return AUTH_MESSAGES.network;
  if (isRateLimited(error)) return AUTH_MESSAGES.tooManyRequests;
  return AUTH_MESSAGES.oauthFailed;
}

/**
 * Message for a failed OAuth return. `oauthError` is the OAuth `error` parameter
 * of the return address (RFC 6749 4.1.2.1); the rest comes from the code exchange.
 */
export function oauthCallbackMessage(
  error: AuthErrorLike & { oauthError?: string | null },
): string {
  if (error.oauthError === "access_denied" || error.oauthError === "user_cancelled_authorize") {
    return AUTH_MESSAGES.oauthCancelled;
  }
  if (isNetworkError(error)) return AUTH_MESSAGES.network;
  if (isRateLimited(error)) return AUTH_MESSAGES.tooManyRequests;
  if (
    error.code === "flow_state_expired" ||
    error.code === "flow_state_not_found" ||
    error.code === "bad_code_verifier" ||
    error.name === "AuthPKCECodeVerifierMissingError"
  ) {
    return AUTH_MESSAGES.oauthExpired;
  }
  return AUTH_MESSAGES.oauthFailed;
}

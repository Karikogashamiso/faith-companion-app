/**
 * Every message the sign-in screens show. Raw provider or Auth server text never
 * reaches the screen: callers log the original error and show one of these.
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

/**
 * Message for a failed OAuth return. `error` is the OAuth `error` parameter of
 * the return address (RFC 6749 4.1.2.1), or an Auth error from the code exchange.
 */
export function oauthCallbackMessage(error: AuthErrorLike & { oauthError?: string | null }): string {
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

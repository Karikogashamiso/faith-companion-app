import { supabase } from "@/integrations/supabase/client";
import { authReturnUrl } from "./return-url";
import {
  AUTH_MESSAGES,
  emailCodeMessage,
  emailLinkMessage,
  newPasswordMessage,
  oauthCallbackMessage,
  providerUnavailableMessage,
  resendCodeMessage,
  resetRequestMessage,
  signInMessage,
  signUpMessage,
  type OAuthProvider,
} from "./messages";

/**
 * The auth flows of the app. Screens call these and never the Supabase auth API
 * directly; every result carries a message that is safe to show.
 */
export type AuthResult = { ok: true } | { ok: false; message: string };

const ok: AuthResult = { ok: true };
const fail = (message: string): AuthResult => ({ ok: false, message });

/**
 * Whether a provider is turned on in the Auth server. `null` when the settings
 * could not be read; the caller then tries anyway.
 */
async function isProviderEnabled(provider: OAuthProvider): Promise<boolean | null> {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    if (!res.ok) return null;
    const settings = (await res.json()) as { external?: Record<string, boolean> };
    return settings.external?.[provider] === true;
  } catch (err) {
    console.error("[auth] could not read auth settings", err);
    return null;
  }
}

/** Query and fragment parameters of a return address; the Auth server uses both for errors. */
function readReturnParams(href: string): URLSearchParams {
  const url = new URL(href);
  const params = new URLSearchParams(url.search);
  new URLSearchParams(url.hash.replace(/^#/, "")).forEach((value, key) => {
    if (!params.has(key)) params.set(key, value);
  });
  return params;
}

/**
 * Starts Google or Apple sign-in. On success the browser leaves for the
 * provider and comes back to the callback route.
 */
export async function startOAuth(provider: OAuthProvider): Promise<AuthResult> {
  // An unconfigured provider would leave the visitor on a raw error page of the Auth server.
  if ((await isProviderEnabled(provider)) === false) {
    return fail(providerUnavailableMessage(provider));
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: authReturnUrl("callback") },
  });
  if (error) {
    console.error(`[auth] ${provider} sign-in could not start`, error);
    return fail(oauthCallbackMessage(error));
  }
  return ok;
}

/**
 * Finishes an OAuth return: reads the `code` (PKCE) or the error the Auth server
 * put on the return address and exchanges the code for a session.
 */
export async function completeOAuthCallback(href: string): Promise<AuthResult> {
  const params = readReturnParams(href);
  const oauthError = params.get("error");
  const errorCode = params.get("error_code");
  if (oauthError || errorCode || params.has("error_description")) {
    console.error("[auth] sign-in returned an error", {
      error: oauthError,
      code: errorCode,
      description: params.get("error_description"),
    });
    return fail(oauthCallbackMessage({ oauthError, code: errorCode }));
  }

  const code = params.get("code");
  if (!code) return fail(AUTH_MESSAGES.oauthFailed);

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("[auth] code exchange failed", error);
    return fail(oauthCallbackMessage(error));
  }
  return ok;
}

/**
 * Creates an account. `signedIn` is false when the email must be confirmed
 * first, with the code the confirmation email carries. An email that already has
 * an account gets the same answer as a new one, so the screen cannot tell them apart.
 */
export async function signUpWithEmail(input: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<{ ok: true; signedIn: boolean } | { ok: false; message: string }> {
  const displayName = input.displayName?.trim();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: { data: displayName ? { display_name: displayName } : undefined },
  });
  if (error) {
    const message = signUpMessage(error);
    if (message === null) return { ok: true, signedIn: false };
    console.error("[auth] sign-up failed", error);
    return { ok: false, message };
  }
  return { ok: true, signedIn: Boolean(data.session) };
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code !== "invalid_credentials") console.error("[auth] sign-in failed", error);
    return fail(signInMessage(error));
  }
  return ok;
}

/**
 * Emails a reset code if the email has an account; answers the same either way.
 * Asking again sends a new code.
 */
export async function requestPasswordReset(email: string): Promise<AuthResult> {
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) {
    const message = resetRequestMessage(error);
    if (message === null) return ok;
    console.error("[auth] reset request failed", error);
    return fail(message);
  }
  return ok;
}

/** Sends a new confirmation code; answers the same whether or not it was sent. */
export async function resendSignUpCode(email: string): Promise<AuthResult> {
  const { error } = await supabase.auth.resend({ type: "signup", email });
  if (error) {
    const message = resendCodeMessage(error);
    if (message === null) return ok;
    console.error("[auth] code resend failed", error);
    return fail(message);
  }
  return ok;
}

/**
 * Checks a code from the confirmation ("email") or reset ("recovery") email. On
 * success the user is signed in; after a reset code the session may set a new
 * password without the old one.
 */
export async function verifyEmailCode(
  email: string,
  code: string,
  type: "email" | "recovery",
): Promise<AuthResult> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type });
  if (error || !data.session) {
    if (error?.code !== "otp_expired") console.error("[auth] code verification failed", error);
    return fail(error ? emailCodeMessage(error) : AUTH_MESSAGES.codeInvalid);
  }
  return ok;
}

/** What an email link carries, read once from the confirm route's address. */
export type EmailLinkParams =
  | { kind: "token"; tokenHash: string; type: "email" | "recovery" }
  | { kind: "code"; code: string }
  | { kind: "error"; code: string | null }
  | { kind: "none" };

export function parseEmailLink(href: string): EmailLinkParams {
  const params = readReturnParams(href);
  if (params.has("error") || params.has("error_code") || params.has("error_description")) {
    return { kind: "error", code: params.get("error_code") ?? params.get("error") };
  }
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  if (tokenHash && (type === "email" || type === "signup")) {
    return { kind: "token", tokenHash, type: "email" };
  }
  if (tokenHash && type === "recovery") return { kind: "token", tokenHash, type: "recovery" };
  const code = params.get("code");
  if (code) return { kind: "code", code };
  return { kind: "none" };
}

/**
 * Verifies a confirmation or reset link with its token hash. Works in any
 * browser: nothing from the browser that asked for the email is needed.
 */
export async function verifyEmailLink(
  tokenHash: string,
  type: "email" | "recovery",
): Promise<AuthResult> {
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error || !data.session) {
    console.error("[auth] email link verification failed", error);
    return fail(error ? emailLinkMessage(error) : AUTH_MESSAGES.linkInvalid);
  }
  return ok;
}

/**
 * Fallback for links built from the default templates, which return a PKCE
 * code that only the browser that asked for the email can exchange.
 */
export async function exchangeEmailLinkCode(code: string): Promise<AuthResult> {
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("[auth] email link code exchange failed", error);
    return fail(emailLinkMessage(error));
  }
  return ok;
}

/** Sets a new password in the session a reset code or link has just opened. */
export async function setRecoveredPassword(password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("[auth] password update failed", error);
    return fail(newPasswordMessage(error));
  }
  return ok;
}

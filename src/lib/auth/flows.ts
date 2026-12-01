import { supabase } from "@/integrations/supabase/client";
import { authReturnUrl } from "./return-url";
import {
  AUTH_MESSAGES,
  oauthCallbackMessage,
  providerUnavailableMessage,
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
  const url = new URL(href);
  const params = new URLSearchParams(url.search);
  // Errors may come in the query or, from older Auth versions, in the fragment.
  new URLSearchParams(url.hash.replace(/^#/, "")).forEach((value, key) => {
    if (!params.has(key)) params.set(key, value);
  });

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

import type { SocialLoginPlugin } from "@capgo/capacitor-social-login";
import { supabase } from "@/integrations/supabase/client";
import { callFunction } from "@/lib/api";
import { nativePlatform } from "@/lib/native";
import {
  AUTH_MESSAGES,
  nativeSignInMessage,
  type AuthErrorLike,
  type OAuthProvider,
} from "./messages";
import { createSignInNonce } from "./nonce";
import { appleNameMetadata, type AppleName } from "./apple-name";
import {
  googleClientIdsFrom,
  missingGoogleClientId,
  providersFor,
  type AppPlatform,
  type GoogleClientIds,
} from "./providers";

/**
 * Sign-in with the system Google and Apple sheets in the iOS and Android apps. The
 * sheet returns an ID token; Supabase Auth checks it and opens the session
 * (`signInWithIdToken`). `message: null` means the person closed the sheet.
 */
export type NativeSignInResult = { ok: true } | { ok: false; message: string | null };

/** The Google client ids this build was made with (see .env.example). */
export function buildGoogleClientIds(): GoogleClientIds {
  return googleClientIdsFrom(import.meta.env);
}

let reportedMissingGoogle = false;

/** The sign-in buttons this build shows on a platform; logs once why Google is missing. */
export function signInProviders(platform: AppPlatform): OAuthProvider[] {
  const ids = buildGoogleClientIds();
  const missing = missingGoogleClientId(platform, ids);
  if (missing && !reportedMissingGoogle) {
    reportedMissingGoogle = true;
    console.error(`[auth] Google sign-in is hidden: this build has no ${missing}`);
  }
  return providersFor(platform, ids);
}

let plugin: Promise<SocialLoginPlugin> | undefined;

/** Loads and initializes the plugin once, with only the providers this platform offers. */
function socialLogin(): Promise<SocialLoginPlugin> {
  plugin ??= (async () => {
    const { SocialLogin } = await import("@capgo/capacitor-social-login");
    const platform = nativePlatform();
    const ids = buildGoogleClientIds();
    const google = missingGoogleClientId(platform, ids)
      ? undefined
      : platform === "ios"
        ? { iOSClientId: ids.ios, iOSServerClientId: ids.web || undefined, mode: "online" as const }
        : // Only the ID token is needed, so the extra Google API authorization step is skipped.
          {
            webClientId: ids.web,
            mode: "online" as const,
            skipAuthOnlyAuthorizationAfterSignIn: true,
          };
    // On iOS Sign in with Apple is the system's own sheet: no client id or return address.
    // The authorization code is returned for the server's token revocation (apple-token).
    const apple =
      platform === "ios" ? { redirectUrl: "", useProperTokenExchange: true } : undefined;
    await SocialLogin.initialize({ google, apple });
    return SocialLogin;
  })();
  plugin.catch((err) => {
    console.error("[auth] sign-in plugin failed to start", err);
    plugin = undefined;
  });
  return plugin;
}

type SheetResult = {
  idToken: string;
  appleName: AppleName | null;
  appleAuthorizationCode: string | null;
};

async function openSheet(provider: OAuthProvider, nonce: string): Promise<SheetResult> {
  const login = await socialLogin();
  if (provider === "google") {
    const { result } = await login.login({ provider: "google", options: { nonce } });
    const idToken = "idToken" in result ? result.idToken : null;
    if (!idToken) throw new Error("Google sign-in returned no ID token");
    return { idToken, appleName: null, appleAuthorizationCode: null };
  }
  const { result } = await login.login({ provider: "apple", options: { nonce } });
  if (!result.idToken) throw new Error("Apple sign-in returned no identity token");
  return {
    idToken: result.idToken,
    appleName: { givenName: result.profile.givenName, familyName: result.profile.familyName },
    appleAuthorizationCode: result.authorizationCode || null,
  };
}

/**
 * Apple gives the name only on the first authorization and never in the token, so it is
 * stored here: in the user's metadata, and as the profile name if the profile has none
 * (a new account is created before this runs). A failure only costs the name.
 */
async function saveAppleName(name: AppleName): Promise<void> {
  const metadata = appleNameMetadata(name);
  if (!metadata) return;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    console.error("[auth] reading the user to save the Apple name failed", error);
    return;
  }
  if (!data.user.user_metadata?.full_name) {
    const { error: updateError } = await supabase.auth.updateUser({ data: metadata });
    if (updateError) console.error("[auth] saving the Apple name failed", updateError);
  }
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ display_name: metadata.full_name })
    .eq("id", data.user.id)
    .is("display_name", null);
  if (profileError)
    console.error("[auth] saving the Apple name to the profile failed", profileError);
}

/**
 * Hands Apple's one-time code to the server, which keeps a refresh token so that deleting
 * the account can revoke the Sign in with Apple authorization. Sign-in does not depend on
 * it; a failure is logged.
 */
async function storeAppleToken(authorizationCode: string): Promise<void> {
  try {
    await callFunction("apple-token", { authorizationCode });
  } catch (err) {
    console.error("[auth] storing the Apple token for revocation failed", err);
  }
}

export async function signInNatively(
  provider: OAuthProvider,
  onSheetClosed?: () => void,
): Promise<NativeSignInResult> {
  const nonce = await createSignInNonce();
  let sheet: SheetResult;
  try {
    sheet = await openSheet(provider, nonce.hashed);
  } catch (err) {
    const message = nativeSignInMessage(err as AuthErrorLike);
    if (message !== null) console.error(`[auth] ${provider} sign-in sheet failed`, err);
    return { ok: false, message };
  }

  onSheetClosed?.();
  const { error } = await supabase.auth.signInWithIdToken({
    provider,
    token: sheet.idToken,
    nonce: nonce.raw,
  });
  if (error) {
    console.error(`[auth] ${provider} ID token was not accepted`, error);
    return { ok: false, message: nativeSignInMessage(error) ?? AUTH_MESSAGES.oauthFailed };
  }

  if (sheet.appleName) await saveAppleName(sheet.appleName);
  if (sheet.appleAuthorizationCode) await storeAppleToken(sheet.appleAuthorizationCode);
  return { ok: true };
}

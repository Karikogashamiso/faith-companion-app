import type { OAuthProvider } from "./messages";

export type AppPlatform = "ios" | "android" | "web";

/**
 * The Google OAuth client ids a build carries (`VITE_GOOGLE_WEB_CLIENT_ID`,
 * `VITE_GOOGLE_IOS_CLIENT_ID`). Empty when the build environment does not set them.
 */
export type GoogleClientIds = { web: string; ios: string };

export const GOOGLE_CLIENT_ID_ENV = {
  web: "VITE_GOOGLE_WEB_CLIENT_ID",
  ios: "VITE_GOOGLE_IOS_CLIENT_ID",
} as const;

export function googleClientIdsFrom(env: Record<string, unknown>): GoogleClientIds {
  const read = (name: string) =>
    typeof env[name] === "string" ? (env[name] as string).trim() : "";
  return { web: read(GOOGLE_CLIENT_ID_ENV.web), ios: read(GOOGLE_CLIENT_ID_ENV.ios) };
}

/**
 * The build variable the system Google sign-in needs on this platform and that is not
 * set, or `null`. Android signs in with the web client id, iOS with the iOS client id.
 */
export function missingGoogleClientId(platform: AppPlatform, ids: GoogleClientIds): string | null {
  if (platform === "ios" && !ids.ios) return GOOGLE_CLIENT_ID_ENV.ios;
  if (platform === "android" && !ids.web) return GOOGLE_CLIENT_ID_ENV.web;
  return null;
}

/**
 * The sign-in buttons of a platform, in order. Sign in with Apple is offered on iOS only
 * and comes first there, at the same size as Google (Apple's Human Interface Guidelines).
 * A build without the Google client id its platform needs shows no Google button.
 */
export function providersFor(platform: AppPlatform, ids: GoogleClientIds): OAuthProvider[] {
  const google: OAuthProvider[] = missingGoogleClientId(platform, ids) ? [] : ["google"];
  return platform === "ios" ? ["apple", ...google] : google;
}

/**
 * The URL scheme the iOS Google sign-in returns through: the iOS client id with its
 * parts reversed, e.g. `com.googleusercontent.apps.123-abc` for
 * `123-abc.apps.googleusercontent.com`. `null` for an empty or malformed id.
 */
export function googleIosUrlScheme(iosClientId: string): string | null {
  const id = iosClientId.trim();
  const suffix = ".apps.googleusercontent.com";
  if (!id.endsWith(suffix)) return null;
  const prefix = id.slice(0, -suffix.length);
  if (!/^[A-Za-z0-9-]+$/.test(prefix)) return null;
  return `com.googleusercontent.apps.${prefix}`;
}

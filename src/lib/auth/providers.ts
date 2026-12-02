import type { OAuthProvider } from "./messages";

export type AppPlatform = "ios" | "android" | "web";

/** Sign in with Apple is offered on iOS only; Google everywhere. */
export function providersFor(platform: AppPlatform): OAuthProvider[] {
  return platform === "ios" ? ["google", "apple"] : ["google"];
}

/**
 * Whether a provider button may start the web OAuth redirect. The apps sign in
 * with the system's own Google and Apple sheets instead, which are not built yet.
 */
export function canStartWebOAuth(platform: AppPlatform): boolean {
  return platform === "web";
}

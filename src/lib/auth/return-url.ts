import { isNativePlatform } from "@/lib/native";

/**
 * Where Supabase Auth sends people back to: the OAuth callback and the page
 * that email links (sign-up confirmation, password reset) open.
 */
export type AuthReturnTarget = "callback" | "confirm";

export const AUTH_RETURN_PATHS: Record<AuthReturnTarget, string> = {
  callback: "/auth/callback",
  confirm: "/auth/confirm",
};

/** Builds a return address from a base such as `https://app.example.com`. */
export function buildAuthReturnUrl(target: AuthReturnTarget, base: string): string {
  return new URL(AUTH_RETURN_PATHS[target], base).toString();
}

/**
 * The base every return address is built from.
 *
 * Mobile shell seam: inside Capacitor the page origin (`capacitor://localhost`,
 * `https://localhost`) cannot receive a redirect from a provider or an email
 * link, so the native build must set `VITE_AUTH_RETURN_BASE` to an address the
 * app can open (a universal / app link on the site's domain, or a custom
 * scheme), and that address must be on the Supabase redirect allow list.
 */
export function authReturnBase(): string {
  const configured = import.meta.env.VITE_AUTH_RETURN_BASE as string | undefined;
  if (configured) return configured;
  if (isNativePlatform()) {
    throw new Error("VITE_AUTH_RETURN_BASE is not set for the native build");
  }
  return window.location.origin;
}

/** The only way the app builds an address Supabase Auth returns to. */
export function authReturnUrl(target: AuthReturnTarget): string {
  return buildAuthReturnUrl(target, authReturnBase());
}

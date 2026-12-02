import { NATIVE_AUTH_RETURN_BASE } from "@/lib/app-scheme";
import { buildAuthReturnUrl } from "./return-url";

/**
 * Email links always open the website: the Auth server renders its templates with
 * Go's html/template, which blanks any link that is not http(s) or mailto, so an
 * email cannot point at `candlelitword://` itself. When the app asked for the email,
 * its return address rides along as `redirect_to`, and the website's confirm page
 * hands the link over to the app instead of using it in the browser.
 */

/** The only return address a link is ever handed over to. */
const APP_CONFIRM_URL = buildAuthReturnUrl("confirm", NATIVE_AUTH_RETURN_BASE);

/** Link types the app's confirm screen understands. */
const HANDOFF_TYPES = new Set(["email", "signup", "recovery"]);

/**
 * The app address for an email link that the app asked for, or null when the link
 * belongs to the website. Only the token hash and type are passed on, and only to
 * the app's fixed confirm address, so `redirect_to` cannot send anyone elsewhere.
 */
export function appHandoffUrl(href: string): string | null {
  let params: URLSearchParams;
  try {
    params = new URL(href).searchParams;
  } catch (err) {
    console.error("[auth] could not read the email link", err);
    return null;
  }
  if (params.get("redirect_to") !== APP_CONFIRM_URL) return null;
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  if (!tokenHash || !type || !HANDOFF_TYPES.has(type)) return null;
  const query = new URLSearchParams({ token_hash: tokenHash, type });
  return `${APP_CONFIRM_URL}?${query.toString()}`;
}

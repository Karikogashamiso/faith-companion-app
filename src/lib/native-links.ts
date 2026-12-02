import { APP_URL_SCHEME } from "./app-scheme";
import { AUTH_RETURN_PATHS } from "./auth/return-url";

/** In-app paths an outside link may open: the auth return addresses only. */
const LINKABLE_PATHS = new Set<string>(Object.values(AUTH_RETURN_PATHS));

/**
 * Maps a URL the app was opened with (`candlelitword://app/auth/confirm?...`) to the
 * in-app path to show, query and fragment kept. `null` for anything else.
 * `candlelitword://auth/confirm` is read as the same path.
 */
export function appPathFromUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch (err) {
    console.error("[native] could not read the link the app was opened with", err);
    return null;
  }
  if (url.protocol !== `${APP_URL_SCHEME}:`) return null;
  const path = !url.host || url.host === "app" ? url.pathname : `/${url.host}${url.pathname}`;
  const normalized = path.replace(/\/+$/, "") || "/";
  if (!LINKABLE_PATHS.has(normalized)) return null;
  return `${normalized}${url.search}${url.hash}`;
}

/**
 * The address of a link that leaves the app (http or https on another origin),
 * or `null` for in-app links and other schemes (mailto:, tel:), which the
 * system handles itself.
 */
export function externalUrl(href: string, appOrigin: string): string | null {
  let url: URL;
  try {
    url = new URL(href, appOrigin);
  } catch (err) {
    console.error("[native] could not read a link's address", err);
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return url.origin === appOrigin ? null : url.toString();
}

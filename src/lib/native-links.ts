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
  } catch {
    return null;
  }
  if (url.protocol !== `${APP_URL_SCHEME}:`) return null;
  const path = !url.host || url.host === "app" ? url.pathname : `/${url.host}${url.pathname}`;
  const normalized = path.replace(/\/+$/, "") || "/";
  if (!LINKABLE_PATHS.has(normalized)) return null;
  return `${normalized}${url.search}${url.hash}`;
}

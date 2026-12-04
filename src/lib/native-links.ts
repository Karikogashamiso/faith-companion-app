import { APP_URL_SCHEME } from "./app-scheme";
import { AUTH_RETURN_PATHS } from "./auth/return-url";
import { APP_STORE_SUBSCRIPTIONS_URL, PLAY_SUBSCRIPTIONS_URL } from "./store-subscriptions";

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

function pageOf(url: URL): string {
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

const SYSTEM_PAGES = new Set(
  [APP_STORE_SUBSCRIPTIONS_URL, PLAY_SUBSCRIPTIONS_URL].map((page) => pageOf(new URL(page))),
);

/**
 * Whether an external URL is for the system rather than the in-app browser: the stores'
 * subscription pages, which their own apps open signed in, whatever the query.
 */
export function opensInSystem(href: string): boolean {
  let url: URL;
  try {
    url = new URL(href);
  } catch (err) {
    console.error("[native] could not read a link's address", err);
    return false;
  }
  return SYSTEM_PAGES.has(pageOf(url));
}

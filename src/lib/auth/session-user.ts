import { isAuthRetryableFetchError, type User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/** The session as supabase-js keeps it in storage; only what is read here. */
type StoredSession = { refresh_token?: unknown; user?: { id?: unknown } | null };

/** The user of a stored session, or null when there is none or it is not a session. */
export function userFromStoredSession(raw: string | null): User | null {
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as StoredSession | null;
    if (typeof session?.refresh_token !== "string" || !session.refresh_token) return null;
    if (typeof session.user?.id !== "string" || !session.user.id) return null;
    return session.user as User;
  } catch (err) {
    console.error("[auth] reading the stored session failed", err);
    return null;
  }
}

function readStoredSession(): string | null {
  const { storageKey } = supabase.auth as unknown as { storageKey: string };
  try {
    return localStorage.getItem(storageKey);
  } catch (err) {
    console.error("[auth] reading the stored session failed", err);
    return null;
  }
}

/**
 * Whether the device reports no network. Then the server is not tried at all: with an
 * expired access token supabase-js keeps retrying the refresh for up to 30 seconds.
 */
export function deviceOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * The user of the session on this device, without asking the server. Offline with an
 * expired access token `getSession()` gives no session although it is still stored (the
 * refresh could not reach the server), so the stored one is read then.
 */
export async function storedSessionUser(): Promise<User | null> {
  if (deviceOffline()) return userFromStoredSession(readStoredSession());
  const { data, error } = await supabase.auth.getSession();
  if (data.session) return data.session.user;
  if (isAuthRetryableFetchError(error)) return userFromStoredSession(readStoredSession());
  if (error) console.error("[auth] reading the session failed", error);
  return null;
}

/**
 * The signed-in user, checked with the server when it can be reached. When it cannot (no
 * network, or the server is down), the session stored on this device is trusted until it
 * can be checked; the server still checks every request. An answer from the server that
 * the session is invalid, revoked or its user deleted signs the user out.
 */
export async function signedInUser(): Promise<User | null> {
  if (deviceOffline()) return storedSessionUser();
  const { data, error } = await supabase.auth.getUser();
  if (data.user) return data.user;
  if (isAuthRetryableFetchError(error)) return storedSessionUser();
  return null;
}

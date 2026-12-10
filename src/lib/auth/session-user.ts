import { isAuthRetryableFetchError, type SupabaseClient, type User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { TIMED_OUT, withTimeout } from "@/lib/utils";

/**
 * How long the server may take to confirm the session before the stored one is used. With
 * an expired access token and no way through (Wi-Fi without internet), supabase-js keeps
 * retrying the refresh for up to 30 seconds.
 */
export const SERVER_CHECK_TIMEOUT_MS = 4_000;

/** The session as supabase-js keeps it in storage; only what is read here. */
type StoredSession = { refresh_token?: unknown; user?: { id?: unknown } | null };

type AuthClient = Pick<SupabaseClient["auth"], "getUser" | "getSession">;

export type SessionSource = {
  auth: () => AuthClient;
  readStored: () => string | null;
  offline: () => boolean;
  timeoutMs: number;
};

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

/** The key supabase-js stores the session under. It is not public API, so a change is logged. */
export function sessionStorageKey(auth: unknown): string | null {
  const key = (auth as { storageKey?: unknown } | null)?.storageKey;
  if (typeof key === "string" && key) return key;
  console.error("[auth] supabase-js gives no session storage key; offline start cannot work");
  return null;
}

function readStoredSession(): string | null {
  const key = sessionStorageKey(supabase.auth);
  if (!key) return null;
  try {
    return localStorage.getItem(key);
  } catch (err) {
    console.error("[auth] reading the stored session failed", err);
    return null;
  }
}

/** The user of the session stored on this device, read at once and not checked. */
export function storedUserOnDevice(): User | null {
  return userFromStoredSession(readStoredSession());
}

/** Whether the device reports no network. Then the server is not tried at all. */
export function deviceOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function sessionUsers({ auth, readStored, offline, timeoutMs }: SessionSource) {
  const stored = () => userFromStoredSession(readStored());

  /**
   * The user of the session on this device, without asking the server. Offline with an
   * expired access token `getSession()` gives no session although it is still stored (the
   * refresh could not reach the server), so the stored one is read then.
   */
  async function storedSessionUser(): Promise<User | null> {
    if (offline()) return stored();
    const result = await withTimeout(auth().getSession(), timeoutMs);
    if (result === TIMED_OUT) return stored();
    const { data, error } = result;
    if (data.session) return data.session.user;
    if (isAuthRetryableFetchError(error)) return stored();
    if (error) console.error("[auth] reading the session failed", error);
    return null;
  }

  /**
   * The signed-in user, checked with the server when it answers in time. When it cannot
   * be reached or is too slow, the session stored on this device is trusted until it can
   * be checked; the server still checks every request. An answer from the server that the
   * session is invalid, revoked or its user deleted signs the user out.
   */
  async function signedInUser(): Promise<User | null> {
    if (offline()) return stored();
    const result = await withTimeout(auth().getUser(), timeoutMs);
    if (result === TIMED_OUT) return stored();
    const { data, error } = result;
    if (data.user) return data.user;
    if (isAuthRetryableFetchError(error)) return storedSessionUser();
    return null;
  }

  return { storedSessionUser, signedInUser };
}

export const { storedSessionUser, signedInUser } = sessionUsers({
  auth: () => supabase.auth,
  readStored: readStoredSession,
  offline: deviceOffline,
  timeoutMs: SERVER_CHECK_TIMEOUT_MS,
});

import type { Entitlement } from "@/hooks/use-entitlement";
import { storedUserOnDevice } from "@/lib/auth/session-user";

/** The last access the server gave a user on this device, for when it cannot be asked. */
const KEY = "fc_entitlement";

/**
 * How long saved access that was set to renew stays valid past its end date without the
 * server: the subscription has most likely renewed and the device has not heard yet.
 */
export const RENEWAL_GRACE_MS = 7 * 24 * 60 * 60_000;

export type SavedEntitlement = { userId: string; savedAt: string; entitlement: Entitlement };

/**
 * The saved access of this user as it stands now: only the user it was saved for gets it,
 * and Companion ends at its end date, or `RENEWAL_GRACE_MS` later when it was set to renew.
 * A device clock earlier than the moment it was saved means the clock was set back, so
 * the access counts as ended. The end date shown stays the real one.
 */
export function entitlementFromSaved(
  saved: SavedEntitlement | null,
  userId: string,
  now: number,
): Entitlement | null {
  if (!saved || saved.userId !== userId) return null;
  const { entitlement } = saved;
  const clockSetBack = !(Date.parse(saved.savedAt) <= now);
  const grace = entitlement.willRenew === true ? RENEWAL_GRACE_MS : 0;
  const ended =
    entitlement.expires_at !== null && Date.parse(entitlement.expires_at) + grace <= now;
  if (!ended && !clockSetBack) return entitlement;
  return {
    ...entitlement,
    tier: "free",
    isCompanion: false,
    storeSubscriptions: [],
    willRenew: null,
  };
}

export function loadSavedEntitlement(userId: string, now = Date.now()): Entitlement | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null") as SavedEntitlement | null;
    return entitlementFromSaved(saved, userId, now);
  } catch (err) {
    console.error("[entitlement] could not read the saved access", err);
    return null;
  }
}

/** The saved access of the user whose session is stored on this device, read at once. */
export function savedEntitlementOnDevice(now = Date.now()): Entitlement | null {
  if (typeof window === "undefined") return null;
  const user = storedUserOnDevice();
  return user ? loadSavedEntitlement(user.id, now) : null;
}

/**
 * Shows the access saved for this user at once, then the server's answer when it comes;
 * the server's answer always wins, and a failed call leaves the saved one.
 */
export async function showSavedThenServer(
  userId: string,
  fromServer: () => Promise<Entitlement>,
  show: (entitlement: Entitlement) => void,
  loadSaved: (userId: string) => Entitlement | null = loadSavedEntitlement,
): Promise<void> {
  const saved = loadSaved(userId);
  if (saved) show(saved);
  try {
    show(await fromServer());
  } catch (err) {
    console.error("[entitlement] load failed", err);
  }
}

export function saveEntitlement(userId: string, entitlement: Entitlement): void {
  const saved: SavedEntitlement = { userId, savedAt: new Date().toISOString(), entitlement };
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch (err) {
    console.error("[entitlement] could not save the access", err);
  }
}

export function clearSavedEntitlement(): void {
  try {
    localStorage.removeItem(KEY);
  } catch (err) {
    console.error("[entitlement] could not clear the saved access", err);
  }
}

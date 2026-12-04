import { onAppStateChange } from "./app-foreground";

/**
 * After a store's subscription page the access is read on return, then again this many
 * times at this interval while it is unchanged: a store tells the server a few seconds
 * after the person is back.
 */
export const STORE_RETURN_REREADS = 8;
export const STORE_RETURN_DELAY_MS = 2_500;
/** A store visit not followed by a return within this time is forgotten. */
export const STORE_VISIT_TTL_MS = 30 * 60_000;

/** The part of the access a store can change. */
export type AccessSnapshot = {
  tier: string;
  isCompanion: boolean;
  expires_at: string | null;
  trial_ends_at: string | null;
  willRenew: boolean | null;
  storeSubscriptions: string[];
};

export function accessChanged(before: AccessSnapshot, after: AccessSnapshot): boolean {
  return (
    before.tier !== after.tier ||
    before.isCompanion !== after.isCompanion ||
    before.expires_at !== after.expires_at ||
    before.trial_ends_at !== after.trial_ends_at ||
    before.willRenew !== after.willRenew ||
    before.storeSubscriptions.join() !== after.storeSubscriptions.join()
  );
}

/** Whether to read the access once more after `reads` reads since the return. */
export function readAgain({
  reads,
  changed,
  stopped,
}: {
  reads: number;
  changed: boolean;
  stopped: boolean;
}): boolean {
  return !changed && !stopped && reads <= STORE_RETURN_REREADS;
}

let visit: { before: AccessSnapshot; at: number } | null = null;
let running = false;

/** Remembers that the person left for a store's subscription page with this access. */
export function rememberStoreVisit(before: AccessSnapshot | null, now = Date.now()) {
  visit = before ? { before, at: now } : null;
}

/** The access before a recent store visit, once; null without one or while a re-read runs. */
export function takeStoreVisit(now = Date.now()): AccessSnapshot | null {
  if (running || !visit) return null;
  const { before, at } = visit;
  visit = null;
  return now - at <= STORE_VISIT_TTL_MS ? before : null;
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
  });
}

/**
 * Reads the access until it differs from `before`, the re-reads run out or `signal` aborts;
 * each answer goes to `onRead`. A failed read counts as a try.
 */
export async function rereadUntilChanged({
  before,
  read,
  onRead,
  signal,
  delayMs = STORE_RETURN_DELAY_MS,
}: {
  before: AccessSnapshot;
  read: () => Promise<AccessSnapshot | null>;
  onRead?: (access: AccessSnapshot) => void;
  signal: AbortSignal;
  delayMs?: number;
}): Promise<void> {
  running = true;
  try {
    for (let reads = 1; ; reads++) {
      let access: AccessSnapshot | null = null;
      try {
        access = await read();
      } catch (err) {
        console.error("[store-return] access read failed", err);
      }
      if (signal.aborted) return;
      if (access) onRead?.(access);
      const changed = access !== null && accessChanged(before, access);
      if (!readAgain({ reads, changed, stopped: signal.aborted })) return;
      await pause(delayMs, signal);
      if (signal.aborted) return;
    }
  } finally {
    running = false;
  }
}

/**
 * Follows the app going to the background and back. A return after a store visit reads
 * the access with `read` until it changes; any other return calls `onReturn`. Going to the
 * background or unsubscribing stops a re-read at once.
 */
export function followAppReturns({
  read,
  onRead,
  onReturn,
}: {
  read: () => Promise<AccessSnapshot | null>;
  onRead?: (access: AccessSnapshot) => void;
  onReturn?: () => void;
}): () => void {
  let current: AbortController | null = null;
  const stop = () => {
    current?.abort();
    current = null;
  };
  const unsubscribe = onAppStateChange((active) => {
    if (!active) return stop();
    const before = takeStoreVisit();
    if (!before) return onReturn?.();
    stop();
    const controller = new AbortController();
    current = controller;
    void rereadUntilChanged({ before, read, onRead, signal: controller.signal });
  });
  return () => {
    unsubscribe();
    stop();
  };
}

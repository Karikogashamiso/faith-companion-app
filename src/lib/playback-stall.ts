/**
 * Watchdog for a play request that never turns into sound: a Play queued by the system
 * controls while the app was suspended can leave the audio element "playing" in silence.
 */

/** How long a play request may go without the position moving before it counts as stuck. */
export const PLAY_START_LIMIT_MS = 4000;

/** While the track is still loading, how long to wait before treating it as stuck anyway. */
export const PLAY_LOAD_LIMIT_MS = 15000;

export const PLAY_CHECK_INTERVAL_MS = 1000;

const HAVE_FUTURE_DATA = 3;

export type StallStep = "wait" | "reload" | "stop";

export function stallStep(waitedMs: number, readyState: number, reloaded: boolean): StallStep {
  if (waitedMs < PLAY_START_LIMIT_MS) return "wait";
  if (readyState < HAVE_FUTURE_DATA && waitedMs < PLAY_LOAD_LIMIT_MS) return "wait";
  return reloaded ? "stop" : "reload";
}

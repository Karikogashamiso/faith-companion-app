import {
  MediaSession,
  type MediaSessionAction,
  type MediaSessionPlaybackState,
} from "@capgo/capacitor-media-session";
import { nativePlatform } from "./native";

/**
 * Lock-screen and notification controls for the Listen player.
 *
 * On Android the plugin runs a media-playback foreground service with the controls while a
 * track plays or is paused; on iOS it fills Now Playing; on the web it uses the page's own
 * Media Session.
 */

export type NowPlayingAction = Extract<
  MediaSessionAction,
  "play" | "pause" | "seekbackward" | "seekforward" | "seekto"
>;

export type NowPlayingHandlers = Record<NowPlayingAction, (seekTime: number | null) => void>;

const ARTWORK_PATH = "/icon-512.png";

let artworkPromise: Promise<string | null> | null = null;

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Android loads artwork only from http(s) or data URLs, and the app's own files are neither.
function artwork(): Promise<string | null> {
  artworkPromise ??= fetch(ARTWORK_PATH)
    .then((res) => {
      if (!res.ok) throw new Error(`artwork ${res.status}`);
      return res.blob();
    })
    .then(readAsDataUrl)
    .catch((err) => {
      console.error("[media-session] artwork failed", err);
      artworkPromise = null;
      return null;
    });
  return artworkPromise;
}

async function call(what: string, fn: (p: typeof MediaSession) => Promise<unknown>): Promise<void> {
  try {
    await fn(MediaSession);
  } catch (err) {
    console.error(`[media-session] ${what} failed`, err);
  }
}

export async function setNowPlaying(meta: { title: string; artist: string }): Promise<void> {
  const src = await artwork();
  await call("setMetadata", (p) =>
    p.setMetadata({
      ...meta,
      album: "Candlelit Word",
      artwork: src ? [{ src, sizes: "512x512", type: "image/png" }] : [],
    }),
  );
}

export function setNowPlayingState(playbackState: MediaSessionPlaybackState): Promise<void> {
  return call("setPlaybackState", (p) => p.setPlaybackState({ playbackState }));
}

export function setNowPlayingPosition(duration: number, position: number): Promise<void> {
  if (!Number.isFinite(duration) || duration <= 0) return Promise.resolve();
  return call("setPositionState", (p) =>
    p.setPositionState({
      duration,
      position: Math.max(0, Math.min(position, duration)),
      playbackRate: 1,
    }),
  );
}

const ACTIONS: NowPlayingAction[] = ["play", "pause", "seekbackward", "seekforward", "seekto"];

let current: NowPlayingHandlers | null = null;
let iosRegistered: Promise<void> | null = null;

function dispatch(action: string, seekTime: number | null | undefined): void {
  current?.[action as NowPlayingAction]?.(seekTime ?? null);
}

// iOS delivers the lock-screen buttons as `actionHandler` events, and its native side adds a new
// command target on every setActionHandler call, so it is registered once per app run.
function registerIos(): Promise<void> {
  iosRegistered ??= (async () => {
    await call("addListener actionHandler", (p) =>
      (p as unknown as NativeEvents).addListener("actionHandler", (e) =>
        dispatch(e.action, e.seekTime),
      ),
    );
    for (const action of ACTIONS) {
      await call(`setActionHandler ${action}`, (p) => p.setActionHandler({ action }, null));
    }
  })();
  return iosRegistered;
}

type NativeEvents = {
  addListener(
    event: "actionHandler",
    listener: (e: { action: string; seekTime?: number | null }) => void,
  ): Promise<unknown>;
};

/** Sets the control handlers; `null` turns the controls into no-ops. */
export async function setNowPlayingHandlers(handlers: NowPlayingHandlers | null): Promise<void> {
  current = handlers;
  if (nativePlatform() === "ios") return registerIos();
  for (const action of ACTIONS) {
    await call(`setActionHandler ${action}`, (p) =>
      p.setActionHandler({ action }, handlers ? (d) => dispatch(action, d.seekTime) : null),
    );
  }
}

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
 * track plays or is paused. On iOS and the web the page's own Media Session is used: WebKit
 * owns Now Playing for the audio element and overwrites anything set natively.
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

type Session = Pick<
  typeof MediaSession,
  "setMetadata" | "setPlaybackState" | "setPositionState" | "setActionHandler"
>;

const webSession: Session = {
  async setMetadata(options) {
    navigator.mediaSession.metadata = new MediaMetadata(options);
  },
  async setPlaybackState({ playbackState }) {
    navigator.mediaSession.playbackState = playbackState;
    if (playbackState === "none") navigator.mediaSession.metadata = null;
  },
  async setPositionState(state) {
    navigator.mediaSession.setPositionState(state);
  },
  async setActionHandler({ action }, handler) {
    navigator.mediaSession.setActionHandler(
      action as MediaSessionAction,
      handler ? (d) => handler({ action, seekTime: d.seekTime ?? null }) : null,
    );
  },
};

function session(): Session | null {
  if (nativePlatform() === "android") return MediaSession;
  return typeof navigator !== "undefined" && "mediaSession" in navigator ? webSession : null;
}

async function call(what: string, fn: (p: Session) => Promise<unknown>): Promise<void> {
  const p = session();
  if (!p) return;
  try {
    await fn(p);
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
let registered: Promise<void> | null = null;

/**
 * Points the controls at these handlers. They are registered once per app run, so switching
 * tracks never races a removal of the previous player's handlers over the native bridge.
 */
export function setNowPlayingHandlers(handlers: NowPlayingHandlers): Promise<void> {
  current = handlers;
  registered ??= (async () => {
    for (const action of ACTIONS) {
      await call(`setActionHandler ${action}`, (p) =>
        p.setActionHandler({ action }, (d) => current?.[action](d.seekTime ?? null)),
      );
    }
  })();
  return registered;
}

/** Hides the controls once the player is closed. */
export function clearNowPlaying(): Promise<void> {
  current = null;
  return setNowPlayingState("none");
}

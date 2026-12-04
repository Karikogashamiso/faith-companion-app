import type { PluginListenerHandle } from "@capacitor/core";
import { isNativePlatform } from "./native";

/** A return to the app this soon after the last load does not load again. */
export const FOREGROUND_RELOAD_GAP_MS = 5_000;

/** Whether a return to the app should reload: nothing is loading and the last load is not recent. */
export function reloadOnReturn(
  lastLoadAt: number | null,
  loading: boolean,
  now = Date.now(),
): boolean {
  if (loading) return false;
  return lastLoadAt === null || now - lastLoadAt >= FOREGROUND_RELOAD_GAP_MS;
}

type VisibilitySource = Pick<
  Document,
  "visibilityState" | "addEventListener" | "removeEventListener"
>;

/** Calls `listener` each time the page becomes visible again. Returns the unsubscribe. */
export function onPageVisible(listener: () => void, doc: VisibilitySource = document): () => void {
  const onChange = () => {
    if (doc.visibilityState === "visible") listener();
  };
  doc.addEventListener("visibilitychange", onChange);
  return () => doc.removeEventListener("visibilitychange", onChange);
}

/**
 * Calls `listener` each time the app comes back to the front: the iOS or Android app
 * becoming active, or the browser tab becoming visible. Returns the unsubscribe.
 */
export function onAppForeground(listener: () => void): () => void {
  if (!isNativePlatform()) return onPageVisible(listener);
  let disposed = false;
  let handle: PluginListenerHandle | null = null;
  void import("@capacitor/app")
    .then(({ App }) =>
      App.addListener("appStateChange", ({ isActive }) => {
        if (isActive) listener();
      }),
    )
    .then((added) => {
      if (disposed) void added.remove();
      else handle = added;
    })
    .catch((err) => console.error("[foreground] app state listener failed", err));
  return () => {
    disposed = true;
    void handle?.remove();
  };
}

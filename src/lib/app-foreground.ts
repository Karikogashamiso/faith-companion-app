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

/** Calls `listener` with true when the page becomes visible and false when it is hidden. */
export function onPageVisibility(
  listener: (visible: boolean) => void,
  doc: VisibilitySource = document,
): () => void {
  const onChange = () => listener(doc.visibilityState === "visible");
  doc.addEventListener("visibilitychange", onChange);
  return () => doc.removeEventListener("visibilitychange", onChange);
}

/**
 * Calls `listener` with true each time the app comes back to the front and with false when
 * it goes to the background: the iOS or Android app becoming active or inactive, or the
 * browser tab becoming visible or hidden. Returns the unsubscribe.
 */
export function onAppStateChange(listener: (active: boolean) => void): () => void {
  if (!isNativePlatform()) return onPageVisibility(listener);
  let disposed = false;
  let handle: PluginListenerHandle | null = null;
  void import("@capacitor/app")
    .then(({ App }) => App.addListener("appStateChange", ({ isActive }) => listener(isActive)))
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

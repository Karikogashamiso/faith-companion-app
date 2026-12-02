import { useRouter, type AnyRouter } from "@tanstack/react-router";
import type { PluginListenerHandle } from "@capacitor/core";
import { useEffect } from "react";
import { isNativePlatform } from "@/lib/native";
import { appPathFromUrl } from "@/lib/native-links";

/** Resolves once the router has settled on a real screen ("/" always redirects). */
function routerSettled(router: AnyRouter): Promise<void> {
  const settled = () => router.state.status === "idle" && router.state.location.pathname !== "/";
  if (settled()) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = router.subscribe("onResolved", () => {
      if (!settled()) return;
      unsubscribe();
      resolve();
    });
  });
}

/**
 * Wires the iOS and Android shell into the app: links that open the app.
 * Renders nothing, and does nothing in a browser.
 */
export function NativeShell() {
  const router = useRouter();

  useEffect(() => {
    if (!isNativePlatform()) return;
    let disposed = false;
    const handles: PluginListenerHandle[] = [];
    const keep = (handle: PluginListenerHandle) => {
      if (disposed) void handle.remove();
      else handles.push(handle);
    };

    void (async () => {
      const { App } = await import("@capacitor/app");

      // A cold start may report the same link twice: as the launch URL and as an event.
      let lastHref: string | null = null;
      const openUrl = async (href: string) => {
        if (href === lastHref) return;
        lastHref = href;
        const path = appPathFromUrl(href);
        if (!path) {
          console.error("[native] ignored a link the app cannot open", href);
          return;
        }
        // The first screen redirects on its own; wait for it, or it would replace this one.
        await routerSettled(router);
        router.history.push(path);
      };

      keep(await App.addListener("appUrlOpen", ({ url }) => void openUrl(url)));
      const launch = await App.getLaunchUrl();
      if (launch?.url && !disposed) await openUrl(launch.url);
    })().catch((err) => console.error("[native] shell setup failed", err));

    return () => {
      disposed = true;
      handles.forEach((handle) => void handle.remove());
    };
  }, [router]);

  return null;
}

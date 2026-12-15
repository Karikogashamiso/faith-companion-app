import { useRouter, type AnyRouter } from "@tanstack/react-router";
import type { PluginListenerHandle } from "@capacitor/core";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isNativePlatform, nativePlatform, pageUnderStatusBar } from "@/lib/native";
import { backButtonAction, runScreenBack } from "@/lib/native-back";
import { appPathFromUrl, externalUrl, opensInSystem } from "@/lib/native-links";
import { clearReminderNotifications, syncReminderNotifications } from "@/lib/native-reminders";
import { isReminderPath } from "@/lib/reminder-notifications";

/** The splash stays up at most this long if the first screen never settles. */
const SPLASH_FALLBACK_MS = 10_000;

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
 * Closes an open dialog or sheet the way Escape does; false when none is open. Radix
 * dialogs carry `data-state="open"`; the app's own Sheet is mounted only while open and
 * marks itself `aria-modal`.
 */
function closeOpenDialog(): boolean {
  const open = document.querySelector(
    '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="dialog"][aria-modal="true"]',
  );
  if (!open) return false;
  open.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  return true;
}

/**
 * Wires the iOS and Android shell into the app: the splash screen until the first
 * screen is ready, the status bar following the theme, inputs kept above the keyboard,
 * links that open the app, the Android back button, the session refresh while the app
 * is in front, reminders kept scheduled as local notifications (a tap opens their
 * screen), and links to other sites, which open in the in-app browser, except the stores'
 * subscription pages, which open in the store's own app.
 * Renders nothing, and does nothing in a browser.
 */
export function NativeShell() {
  const router = useRouter();

  useEffect(() => {
    if (!isNativePlatform()) return;
    let disposed = false;
    let stopObserving = () => {};
    const handles: PluginListenerHandle[] = [];
    const keep = (handle: PluginListenerHandle) => {
      if (disposed) void handle.remove();
      else handles.push(handle);
    };

    void (async () => {
      const { SplashScreen } = await import("@capacitor/splash-screen");
      const hideSplash = () =>
        SplashScreen.hide({ fadeOutDuration: 200 }).catch((err) =>
          console.error("[native] splash hide failed", err),
        );
      // Dark icons over the light palettes; the bars stay dark on Android when the page
      // does not reach under them. Set only as the splash goes: until then the bar icons
      // follow the phone's mode, like the splash itself.
      const { StatusBar, Style } = await import("@capacitor/status-bar");
      const { SystemBars, SystemBarsStyle, SystemBarType } = await import("@capacitor/core");
      const applyStatusBar = () => {
        const palette = document.documentElement.classList;
        const light =
          (palette.contains("theme-light") || palette.contains("theme-candlelit")) &&
          pageUnderStatusBar();
        StatusBar.setStyle({ style: light ? Style.Light : Style.Dark }).catch((err) =>
          console.error("[native] status bar style failed", err),
        );
        if (nativePlatform() !== "android") return;
        SystemBars.setStyle({
          style: light ? SystemBarsStyle.Light : SystemBarsStyle.Dark,
          bar: SystemBarType.NavigationBar,
        }).catch((err) => console.error("[native] navigation bar style failed", err));
      };
      const fallback = setTimeout(() => {
        console.error("[native] first screen not ready; hiding the splash anyway");
        applyStatusBar();
        void hideSplash();
      }, SPLASH_FALLBACK_MS);
      void routerSettled(router).then(() => {
        clearTimeout(fallback);
        // The bar insets have reached the page by now.
        applyStatusBar();
        requestAnimationFrame(() => void hideSplash());
      });
      const themeObserver = new MutationObserver(applyStatusBar);
      themeObserver.observe(document.documentElement, { attributeFilter: ["class"] });
      if (disposed) themeObserver.disconnect();
      else stopObserving = () => themeObserver.disconnect();

      const { Keyboard } = await import("@capacitor/keyboard");
      keep(
        await Keyboard.addListener("keyboardDidShow", () => {
          const field = document.activeElement;
          if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
            field.scrollIntoView({ block: "center", behavior: "smooth" });
          }
        }),
      );

      const { App } = await import("@capacitor/app");

      let lastHref: string | null = null;
      const openUrl = async (href: string) => {
        lastHref = href;
        const path = appPathFromUrl(href);
        if (!path) {
          console.error("[native] ignored a link the app cannot open", href);
          return;
        }
        // The first screen redirects on its own; wait for it, or it would replace this one.
        await routerSettled(router);
        // Over the same screen the new link takes the old one's place, so Back leaves it at once.
        const sameScreen = path.split(/[?#]/)[0] === router.state.location.pathname;
        if (sameScreen) router.history.replace(path);
        else router.history.push(path);
      };

      keep(await App.addListener("appUrlOpen", ({ url }) => void openUrl(url)));

      keep(
        await App.addListener("backButton", ({ canGoBack }) => {
          if (closeOpenDialog()) return;
          if (runScreenBack()) return;
          const action = backButtonAction(router.state.location.pathname, canGoBack);
          if (action === "leave") {
            void App.minimizeApp().catch((err) => console.error("[native] minimize failed", err));
          } else if (action === "home") void router.navigate({ to: "/home", replace: true });
          else router.history.back();
        }),
      );

      // supabase-js refreshes the session on a timer; a suspended WebView misses it.
      keep(
        await App.addListener("appStateChange", ({ isActive }) => {
          const toggle = isActive
            ? supabase.auth.startAutoRefresh()
            : supabase.auth.stopAutoRefresh();
          void toggle.catch((err) => console.error("[native] session refresh toggle failed", err));
          // Reminders changed on another device, or Android dropped an alarm: reschedule.
          if (isActive) void syncReminderNotifications();
        }),
      );

      const { LocalNotifications } = await import("@capacitor/local-notifications");
      keep(
        await LocalNotifications.addListener("localNotificationActionPerformed", (action) => {
          const path: unknown = action.notification.extra?.path;
          if (!isReminderPath(path)) return;
          void routerSettled(router).then(() => router.navigate({ to: path }));
        }),
      );
      const launch = await App.getLaunchUrl();
      // A cold start may have reported this link as an event already.
      if (launch?.url && launch.url !== lastHref && !disposed) await openUrl(launch.url);
    })().catch((err) => console.error("[native] shell setup failed", err));

    const openExternal = (url: string) => {
      if (opensInSystem(url)) {
        // Capacitor cancels a navigation off the app's origin and gives the URL to the system.
        window.location.assign(url);
        return;
      }
      void import("@capacitor/browser")
        .then(({ Browser }) => Browser.open({ url }))
        .catch((err) => console.error("[native] in-app browser failed", err));
    };
    const onLinkClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const url = externalUrl(anchor.href, window.location.origin);
      if (!url) return;
      event.preventDefault();
      openExternal(url);
    };
    document.addEventListener("click", onLinkClick);
    const windowOpen = window.open;
    window.open = (target?: string | URL, ...rest) => {
      const url = target ? externalUrl(String(target), window.location.origin) : null;
      if (!url) return windowOpen.call(window, target, ...rest);
      openExternal(url);
      return null;
    };

    // Auth callbacks must not await Supabase calls, hence the timeout.
    const { data: auth } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") setTimeout(() => void clearReminderNotifications(), 0);
      else if (session && (event === "INITIAL_SESSION" || event === "SIGNED_IN")) {
        setTimeout(() => void syncReminderNotifications(), 0);
      }
    });

    return () => {
      disposed = true;
      stopObserving();
      document.removeEventListener("click", onLinkClick);
      window.open = windowOpen;
      auth.subscription.unsubscribe();
      handles.forEach((handle) => void handle.remove());
    };
  }, [router]);

  return null;
}

/**
 * What the Android back button does on a screen. "leave" sends the app to the
 * background with its state kept, as Android 12+ does for a launcher activity, so
 * reopening it lands on the same screen.
 */
export type BackAction = "leave" | "home" | "back";

/** Screens the app starts on: back leaves the app from here. */
const ROOT_PATHS = new Set(["/", "/home", "/auth", "/onboarding"]);

/** The other bottom-bar tabs: back returns to Today first. */
const TAB_PATHS = new Set(["/bible", "/saved", "/wall"]);

export function backButtonAction(pathname: string, canGoBack: boolean): BackAction {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (ROOT_PATHS.has(path)) return "leave";
  if (TAB_PATHS.has(path)) return "home";
  return canGoBack ? "back" : "home";
}

/**
 * Back handlers of screens that show steps of their own on one route (the newest
 * wins). The Android back button runs one of these before leaving the screen.
 */
const screenBackHandlers: Array<() => void> = [];

/** Lets a screen take the back button; returns the function that gives it back. */
export function takeBackButton(handler: () => void): () => void {
  screenBackHandlers.push(handler);
  return () => {
    const index = screenBackHandlers.lastIndexOf(handler);
    if (index !== -1) screenBackHandlers.splice(index, 1);
  };
}

/** Runs the newest screen back handler; false when no screen has taken the button. */
export function runScreenBack(): boolean {
  const handler = screenBackHandlers.at(-1);
  if (!handler) return false;
  handler();
  return true;
}

/** What the Android back button does on a screen. */
export type BackAction = "exit" | "home" | "back";

/** Screens the app starts on: back leaves the app from here. */
const EXIT_PATHS = new Set(["/", "/home", "/auth", "/onboarding"]);

/** The other bottom-bar tabs: back returns to Today first. */
const TAB_PATHS = new Set(["/bible", "/saved", "/wall"]);

export function backButtonAction(pathname: string, canGoBack: boolean): BackAction {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (EXIT_PATHS.has(path)) return "exit";
  if (TAB_PATHS.has(path)) return "home";
  return canGoBack ? "back" : "home";
}

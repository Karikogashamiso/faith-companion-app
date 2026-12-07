/**
 * Theme controller. Persists the person's choice, honors the OS preference under
 * "system", and puts on <html> the one palette class the design tokens key off.
 * Pure + SSR-safe (guards on window/document).
 */
export type Theme = "light" | "dark" | "candlelit" | "system";

/** The palette classes; the dark palette is the base `:root`, so `.dark` only quiets it. */
export type ThemeClass = "dark" | "theme-light" | "theme-candlelit";

export const DEFAULT_THEME: Theme = "candlelit";

const KEY = "sanctuary-theme";

const THEME_CLASSES: ThemeClass[] = ["dark", "theme-light", "theme-candlelit"];

const DARK_QUERY = "(prefers-color-scheme: dark)";

let stopFollowingPhone: (() => void) | null = null;

export function getStoredTheme(): Theme {
  if (typeof localStorage === "undefined") return DEFAULT_THEME;
  const t = localStorage.getItem(KEY);
  return t === "light" || t === "dark" || t === "candlelit" || t === "system"
    ? (t as Theme)
    : DEFAULT_THEME;
}

export function prefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(DARK_QUERY).matches
  );
}

export function themeClass(theme: Theme, systemDark: boolean): ThemeClass {
  if (theme === "candlelit") return "theme-candlelit";
  if (theme === "dark" || (theme === "system" && systemDark)) return "dark";
  return "theme-light";
}

function paintTheme(theme: Theme): void {
  const active = themeClass(theme, prefersDark());
  for (const name of THEME_CLASSES) {
    document.documentElement.classList.toggle(name, name === active);
  }
}

/** Under "system", repaints when the phone switches between light and dark; else stops. */
function followPhone(theme: Theme): void {
  stopFollowingPhone?.();
  stopFollowingPhone = null;
  if (theme !== "system" || typeof window.matchMedia !== "function") return;
  const query = window.matchMedia(DARK_QUERY);
  const repaint = () => paintTheme("system");
  query.addEventListener("change", repaint);
  stopFollowingPhone = () => query.removeEventListener("change", repaint);
}

/** Puts the theme's palette class on <html> and, for "system", keeps it in step with the phone. */
export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  paintTheme(theme);
  followPhone(theme);
}

export function setTheme(theme: Theme): void {
  if (typeof localStorage !== "undefined") localStorage.setItem(KEY, theme);
  applyTheme(theme);
}

/**
 * Inline, render-blocking snippet for the document <head>: applies the saved
 * theme before first paint so there's no flash of the wrong palette on load.
 */
export const themeInitScript = `(function(){var t=null;try{t=localStorage.getItem('${KEY}');}catch(e){console.error(e);}if(t!=='light'&&t!=='dark'&&t!=='candlelit'&&t!=='system')t='${DEFAULT_THEME}';var d=t==='system'&&!!window.matchMedia&&window.matchMedia('${DARK_QUERY}').matches;var c=t==='candlelit'?'theme-candlelit':t==='dark'||d?'dark':'theme-light';var l=document.documentElement.classList;${THEME_CLASSES.map((name) => `l.toggle('${name}',c==='${name}');`).join("")}})();`;

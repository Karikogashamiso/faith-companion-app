import { afterEach, describe, expect, it } from "bun:test";
import {
  applyTheme,
  DEFAULT_THEME,
  getStoredTheme,
  themeClass,
  themeInitScript,
  type Theme,
} from "../src/lib/theme";

const globals = globalThis as Record<string, unknown>;

function fakeStorage(value: string | null) {
  return { getItem: () => value, setItem: () => {} };
}

/** Runs the head snippet against a stand-in page and returns the classes it left on <html>. */
function runInitScript(stored: string | null, systemDark: boolean): string[] {
  const classes = new Set<string>();
  const classList = {
    toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
  };
  const window = { matchMedia: () => ({ matches: systemDark }) };
  new Function("localStorage", "window", "document", themeInitScript)(fakeStorage(stored), window, {
    documentElement: { classList },
  });
  return [...classes];
}

/** A stand-in page whose phone mode can be flipped, like `prefers-color-scheme` changing. */
function fakePhone(dark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: dark,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  const classes = new Set<string>();
  globals.window = { matchMedia: () => query };
  globals.document = {
    documentElement: {
      classList: {
        toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
      },
    },
  };
  return {
    classes: () => [...classes],
    listeners: () => listeners.size,
    switchTo(nowDark: boolean) {
      query.matches = nowDark;
      listeners.forEach((fn) => fn());
    },
  };
}

afterEach(() => {
  applyTheme("light");
  delete globals.localStorage;
  delete globals.window;
  delete globals.document;
});

describe("getStoredTheme", () => {
  it("falls back to Candlelit when nothing is stored", () => {
    expect(DEFAULT_THEME).toBe("candlelit");
    expect(getStoredTheme()).toBe("candlelit");
    globals.localStorage = fakeStorage(null);
    expect(getStoredTheme()).toBe("candlelit");
    globals.localStorage = fakeStorage("sepia");
    expect(getStoredTheme()).toBe("candlelit");
  });
  it("keeps a choice already made", () => {
    for (const theme of ["light", "dark", "candlelit", "system"] as Theme[]) {
      globals.localStorage = fakeStorage(theme);
      expect(getStoredTheme()).toBe(theme);
    }
  });
});

describe("themeClass", () => {
  it("gives each option its own palette class", () => {
    expect(themeClass("light", true)).toBe("theme-light");
    expect(themeClass("dark", false)).toBe("dark");
    expect(themeClass("candlelit", true)).toBe("theme-candlelit");
  });
  it("follows the phone under System", () => {
    expect(themeClass("system", false)).toBe("theme-light");
    expect(themeClass("system", true)).toBe("dark");
  });
});

describe("themeInitScript", () => {
  it("paints Candlelit when nothing is stored", () => {
    expect(runInitScript(null, true)).toEqual(["theme-candlelit"]);
  });
  it("sets the same class as themeClass for every stored choice", () => {
    for (const theme of ["light", "dark", "candlelit", "system"] as Theme[]) {
      for (const systemDark of [false, true]) {
        expect(runInitScript(theme, systemDark)).toEqual([themeClass(theme, systemDark)]);
      }
    }
  });
});

describe("applyTheme", () => {
  it("follows the phone's mode live under System", () => {
    const phone = fakePhone(false);
    applyTheme("system");
    expect(phone.classes()).toEqual(["theme-light"]);
    phone.switchTo(true);
    expect(phone.classes()).toEqual(["dark"]);
    phone.switchTo(false);
    expect(phone.classes()).toEqual(["theme-light"]);
    expect(phone.listeners()).toBe(1);
  });
  it("stops following the phone once another theme is chosen", () => {
    const phone = fakePhone(false);
    applyTheme("system");
    applyTheme("candlelit");
    expect(phone.listeners()).toBe(0);
    phone.switchTo(true);
    expect(phone.classes()).toEqual(["theme-candlelit"]);
  });
  it("keeps one listener when System is applied again", () => {
    const phone = fakePhone(true);
    applyTheme("system");
    applyTheme("system");
    expect(phone.listeners()).toBe(1);
    expect(phone.classes()).toEqual(["dark"]);
  });
});

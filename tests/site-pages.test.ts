import { describe, expect, it } from "bun:test";
import { SETTINGS_SITE_PAGES, SITE_PAGES } from "../src/lib/site-pages";
import { externalUrl } from "../src/lib/native-links";

describe("SITE_PAGES", () => {
  it("points at the published pages", () => {
    expect(SITE_PAGES.support.url).toBe("https://candlelitwordbible.com/support");
    expect(SITE_PAGES.privacy.url).toBe("https://candlelitwordbible.com/privacy-policy");
    expect(SITE_PAGES.terms.url).toBe("https://candlelitwordbible.com/terms");
  });

  it("lists Support, Privacy Policy and Terms of Service in Settings, in that order", () => {
    expect(SETTINGS_SITE_PAGES.map((p) => p.label)).toEqual([
      "Support",
      "Privacy Policy",
      "Terms of Service",
    ]);
  });

  it("opens every page outside the app's own origin, so the app hands it to the in-app browser", () => {
    for (const origin of ["capacitor://localhost", "https://localhost"]) {
      for (const page of Object.values(SITE_PAGES)) {
        expect(externalUrl(page.url, origin)).toBe(page.url);
      }
    }
  });
});

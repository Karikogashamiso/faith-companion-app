import { describe, expect, it } from "bun:test";
import { appPathFromUrl, externalUrl, opensInSystem } from "../src/lib/native-links";
import { playSubscriptionUrl } from "../src/lib/store-subscriptions";
import { buildAuthReturnUrl } from "../src/lib/auth/return-url";
import { NATIVE_AUTH_RETURN_BASE } from "../src/lib/app-scheme";

describe("appPathFromUrl", () => {
  it("opens an email link from the app's return base on the confirm route", () => {
    const link = `${buildAuthReturnUrl("confirm", NATIVE_AUTH_RETURN_BASE)}?token_hash=abc&type=recovery`;
    expect(appPathFromUrl(link)).toBe("/auth/confirm?token_hash=abc&type=recovery");
  });

  it("keeps the fragment the Auth server puts errors in", () => {
    expect(appPathFromUrl("candlelitword://app/auth/callback?code=x#error=access_denied")).toBe(
      "/auth/callback?code=x#error=access_denied",
    );
  });

  it("reads the host as the first path segment without the app host", () => {
    expect(appPathFromUrl("candlelitword://auth/confirm?type=email")).toBe(
      "/auth/confirm?type=email",
    );
    expect(appPathFromUrl("candlelitword:///auth/callback/")).toBe("/auth/callback");
  });

  it("refuses other schemes, other paths and broken input", () => {
    expect(appPathFromUrl("https://app.example.com/auth/confirm")).toBeNull();
    expect(appPathFromUrl("candlelitword://app/settings")).toBeNull();
    expect(appPathFromUrl("candlelitword://app/auth/confirm/../../settings")).toBeNull();
    expect(appPathFromUrl("candlelitword://evil.example/auth/confirm")).toBeNull();
    expect(appPathFromUrl("not a url")).toBeNull();
  });
});

describe("externalUrl", () => {
  const ios = "capacitor://localhost";
  const android = "https://localhost";

  it("returns links to other sites", () => {
    expect(externalUrl("https://apps.apple.com/account/subscriptions", ios)).toBe(
      "https://apps.apple.com/account/subscriptions",
    );
    expect(externalUrl("http://example.com/privacy", android)).toBe("http://example.com/privacy");
  });

  it("keeps in-app links and other schemes in the app", () => {
    expect(externalUrl("/settings", ios)).toBeNull();
    expect(externalUrl("https://localhost/home", android)).toBeNull();
    expect(externalUrl("mailto:help@example.com", ios)).toBeNull();
    expect(externalUrl("tel:+100", android)).toBeNull();
    expect(externalUrl("javascript:alert(1)", android)).toBeNull();
  });
});

describe("opensInSystem", () => {
  it("sends the stores' subscription pages to the system", () => {
    expect(opensInSystem("https://apps.apple.com/account/subscriptions")).toBe(true);
    expect(opensInSystem("https://play.google.com/store/account/subscriptions")).toBe(true);
    expect(opensInSystem("https://play.google.com/store/account/subscriptions/")).toBe(true);
    expect(opensInSystem(playSubscriptionUrl("companion:monthly"))).toBe(true);
  });

  it("leaves every other link to the in-app browser", () => {
    expect(opensInSystem("https://apps.apple.com/app/id123")).toBe(false);
    expect(opensInSystem("https://play.google.com/store/apps/details?id=x")).toBe(false);
    expect(opensInSystem("https://play.google.com/store/account/subscriptions/x")).toBe(false);
    expect(opensInSystem("http://play.google.com/store/account/subscriptions")).toBe(false);
    expect(opensInSystem("https://play.google.com.evil.example/store/account/subscriptions")).toBe(
      false,
    );
    expect(opensInSystem("https://example.com/account/subscriptions")).toBe(false);
    expect(opensInSystem("not a url")).toBe(false);
  });
});

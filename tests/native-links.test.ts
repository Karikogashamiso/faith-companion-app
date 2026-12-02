import { describe, expect, it } from "bun:test";
import { appPathFromUrl } from "../src/lib/native-links";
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

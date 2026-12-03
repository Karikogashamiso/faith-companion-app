import { describe, expect, it } from "bun:test";
import {
  googleClientIdsFrom,
  googleIosUrlScheme,
  missingGoogleClientId,
  providersFor,
} from "../src/lib/auth/providers";

const WEB = "111-web.apps.googleusercontent.com";
const IOS = "222-ios.apps.googleusercontent.com";
const both = { web: WEB, ios: IOS };
const none = { web: "", ios: "" };

describe("providersFor", () => {
  it("offers Apple first, then Google, on iOS", () => {
    expect(providersFor("ios", both)).toEqual(["apple", "google"]);
  });

  it("offers Google only on Android and the web", () => {
    expect(providersFor("android", both)).toEqual(["google"]);
    expect(providersFor("web", both)).toEqual(["google"]);
  });

  it("hides Google when the platform's client id is not configured", () => {
    expect(providersFor("ios", none)).toEqual(["apple"]);
    expect(providersFor("ios", { web: WEB, ios: "" })).toEqual(["apple"]);
    expect(providersFor("android", none)).toEqual([]);
    expect(providersFor("android", { web: "", ios: IOS })).toEqual([]);
  });

  it("needs only the client id of its own platform", () => {
    expect(providersFor("ios", { web: "", ios: IOS })).toEqual(["apple", "google"]);
    expect(providersFor("android", { web: WEB, ios: "" })).toEqual(["google"]);
  });

  it("keeps the web redirect button without native client ids", () => {
    expect(providersFor("web", none)).toEqual(["google"]);
  });
});

describe("missingGoogleClientId", () => {
  it("names the build variable each platform needs", () => {
    expect(missingGoogleClientId("ios", none)).toBe("VITE_GOOGLE_IOS_CLIENT_ID");
    expect(missingGoogleClientId("android", none)).toBe("VITE_GOOGLE_WEB_CLIENT_ID");
    expect(missingGoogleClientId("web", none)).toBeNull();
    expect(missingGoogleClientId("ios", both)).toBeNull();
  });
});

describe("googleClientIdsFrom", () => {
  it("reads and trims the two build variables", () => {
    expect(
      googleClientIdsFrom({
        VITE_GOOGLE_WEB_CLIENT_ID: ` ${WEB} `,
        VITE_GOOGLE_IOS_CLIENT_ID: IOS,
      }),
    ).toEqual(both);
    expect(googleClientIdsFrom({ VITE_GOOGLE_WEB_CLIENT_ID: undefined })).toEqual(none);
  });
});

describe("googleIosUrlScheme", () => {
  it("reverses the iOS client id", () => {
    expect(googleIosUrlScheme(IOS)).toBe("com.googleusercontent.apps.222-ios");
  });

  it("refuses empty and malformed ids", () => {
    expect(googleIosUrlScheme("")).toBeNull();
    expect(googleIosUrlScheme("222-ios")).toBeNull();
    expect(googleIosUrlScheme("a b.apps.googleusercontent.com")).toBeNull();
    expect(googleIosUrlScheme(".apps.googleusercontent.com")).toBeNull();
  });
});

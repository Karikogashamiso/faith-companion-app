import { describe, expect, it } from "bun:test";
import capacitorConfig from "../capacitor.config";
import { APP_ID } from "../src/lib/app-scheme";
import {
  PLAY_SUBSCRIPTION_ID,
  playSubscriptionUrl,
  storeLinks,
} from "../src/lib/store-subscriptions";

describe("playSubscriptionUrl", () => {
  it("names the subscription and the package", () => {
    expect(playSubscriptionUrl("companion")).toBe(
      "https://play.google.com/store/account/subscriptions?sku=companion&package=com.candlelitwordbible.app",
    );
  });

  it("drops the base plan RevenueCat adds to the id", () => {
    expect(playSubscriptionUrl("companion:monthly")).toBe(playSubscriptionUrl("companion"));
    expect(playSubscriptionUrl("companion:yearly")).toBe(playSubscriptionUrl("companion"));
  });

  it("falls back to the page with all subscriptions without an id", () => {
    const all = "https://play.google.com/store/account/subscriptions";
    expect(playSubscriptionUrl(null)).toBe(all);
    expect(playSubscriptionUrl(undefined)).toBe(all);
    expect(playSubscriptionUrl("")).toBe(all);
    expect(playSubscriptionUrl(":monthly")).toBe(all);
  });

  it("escapes the id", () => {
    expect(new URL(playSubscriptionUrl("a&b=c")).searchParams.get("sku")).toBe("a&b=c");
  });

  it("uses the app's own package", () => {
    expect(APP_ID).toBe(capacitorConfig.appId!);
  });
});

describe("storeLinks", () => {
  it("links Google Play to the subscription the app sells there", () => {
    expect(storeLinks(["PLAY_STORE"])).toEqual([
      { label: "Google Play", url: playSubscriptionUrl(PLAY_SUBSCRIPTION_ID) },
    ]);
  });

  it("gives one App Store link for both Apple stores, in the given order", () => {
    expect(storeLinks(["APP_STORE", "MAC_APP_STORE", "PLAY_STORE"])).toEqual([
      { label: "App Store", url: "https://apps.apple.com/account/subscriptions" },
      { label: "Google Play", url: playSubscriptionUrl(PLAY_SUBSCRIPTION_ID) },
    ]);
  });

  it("skips stores without a known page", () => {
    expect(storeLinks(["STRIPE", "PROMOTIONAL"])).toEqual([]);
  });
});

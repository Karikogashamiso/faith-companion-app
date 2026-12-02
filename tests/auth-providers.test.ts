import { describe, expect, it } from "bun:test";
import { canStartWebOAuth, providersFor } from "../src/lib/auth/providers";
import { providerComingSoonMessage } from "../src/lib/auth/messages";

describe("providersFor", () => {
  it("offers Google and Apple on iOS", () => {
    expect(providersFor("ios")).toEqual(["google", "apple"]);
  });

  it("offers Google only on Android and the web", () => {
    expect(providersFor("android")).toEqual(["google"]);
    expect(providersFor("web")).toEqual(["google"]);
  });
});

describe("canStartWebOAuth", () => {
  it("starts the redirect on the web only", () => {
    expect(canStartWebOAuth("web")).toBe(true);
    expect(canStartWebOAuth("ios")).toBe(false);
    expect(canStartWebOAuth("android")).toBe(false);
  });

  it("names the provider in the coming-soon message", () => {
    expect(providerComingSoonMessage("apple")).toContain("Apple");
  });
});

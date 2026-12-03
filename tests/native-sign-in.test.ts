import { createHash } from "node:crypto";
import { describe, expect, it } from "bun:test";
import { appleNameMetadata } from "../src/lib/auth/apple-name";
import {
  AUTH_MESSAGES,
  laterSignInHint,
  NATIVE_SIGN_IN_CANCELLED,
  nativeSignInMessage,
} from "../src/lib/auth/messages";
import { createSignInNonce, sha256Hex } from "../src/lib/auth/nonce";

describe("sign-in nonce", () => {
  it("hashes like Supabase Auth: SHA-256, lowercase hex", async () => {
    expect(await sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("gives the provider the hash of the raw value Supabase gets", async () => {
    const nonce = await createSignInNonce();
    expect(nonce.raw).toMatch(/^[0-9a-f]{64}$/);
    expect(nonce.hashed).toBe(createHash("sha256").update(nonce.raw).digest("hex"));
  });

  it("is new for every attempt", async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) seen.add((await createSignInNonce()).raw);
    expect(seen.size).toBe(20);
  });
});

describe("nativeSignInMessage", () => {
  it("stays quiet when the person closes the sheet", () => {
    expect(nativeSignInMessage({ code: NATIVE_SIGN_IN_CANCELLED })).toBeNull();
  });

  it("explains a real failure with a short message", () => {
    expect(nativeSignInMessage({ code: null })).toBe(AUTH_MESSAGES.oauthFailed);
    expect(nativeSignInMessage({ code: "UNIMPLEMENTED" })).toBe(AUTH_MESSAGES.oauthFailed);
    expect(nativeSignInMessage({ code: "invalid_request", status: 400 })).toBe(
      AUTH_MESSAGES.oauthFailed,
    );
    expect(nativeSignInMessage({ name: "AuthRetryableFetchError", status: 0 })).toBe(
      AUTH_MESSAGES.network,
    );
    expect(nativeSignInMessage({ status: 429 })).toBe(AUTH_MESSAGES.tooManyRequests);
  });
});

describe("laterSignInHint", () => {
  it("names only this platform's providers", () => {
    expect(laterSignInHint(["apple", "google"], ["email"])).toBe(
      "Next time you can also sign in with Apple or Google, if it uses this same email.",
    );
    expect(laterSignInHint(["google"], ["email"])).toBe(
      "Next time you can also sign in with Google, if it uses this same email.",
    );
  });

  it("leaves out providers the account already has", () => {
    expect(laterSignInHint(["apple", "google"], ["apple"])).toBe(
      "Next time you can also sign in with Google, if it uses this same email.",
    );
  });

  it("says nothing when there is nothing to offer", () => {
    expect(laterSignInHint([], ["email"])).toBeNull();
    expect(laterSignInHint(["google"], ["google"])).toBeNull();
  });
});

describe("appleNameMetadata", () => {
  it("builds the metadata Supabase's Apple guide uses", () => {
    expect(appleNameMetadata({ givenName: "Ruth", familyName: "Moab" })).toEqual({
      full_name: "Ruth Moab",
      given_name: "Ruth",
      family_name: "Moab",
    });
  });

  it("keeps one part when Apple sends only one", () => {
    expect(appleNameMetadata({ givenName: " Ruth ", familyName: null })).toEqual({
      full_name: "Ruth",
      given_name: "Ruth",
      family_name: undefined,
    });
  });

  it("returns nothing when Apple sends no name (every sign-in after the first)", () => {
    expect(appleNameMetadata({ givenName: null, familyName: null })).toBeNull();
    expect(appleNameMetadata({ givenName: " ", familyName: "" })).toBeNull();
  });
});

import { describe, expect, it } from "bun:test";
import { AUTH_RETURN_PATHS, buildAuthReturnUrl } from "../src/lib/auth/return-url";

describe("buildAuthReturnUrl", () => {
  it("puts each target under the site's origin", () => {
    expect(buildAuthReturnUrl("callback", "https://app.example.com")).toBe(
      "https://app.example.com/auth/callback",
    );
    expect(buildAuthReturnUrl("confirm", "http://127.0.0.1:4322")).toBe(
      "http://127.0.0.1:4322/auth/confirm",
    );
  });

  it("ignores any path or query on the base", () => {
    expect(buildAuthReturnUrl("callback", "https://app.example.com/somewhere?x=1")).toBe(
      "https://app.example.com/auth/callback",
    );
  });

  it("works with a custom scheme base for the mobile shell", () => {
    expect(buildAuthReturnUrl("callback", "com.example.app://login")).toBe(
      "com.example.app://login/auth/callback",
    );
  });

  it("has one path per target", () => {
    expect(Object.keys(AUTH_RETURN_PATHS).sort()).toEqual(["callback", "confirm"]);
  });
});

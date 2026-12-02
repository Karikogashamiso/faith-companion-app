import { describe, expect, it } from "bun:test";
import { appHandoffUrl } from "../src/lib/auth/app-handoff";
import { appPathFromUrl } from "../src/lib/native-links";

const site = "https://candlelitword.example/auth/confirm";
const app = encodeURIComponent("candlelitword://app/auth/confirm");

describe("appHandoffUrl", () => {
  it("hands a link the app asked for over to the app's confirm address", () => {
    const url = appHandoffUrl(`${site}?token_hash=abc&type=recovery&redirect_to=${app}`);
    expect(url).toBe("candlelitword://app/auth/confirm?token_hash=abc&type=recovery");
    // The app opens exactly that address on its confirm screen.
    expect(appPathFromUrl(url!)).toBe("/auth/confirm?token_hash=abc&type=recovery");
  });

  it("reads the lower-case escapes the Auth server's templates write", () => {
    const lower = "candlelitword%3a%2f%2fapp%2fauth%2fconfirm";
    expect(appHandoffUrl(`${site}?token_hash=abc&type=email&redirect_to=${lower}`)).toBe(
      "candlelitword://app/auth/confirm?token_hash=abc&type=email",
    );
  });

  it("leaves links for the website alone", () => {
    expect(appHandoffUrl(`${site}?token_hash=abc&type=recovery`)).toBeNull();
    const web = encodeURIComponent("https://candlelitword.example/auth/confirm");
    expect(appHandoffUrl(`${site}?token_hash=abc&type=recovery&redirect_to=${web}`)).toBeNull();
  });

  it("never hands over to any other address", () => {
    for (const target of [
      "candlelitword://app/settings",
      "candlelitword://evil/auth/confirm",
      "candlelitword://app/auth/confirm?next=/settings",
      "https://evil.example/auth/confirm",
    ]) {
      const href = `${site}?token_hash=abc&type=recovery&redirect_to=${encodeURIComponent(target)}`;
      expect(appHandoffUrl(href)).toBeNull();
    }
  });

  it("passes on only the token hash and a known type", () => {
    expect(appHandoffUrl(`${site}?type=recovery&redirect_to=${app}`)).toBeNull();
    expect(appHandoffUrl(`${site}?token_hash=abc&type=magiclink&redirect_to=${app}`)).toBeNull();
    expect(appHandoffUrl(`${site}?token_hash=a%26b&type=email&extra=1&redirect_to=${app}`)).toBe(
      "candlelitword://app/auth/confirm?token_hash=a%26b&type=email",
    );
  });

  it("returns null for input that is not a URL", () => {
    expect(appHandoffUrl("not a url")).toBeNull();
  });
});

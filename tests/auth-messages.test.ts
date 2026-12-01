import { describe, expect, it } from "bun:test";
import { parseEmailLink } from "../src/lib/auth/flows";
import {
  AUTH_MESSAGES,
  emailLinkMessage,
  newPasswordMessage,
  oauthCallbackMessage,
  resetRequestMessage,
  signInMessage,
  signUpMessage,
} from "../src/lib/auth/messages";

describe("messages do not reveal whether an email has an account", () => {
  it("sign-up: an existing account answers like a new sign-up", () => {
    expect(signUpMessage({ code: "user_already_exists", status: 422 })).toBeNull();
    expect(signUpMessage({ code: "email_exists", status: 422 })).toBeNull();
    expect(signUpMessage({ code: "over_email_send_rate_limit", status: 429 })).toBeNull();
  });

  it("sign-in: unknown email and wrong password read the same", () => {
    expect(signInMessage({ code: "invalid_credentials", status: 400 })).toBe(
      AUTH_MESSAGES.signInFailed,
    );
    expect(signInMessage({ code: "user_not_found", status: 400 })).toBe(AUTH_MESSAGES.signInFailed);
  });

  it("reset: the per-email send limit answers like a sent link", () => {
    expect(resetRequestMessage({ code: "over_email_send_rate_limit", status: 429 })).toBeNull();
  });

  it("never passes server text through", () => {
    const raw = { code: "unexpected_failure", status: 500, name: "AuthApiError" };
    const all = [
      signUpMessage(raw),
      signInMessage(raw),
      resetRequestMessage(raw),
      emailLinkMessage(raw),
      newPasswordMessage(raw),
      oauthCallbackMessage(raw),
    ];
    const known = new Set<string>(Object.values(AUTH_MESSAGES));
    for (const message of all) expect(known.has(message ?? "")).toBe(true);
  });
});

describe("specific answers", () => {
  it("explains an unconfirmed email (only returned for the right password)", () => {
    expect(signInMessage({ code: "email_not_confirmed", status: 400 })).toBe(
      AUTH_MESSAGES.emailNotConfirmed,
    );
  });

  it("names the password rule and refuses the same password", () => {
    expect(signUpMessage({ code: "weak_password", status: 422 })).toBe(AUTH_MESSAGES.weakPassword);
    expect(newPasswordMessage({ code: "same_password", status: 422 })).toBe(
      AUTH_MESSAGES.samePassword,
    );
  });

  it("maps provider returns", () => {
    expect(oauthCallbackMessage({ oauthError: "access_denied" })).toBe(
      AUTH_MESSAGES.oauthCancelled,
    );
    expect(oauthCallbackMessage({ oauthError: "user_cancelled_authorize" })).toBe(
      AUTH_MESSAGES.oauthCancelled,
    );
    expect(oauthCallbackMessage({ oauthError: "server_error" })).toBe(AUTH_MESSAGES.oauthFailed);
    expect(oauthCallbackMessage({ code: "flow_state_not_found", status: 404 })).toBe(
      AUTH_MESSAGES.oauthExpired,
    );
    expect(oauthCallbackMessage({ name: "AuthRetryableFetchError", status: 0 })).toBe(
      AUTH_MESSAGES.network,
    );
  });
});

describe("parseEmailLink", () => {
  const base = "https://app.example.com/auth/confirm";

  it("reads a token hash link", () => {
    expect(parseEmailLink(`${base}?token_hash=abc&type=email`)).toEqual({
      kind: "token",
      tokenHash: "abc",
      type: "email",
    });
    expect(parseEmailLink(`${base}?token_hash=abc&type=signup`)).toEqual({
      kind: "token",
      tokenHash: "abc",
      type: "email",
    });
    expect(parseEmailLink(`${base}?token_hash=abc&type=recovery`)).toEqual({
      kind: "token",
      tokenHash: "abc",
      type: "recovery",
    });
  });

  it("needs a token hash for recovery; the type alone is nothing", () => {
    expect(parseEmailLink(`${base}?type=recovery`)).toEqual({ kind: "none" });
    expect(parseEmailLink(`${base}#type=recovery&access_token=x`)).toEqual({ kind: "none" });
    expect(parseEmailLink(`${base}?token_hash=abc&type=magiclink`)).toEqual({ kind: "none" });
  });

  it("reads errors from the query or the fragment, and PKCE codes", () => {
    expect(parseEmailLink(`${base}#error=access_denied&error_code=otp_expired`)).toEqual({
      kind: "error",
      code: "otp_expired",
    });
    expect(parseEmailLink(`${base}?code=xyz`)).toEqual({ kind: "code", code: "xyz" });
  });
});

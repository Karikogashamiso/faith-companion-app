import { describe, expect, it } from "bun:test";
import {
  EMAIL_CODE_LENGTH,
  RESEND_COOLDOWN_SECONDS,
  isCompleteEmailCode,
  normalizeEmailCode,
  secondsUntilResend,
} from "../src/lib/auth/email-code";
import { AUTH_MESSAGES, emailCodeMessage, resendCodeMessage } from "../src/lib/auth/messages";

describe("normalizeEmailCode", () => {
  it("keeps the digits of a typed or pasted code", () => {
    expect(normalizeEmailCode("123456")).toBe("123456");
    expect(normalizeEmailCode("123 456")).toBe("123456");
    expect(normalizeEmailCode("123-456")).toBe("123456");
    expect(normalizeEmailCode(" Your code: 042719\n")).toBe("042719");
  });

  it("never grows past a full code", () => {
    expect(normalizeEmailCode("1234567890")).toHaveLength(EMAIL_CODE_LENGTH);
    expect(normalizeEmailCode("1234567890")).toBe("123456");
  });

  it("drops anything that is not a digit", () => {
    expect(normalizeEmailCode("abc")).toBe("");
    expect(normalizeEmailCode("١٢٣")).toBe("");
  });
});

describe("isCompleteEmailCode", () => {
  it("accepts exactly the code length in digits", () => {
    expect(isCompleteEmailCode("000000")).toBe(true);
    expect(isCompleteEmailCode("12345")).toBe(false);
    expect(isCompleteEmailCode("1234567")).toBe(false);
    expect(isCompleteEmailCode("12345a")).toBe(false);
  });
});

describe("secondsUntilResend", () => {
  const sentAt = 1_000_000;
  it("allows a send when none was made from this screen", () => {
    expect(secondsUntilResend(null, sentAt)).toBe(0);
  });

  it("counts down whole seconds from the last send", () => {
    expect(secondsUntilResend(sentAt, sentAt)).toBe(RESEND_COOLDOWN_SECONDS);
    expect(secondsUntilResend(sentAt, sentAt + 1)).toBe(RESEND_COOLDOWN_SECONDS);
    expect(secondsUntilResend(sentAt, sentAt + 59_001)).toBe(1);
    expect(secondsUntilResend(sentAt, sentAt + RESEND_COOLDOWN_SECONDS * 1000)).toBe(0);
    expect(secondsUntilResend(sentAt, sentAt + 120_000)).toBe(0);
  });
});

describe("code messages", () => {
  it("answers a wrong and an expired code the same way", () => {
    // The Auth server sends otp_expired for both.
    expect(emailCodeMessage({ code: "otp_expired", status: 403 })).toBe(AUTH_MESSAGES.codeInvalid);
    expect(emailCodeMessage({ code: "validation_failed", status: 400 })).toBe(
      AUTH_MESSAGES.codeInvalid,
    );
  });

  it("names network trouble and too many attempts", () => {
    expect(emailCodeMessage({ name: "AuthRetryableFetchError", status: 0 })).toBe(
      AUTH_MESSAGES.network,
    );
    expect(emailCodeMessage({ code: "over_request_rate_limit", status: 429 })).toBe(
      AUTH_MESSAGES.tooManyRequests,
    );
  });

  it("a resend refused by the per-email limit answers like a sent code", () => {
    expect(resendCodeMessage({ code: "over_email_send_rate_limit", status: 429 })).toBeNull();
    expect(resendCodeMessage({ code: "unexpected_failure", status: 500 })).toBe(
      AUTH_MESSAGES.generic,
    );
  });
});

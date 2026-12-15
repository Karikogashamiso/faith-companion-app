import { describe, expect, it } from "bun:test";
import { ApiError, apiErrorMessage } from "../src/lib/api-error";
import { moderationErrorMessage } from "../src/lib/moderation";
import { isCompanionPlanError, isPlanLimitError } from "../src/lib/reading-plans";

const CONNECTION = "Couldn't reach the server. Check your connection and try again.";
const OTHER = "Something went wrong. Please try again.";

describe("apiErrorMessage", () => {
  it("keeps the text of our own errors", () => {
    expect(apiErrorMessage(new ApiError("ai_disabled", 403))).toContain("turned off");
    expect(apiErrorMessage(new ApiError("rate_limited", 429, "Slow down."))).toBe("Slow down.");
  });

  it("points to the connection when no answer came, in every browser's words", () => {
    for (const message of [
      "TypeError: Failed to fetch",
      "TypeError: Load failed",
      "NetworkError when attempting to fetch resource.",
      "The network connection was lost.",
      "The Internet connection appears to be offline.",
      "The request timed out.",
    ])
      expect(apiErrorMessage({ message })).toBe(CONNECTION);
  });

  it("asks to sign in again when the session is over", () => {
    for (const message of ["not authenticated", "not_authenticated", "JWT expired"])
      expect(apiErrorMessage({ message })).toBe("Please sign in again.");
  });

  it("says so when the device is full or the file is too large", () => {
    expect(apiErrorMessage({ name: "QuotaExceededError", message: "" })).toContain("free space");
    expect(apiErrorMessage({ message: "The object exceeded the maximum allowed size" })).toBe(
      "This file is too large.",
    );
  });

  it("never passes other text through", () => {
    for (const message of [
      'new row violates row-level security policy for table "bookmarks"',
      "canceling statement due to statement timeout",
      "Download failed (404)",
    ])
      expect(apiErrorMessage({ message })).toBe(OTHER);
    for (const error of [null, undefined, "boom", {}]) expect(apiErrorMessage(error)).toBe(OTHER);
  });
});

describe("refusals that mean something to the person", () => {
  it("on the Prayer Wall", () => {
    expect(moderationErrorMessage({ message: "invalid_body" })).toContain("600");
    expect(moderationErrorMessage({ message: "not_found" })).toBe("This is no longer available.");
    expect(moderationErrorMessage({ message: "TypeError: Load failed" })).toBe(CONNECTION);
  });

  it("when starting a plan", () => {
    expect(isCompanionPlanError({ message: "companion_plan" })).toBe(true);
    expect(isCompanionPlanError({ message: "active_plan_limit" })).toBe(false);
    expect(isPlanLimitError({ message: "active_plan_limit" })).toBe(true);
  });
});

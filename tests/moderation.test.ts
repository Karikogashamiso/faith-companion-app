import { describe, expect, it } from "bun:test";
import {
  cleanReportNote,
  isReportNoteTooLong,
  isItemGone,
  KIND_LABELS,
  moderationErrorMessage,
  reasonLabel,
  REPORT_NOTE_MAX_LENGTH,
  REPORT_REASONS,
  summarizeReasons,
} from "../src/lib/moderation";
import { Constants } from "../src/integrations/supabase/types";

describe("report reasons and kinds match the database enums", () => {
  it("offers every reason the server accepts, and only those", () => {
    expect(REPORT_REASONS.map((r) => r.value).sort()).toEqual(
      [...Constants.public.Enums.report_reason].sort(),
    );
  });

  it("labels every reportable kind", () => {
    expect(Object.keys(KIND_LABELS).sort()).toEqual(
      [...Constants.public.Enums.reportable_kind].sort(),
    );
  });

  it("puts 'Something else' last", () => {
    expect(REPORT_REASONS.at(-1)?.value).toBe("other");
  });
});

describe("report note", () => {
  it("is trimmed, and empty becomes null", () => {
    expect(cleanReportNote("  rude  ")).toBe("rude");
    expect(cleanReportNote("   ")).toBeNull();
    expect(cleanReportNote("")).toBeNull();
  });

  it("allows up to the server's limit after trimming", () => {
    expect(REPORT_NOTE_MAX_LENGTH).toBe(300);
    expect(isReportNoteTooLong("x".repeat(300))).toBe(false);
    expect(isReportNoteTooLong(` ${"x".repeat(300)} `)).toBe(false);
    expect(isReportNoteTooLong("x".repeat(301))).toBe(true);
  });
});

describe("reason summary for the admin list", () => {
  it("counts repeated reasons, most frequent first", () => {
    expect(summarizeReasons(["other", "spam", "spam", "harassment", "spam"])).toBe(
      "Spam ×3 · Something else · Harassment or hate",
    );
  });

  it("shows a single reason without a count", () => {
    expect(summarizeReasons(["sexual_or_violent"])).toBe("Sexual or violent content");
  });

  it("is empty without reports and keeps an unknown reason readable", () => {
    expect(summarizeReasons([])).toBe("");
    expect(reasonLabel("new_reason")).toBe("new_reason");
  });
});

describe("error messages", () => {
  it("maps the server's refusals to plain text", () => {
    expect(moderationErrorMessage({ message: "own_content" })).toBe("That's your own post.");
    expect(moderationErrorMessage({ message: "not_found" })).toBe("This is no longer available.");
    expect(moderationErrorMessage({ message: "invalid_note" })).toContain("300");
  });

  it("tells an item that is gone from any other failure", () => {
    expect(isItemGone({ message: "not_found" })).toBe(true);
    expect(isItemGone({ message: "own_content" })).toBe(false);
    expect(isItemGone({ message: "TypeError: Failed to fetch" })).toBe(false);
    expect(isItemGone(null)).toBe(false);
  });

  it("does not pass other server text through", () => {
    expect(moderationErrorMessage({ message: 'permission denied for table "user_blocks"' })).toBe(
      "Something went wrong. Please try again.",
    );
    expect(moderationErrorMessage(null)).toBe("Something went wrong. Please try again.");
  });
});

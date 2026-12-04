import { describe, expect, it } from "bun:test";
import {
  SCROLL_RETURN_TIMEOUT_MS,
  scrollEntryKey,
  scrollReturnStep,
} from "../src/lib/scroll-return";

describe("scrollEntryKey", () => {
  it("uses the history entry's key, the address only without one", () => {
    expect(scrollEntryKey({ href: "/settings", state: { __TSR_key: "abc" } })).toBe("abc");
    expect(scrollEntryKey({ href: "/settings", state: {} })).toBe("/settings");
  });
});

describe("scrollReturnStep", () => {
  const base = { target: 900, scrollY: 0, elapsedMs: 100 };
  it("waits while the page is too short to reach the position", () => {
    expect(scrollReturnStep({ ...base, maxScroll: 300 })).toBe("wait");
  });
  it("scrolls once the content is tall enough", () => {
    expect(scrollReturnStep({ ...base, maxScroll: 900 })).toBe("scroll");
    expect(scrollReturnStep({ ...base, maxScroll: 2000 })).toBe("scroll");
  });
  it("reports the position as reached", () => {
    expect(scrollReturnStep({ ...base, scrollY: 900, maxScroll: 2000 })).toBe("reached");
    expect(scrollReturnStep({ ...base, scrollY: 899.5, maxScroll: 2000 })).toBe("reached");
  });
  it("gives up after the timeout so the page never jumps late", () => {
    expect(
      scrollReturnStep({ ...base, maxScroll: 2000, elapsedMs: SCROLL_RETURN_TIMEOUT_MS + 1 }),
    ).toBe("stop");
    expect(scrollReturnStep({ ...base, maxScroll: 300, elapsedMs: 5000, timeoutMs: 4000 })).toBe(
      "stop",
    );
  });
});

import { describe, expect, it } from "bun:test";
import { backButtonAction } from "../src/lib/native-back";

describe("backButtonAction", () => {
  it("leaves the app from the screens it starts on", () => {
    for (const path of ["/", "/home", "/home/", "/auth", "/onboarding"]) {
      expect(backButtonAction(path, true)).toBe("exit");
    }
  });

  it("returns to Today from the other tabs", () => {
    expect(backButtonAction("/bible", true)).toBe("home");
    expect(backButtonAction("/saved", false)).toBe("home");
    expect(backButtonAction("/wall", true)).toBe("home");
  });

  it("goes back in history elsewhere, or home when there is none", () => {
    expect(backButtonAction("/study", true)).toBe("back");
    expect(backButtonAction("/groups/abc", true)).toBe("back");
    expect(backButtonAction("/settings", false)).toBe("home");
  });
});

import { describe, expect, it } from "bun:test";
import { backButtonAction, runScreenBack, takeBackButton } from "../src/lib/native-back";

describe("backButtonAction", () => {
  it("leaves the app from the screens it starts on", () => {
    for (const path of ["/", "/home", "/home/", "/auth", "/onboarding"]) {
      expect(backButtonAction(path, true)).toBe("leave");
      expect(backButtonAction(path, false)).toBe("leave");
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

describe("screen back handlers", () => {
  it("does nothing when no screen has taken the button", () => {
    expect(runScreenBack()).toBe(false);
  });

  it("runs the screen's handler instead of leaving the screen, until it gives the button back", () => {
    let calls = 0;
    const release = takeBackButton(() => calls++);
    expect(runScreenBack()).toBe(true);
    expect(calls).toBe(1);
    release();
    expect(runScreenBack()).toBe(false);
    expect(calls).toBe(1);
  });

  it("lets the newest handler win and falls back to the earlier one", () => {
    const seen: string[] = [];
    const releaseForm = takeBackButton(() => seen.push("form"));
    const releaseStep = takeBackButton(() => seen.push("step"));
    runScreenBack();
    releaseStep();
    releaseStep();
    runScreenBack();
    releaseForm();
    expect(seen).toEqual(["step", "form"]);
    expect(runScreenBack()).toBe(false);
  });
});

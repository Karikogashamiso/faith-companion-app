import { describe, expect, it } from "bun:test";
import { hasEqualReminder, onboardingReminder } from "../src/lib/onboarding-reminder";

describe("onboardingReminder", () => {
  it("is today's verse, every day, at the time picked, enabled", () => {
    expect(onboardingReminder("07:30", "Europe/Kyiv")).toEqual({
      kind: "verse",
      label: "",
      at_time: "07:30:00",
      days: [0, 1, 2, 3, 4, 5, 6],
      enabled: true,
      tz: "Europe/Kyiv",
    });
  });

  it("takes a time with seconds as well", () => {
    expect(onboardingReminder("21:05:00", "UTC").at_time).toBe("21:05:00");
  });
});

describe("hasEqualReminder", () => {
  const wanted = onboardingReminder("07:30", "UTC");
  const row = { kind: "verse", at_time: "07:30:00", days: [0, 1, 2, 3, 4, 5, 6], enabled: true };

  it("finds an enabled reminder with the same kind, time and days", () => {
    expect(hasEqualReminder([row], wanted)).toBe(true);
    expect(hasEqualReminder([{ ...row, days: [6, 5, 4, 3, 2, 1, 0] }], wanted)).toBe(true);
  });

  it("ignores disabled reminders and ones that differ", () => {
    expect(hasEqualReminder([], wanted)).toBe(false);
    expect(hasEqualReminder([{ ...row, enabled: false }], wanted)).toBe(false);
    expect(hasEqualReminder([{ ...row, kind: "prayer" }], wanted)).toBe(false);
    expect(hasEqualReminder([{ ...row, at_time: "07:31:00" }], wanted)).toBe(false);
    expect(hasEqualReminder([{ ...row, days: [1, 2, 3, 4, 5] }], wanted)).toBe(false);
  });
});

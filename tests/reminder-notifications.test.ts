import { describe, expect, it } from "bun:test";
import {
  isReminderPath,
  reminderMessage,
  reminderNotificationId,
  reminderNotifications,
  type ReminderRow,
} from "../src/lib/reminder-notifications";

const prayer: ReminderRow = {
  id: "7a4f2c1e-0000-4000-8000-000000000001",
  kind: "prayer",
  label: "Morning prayer",
  at_time: "07:30:00",
  days: [1, 3],
  enabled: true,
};
const verse: ReminderRow = {
  id: "7a4f2c1e-0000-4000-8000-000000000002",
  kind: "verse",
  label: "",
  at_time: "21:05:00",
  days: [0, 1, 2, 3, 4, 5, 6],
  enabled: true,
};

describe("reminderNotifications", () => {
  it("schedules one weekly notification per selected day", () => {
    const list = reminderNotifications([prayer]);
    expect(list).toHaveLength(2);
    expect(list.map((n) => n.schedule?.on)).toEqual([
      { weekday: 2, hour: 7, minute: 30 },
      { weekday: 4, hour: 7, minute: 30 },
    ]);
    expect(list[0]).toMatchObject({
      title: "Morning prayer",
      body: "Take a quiet moment to pray.",
      isExactNotification: false,
      schedule: { allowWhileIdle: true },
      extra: { path: "/prayers" },
    });
  });

  it("maps Sunday to the plugin's weekday 1 and Saturday to 7", () => {
    const weekdays = reminderNotifications([verse]).map((n) => n.schedule?.on?.weekday);
    expect(weekdays).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("opens Today for the daily verse", () => {
    expect(reminderNotifications([verse])[0]).toMatchObject({
      title: "Today's verse is ready",
      extra: { path: "/home" },
      schedule: { on: { hour: 21, minute: 5 } },
    });
  });

  it("skips disabled reminders, empty and invalid days, and duplicates", () => {
    expect(reminderNotifications([{ ...prayer, enabled: false }])).toEqual([]);
    expect(reminderNotifications([{ ...prayer, days: [] }])).toEqual([]);
    expect(reminderNotifications([{ ...prayer, days: [2, 2, 9, -1] }])).toHaveLength(1);
  });

  it("gives every reminder and day its own positive 32-bit id", () => {
    const ids = reminderNotifications([prayer, verse]).map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toBeGreaterThan(0);
      expect(id).toBeLessThanOrEqual(0x7fffffff);
    }
    expect(reminderNotificationId(prayer.id, 1)).toBe(reminderNotificationId(prayer.id, 1));
  });
});

describe("reminder text and paths", () => {
  it("falls back to a default prayer title", () => {
    expect(reminderMessage({ kind: "prayer", label: "" }).title).toBe("Time to pray");
  });

  it("accepts only the reminder screens as tap targets", () => {
    expect(isReminderPath("/prayers")).toBe(true);
    expect(isReminderPath("/home")).toBe(true);
    expect(isReminderPath("/settings")).toBe(false);
    expect(isReminderPath(undefined)).toBe(false);
  });
});

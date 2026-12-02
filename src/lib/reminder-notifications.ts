import type { LocalNotificationSchema } from "@capacitor/local-notifications";
import { parseHHMM } from "./reminders";

/** A row of the `reminders` table as the app reads it. */
export type ReminderRow = {
  id: string;
  kind: "verse" | "prayer";
  label: string;
  at_time: string;
  days: number[];
  enabled: boolean;
};

/** Where a tap on a reminder takes the user. */
export const REMINDER_PATHS = { verse: "/home", prayer: "/prayers" } as const;

export type ReminderPath = (typeof REMINDER_PATHS)[keyof typeof REMINDER_PATHS];

export function isReminderPath(value: unknown): value is ReminderPath {
  return Object.values(REMINDER_PATHS).includes(value as ReminderPath);
}

/** The text of a reminder, the same on the web and in the apps. */
export function reminderMessage(r: Pick<ReminderRow, "kind" | "label">): {
  title: string;
  body: string;
} {
  return r.kind === "verse"
    ? { title: "Today's verse is ready", body: "Open Candlelit Word for today's Scripture." }
    : { title: r.label || "Time to pray", body: "Take a quiet moment to pray." };
}

/** A stable, positive 32-bit id per reminder and weekday (FNV-1a). */
export function reminderNotificationId(reminderId: string, day: number): number {
  let hash = 0x811c9dc5;
  for (const ch of `${reminderId}:${day}`) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  const id = hash & 0x7fffffff;
  return id === 0 ? 1 : id;
}

/**
 * One weekly repeating local notification per enabled reminder and selected day.
 * Days are 0-6 from Sunday; the plugin counts weekdays 1-7 from Sunday. On Android
 * the alarm is inexact (no exact-alarm permission): it may come a few minutes late.
 */
export function reminderNotifications(rows: ReminderRow[]): LocalNotificationSchema[] {
  return rows
    .filter((r) => r.enabled)
    .flatMap((r) => {
      const { h, m } = parseHHMM(String(r.at_time));
      const { title, body } = reminderMessage(r);
      const days = [...new Set(r.days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
      return days.map((day) => ({
        id: reminderNotificationId(r.id, day),
        title,
        body,
        schedule: { on: { weekday: day + 1, hour: h, minute: m }, allowWhileIdle: true },
        isExactNotification: false,
        extra: { path: REMINDER_PATHS[r.kind] },
      }));
    });
}

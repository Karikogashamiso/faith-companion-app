import { ALL_DAYS } from "./reminders";

/**
 * The daily reminder that "Turn on reminders" in onboarding adds to the `reminders`
 * table: today's verse, every day, at the time picked in onboarding.
 */
export type DailyReminder = {
  kind: "verse";
  label: string;
  at_time: string;
  days: number[];
  enabled: true;
  tz: string;
};

/** A reminder row as far as telling two reminders apart goes. */
export type ComparableReminder = {
  kind: string;
  at_time: string;
  days: number[];
  enabled: boolean;
};

/** "07:30" (or "07:30:00") → the reminder row onboarding adds. */
export function onboardingReminder(hhmm: string, tz: string): DailyReminder {
  return {
    kind: "verse",
    label: "",
    at_time: `${hhmm.slice(0, 5)}:00`,
    days: [...ALL_DAYS],
    enabled: true,
    tz,
  };
}

function sameDays(a: number[], b: number[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((d) => right.has(d));
}

/**
 * Whether an enabled reminder of the same kind, time and days exists already, so
 * onboarding adds none (a second tap, or onboarding opened again).
 */
export function hasEqualReminder(rows: ComparableReminder[], wanted: ComparableReminder): boolean {
  return rows.some(
    (r) =>
      r.enabled &&
      r.kind === wanted.kind &&
      r.at_time.slice(0, 5) === wanted.at_time.slice(0, 5) &&
      sameDays(r.days, wanted.days),
  );
}

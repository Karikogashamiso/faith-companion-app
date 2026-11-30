/** Which parts of a plan's day 1 the user has started or seen, kept on this device. */
const STARTED_PREFIX = "plan-started:";
const VIEWED_PREFIX = "plan-viewed:";

export const planDay1StartedKey = (planId: string) => `${STARTED_PREFIX}${planId}:day1`;
export const planDay1ViewedKey = (planId: string) => `${VIEWED_PREFIX}${planId}:day1`;

export function clearPlanDayProgress(): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    for (const key of keys) {
      if (key && (key.startsWith(STARTED_PREFIX) || key.startsWith(VIEWED_PREFIX))) {
        localStorage.removeItem(key);
      }
    }
  } catch (err) {
    console.warn("[plan-day-progress] could not clear", err);
  }
}

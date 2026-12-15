import { todayLocalISO } from "./streak";

/** How many plans a person may follow at once. The database enforces the same numbers. */
export const ACTIVE_PLAN_LIMIT = { free: 1, companion: 5 } as const;

export function activePlanLimit(isCompanion: boolean): number {
  return isCompanion ? ACTIVE_PLAN_LIMIT.companion : ACTIVE_PLAN_LIMIT.free;
}

export type StartAction = "active" | "add" | "replace" | "at_limit";

/** What "Start" does for a plan, as `start_reading_plan` decides it on the server. */
export function startAction({
  isActive,
  activeCount,
  isCompanion,
}: {
  isActive: boolean;
  activeCount: number;
  isCompanion: boolean;
}): StartAction {
  if (isActive) return "active";
  const limit = activePlanLimit(isCompanion);
  if (limit === 1 && activeCount === 1) return "replace";
  return activeCount < limit ? "add" : "at_limit";
}

/** Whether active plans can be stopped: always with Companion, and when over the free limit. */
export function canStopPlans(isCompanion: boolean, activeCount: number): boolean {
  return isCompanion || activeCount > ACTIVE_PLAN_LIMIT.free;
}

/** The plain sentence shown instead of "Start" at the limit. */
export function planLimitMessage(isCompanion: boolean): string {
  return isCompanion
    ? `You're following ${ACTIVE_PLAN_LIMIT.companion} plans, the most at once. Stop one to start another.`
    : "Without Companion you follow one plan at a time. Stop plans until one is left to switch.";
}

/** Whether a database error is the active plan limit (`private.enforce_active_plan_limit`). */
export function isPlanLimitError(error: { message?: string } | null | undefined): boolean {
  return Boolean(error?.message?.includes("active_plan_limit"));
}

/** Whether the database refused a plan that needs Companion, as after a subscription ended. */
export function isCompanionPlanError(error: { message?: string } | null | undefined): boolean {
  return Boolean(error?.message?.includes("companion_plan"));
}

export type PlanProgressRow = { plan_id: string; day_completed: number; completed_at: string };

/** The furthest day completed in each plan, with when it was completed. */
export function latestProgress(
  rows: PlanProgressRow[],
): Map<string, { day: number; completedAt: string }> {
  const latest = new Map<string, { day: number; completedAt: string }>();
  for (const row of rows) {
    const seen = latest.get(row.plan_id);
    if (!seen || row.day_completed > seen.day) {
      latest.set(row.plan_id, { day: row.day_completed, completedAt: row.completed_at });
    }
  }
  return latest;
}

/** Whether a plan's day was marked done today, in the device's time zone. */
export function doneToday(completedAt: string | null | undefined, now = new Date()): boolean {
  if (!completedAt) return false;
  return todayLocalISO(new Date(completedAt)) === todayLocalISO(now);
}

/** The day to read next, or null when every day is done. */
export function nextPlanDay(daysDone: number, dayCount: number): number | null {
  const next = daysDone + 1;
  return next <= dayCount ? next : null;
}

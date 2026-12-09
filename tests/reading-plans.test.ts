import { describe, expect, it } from "bun:test";
import {
  ACTIVE_PLAN_LIMIT,
  activePlanLimit,
  canStopPlans,
  doneToday,
  isPlanLimitError,
  latestProgress,
  nextPlanDay,
  planLimitMessage,
  startAction,
} from "../src/lib/reading-plans";

describe("activePlanLimit", () => {
  it("is one plan without Companion and the Companion number with it", () => {
    expect(activePlanLimit(false)).toBe(1);
    expect(activePlanLimit(true)).toBe(ACTIVE_PLAN_LIMIT.companion);
  });
});

describe("startAction", () => {
  const free = { isCompanion: false };
  const companion = { isCompanion: true };

  it("marks a followed plan as active", () => {
    expect(startAction({ ...free, isActive: true, activeCount: 1 })).toBe("active");
  });
  it("adds the first plan and replaces the only one without Companion", () => {
    expect(startAction({ ...free, isActive: false, activeCount: 0 })).toBe("add");
    expect(startAction({ ...free, isActive: false, activeCount: 1 })).toBe("replace");
  });
  it("refuses a new plan without Companion while over the free limit", () => {
    expect(startAction({ ...free, isActive: false, activeCount: 3 })).toBe("at_limit");
  });
  it("adds plans with Companion up to the limit, then refuses", () => {
    expect(startAction({ ...companion, isActive: false, activeCount: 1 })).toBe("add");
    expect(
      startAction({
        ...companion,
        isActive: false,
        activeCount: ACTIVE_PLAN_LIMIT.companion - 1,
      }),
    ).toBe("add");
    expect(
      startAction({ ...companion, isActive: false, activeCount: ACTIVE_PLAN_LIMIT.companion }),
    ).toBe("at_limit");
  });
});

describe("canStopPlans", () => {
  it("lets Companion stop plans and a free user only when over the free limit", () => {
    expect(canStopPlans(true, 1)).toBe(true);
    expect(canStopPlans(false, 1)).toBe(false);
    expect(canStopPlans(false, 2)).toBe(true);
  });
});

describe("planLimitMessage", () => {
  it("names the Companion limit, and says one at a time without it", () => {
    expect(planLimitMessage(true)).toContain(String(ACTIVE_PLAN_LIMIT.companion));
    expect(planLimitMessage(false)).toContain("one plan at a time");
  });
});

describe("isPlanLimitError", () => {
  it("recognises the database's limit error only", () => {
    expect(isPlanLimitError({ message: "active_plan_limit" })).toBe(true);
    expect(isPlanLimitError({ message: "permission denied" })).toBe(false);
    expect(isPlanLimitError(null)).toBe(false);
  });
});

describe("latestProgress", () => {
  it("keeps the furthest day of each plan with its time", () => {
    const latest = latestProgress([
      { plan_id: "a", day_completed: 1, completed_at: "2026-12-07T08:00:00Z" },
      { plan_id: "a", day_completed: 3, completed_at: "2026-12-09T08:00:00Z" },
      { plan_id: "a", day_completed: 2, completed_at: "2026-12-08T08:00:00Z" },
      { plan_id: "b", day_completed: 1, completed_at: "2026-12-09T09:00:00Z" },
    ]);
    expect(latest.get("a")).toEqual({ day: 3, completedAt: "2026-12-09T08:00:00Z" });
    expect(latest.get("b")?.day).toBe(1);
    expect(latest.has("c")).toBe(false);
  });
});

describe("doneToday", () => {
  const now = new Date(2026, 11, 9, 18, 0);
  it("is true only for a day completed on the same local date", () => {
    expect(doneToday(new Date(2026, 11, 9, 7, 30).toISOString(), now)).toBe(true);
    expect(doneToday(new Date(2026, 11, 8, 23, 59).toISOString(), now)).toBe(false);
    expect(doneToday(null, now)).toBe(false);
  });
});

describe("nextPlanDay", () => {
  it("is the day after the last one done, or null when the plan is finished", () => {
    expect(nextPlanDay(0, 7)).toBe(1);
    expect(nextPlanDay(6, 7)).toBe(7);
    expect(nextPlanDay(7, 7)).toBeNull();
  });
});

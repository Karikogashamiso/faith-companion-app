import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { latestProgress, nextPlanDay, doneToday } from "@/lib/reading-plans";

export type PlanDay = {
  id: string;
  day_number: number;
  passage_ref: string;
  reflection_md: string | null;
  prayer_md: string | null;
};

/** One followed plan as Home shows it: the day to read next and whether today's is done. */
export type TodayPlan = {
  planId: string;
  title: string;
  dayCount: number;
  /** The day to read next; null when the plan is finished or its days are locked. */
  currentDay: number | null;
  day: PlanDay | null;
  complete: boolean;
  /** A Companion plan the server no longer shows days of. */
  locked: boolean;
  doneToday: boolean;
};

export const activePlansQueryKey = (userId: string) => ["active-plans", userId] as const;

/** The ids of the plans the caller follows, in the order they were started. */
export async function fetchActivePlanIds(): Promise<string[]> {
  const { data, error } = await supabase
    .from("user_active_plans")
    .select("plan_id")
    .order("started_at");
  if (error) throw error;
  return (data ?? []).map((r) => r.plan_id);
}

/** Starts a plan: adds it, or replaces the only one when the caller may follow one. */
export async function startReadingPlan(planId: string): Promise<void> {
  const { error } = await supabase.rpc("start_reading_plan", { _plan_id: planId });
  if (error) throw error;
}

export async function stopReadingPlan(userId: string, planId: string): Promise<void> {
  const { error } = await supabase
    .from("user_active_plans")
    .delete()
    .eq("user_id", userId)
    .eq("plan_id", planId);
  if (error) throw error;
}

/** Every followed plan with its reading for today, in the order the plans were started. */
export async function fetchTodayPlans(userId: string): Promise<TodayPlan[]> {
  const { data: active, error } = await supabase
    .from("user_active_plans")
    .select("plan_id, reading_plans(title, day_count, is_premium)")
    .order("started_at");
  if (error) throw error;
  if (!active?.length) return [];

  const planIds = active.map((a) => a.plan_id);
  const { data: progress, error: progressError } = await supabase
    .from("user_plan_progress")
    .select("plan_id, day_completed, completed_at")
    .eq("user_id", userId)
    .in("plan_id", planIds);
  if (progressError) throw progressError;
  const latest = latestProgress(progress ?? []);

  return Promise.all(
    active.map(async ({ plan_id, reading_plans: plan }): Promise<TodayPlan> => {
      const dayCount = plan?.day_count ?? 0;
      const done = latest.get(plan_id);
      const next = nextPlanDay(done?.day ?? 0, dayCount);
      const base = {
        planId: plan_id,
        title: plan?.title ?? "Your plan",
        dayCount,
        doneToday: doneToday(done?.completedAt),
      };
      if (next === null) {
        return { ...base, currentDay: null, day: null, complete: true, locked: false };
      }
      const { data: day, error: dayError } = await supabase
        .from("plan_days")
        .select("id, day_number, passage_ref, reflection_md, prayer_md")
        .eq("plan_id", plan_id)
        .eq("day_number", next)
        .maybeSingle();
      if (dayError) console.error("[plans] reading the day failed", dayError);
      // No current day, so "mark as done" does not advance a plan the user cannot read.
      if (!day && plan?.is_premium) {
        return { ...base, currentDay: null, day: null, complete: false, locked: true };
      }
      return { ...base, currentDay: next, day, complete: false, locked: false };
    }),
  );
}

export function useActivePlanIds(userId: string) {
  return useQuery({ queryKey: activePlansQueryKey(userId), queryFn: fetchActivePlanIds });
}

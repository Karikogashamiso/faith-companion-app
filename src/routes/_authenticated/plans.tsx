import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useEntitlement } from "@/hooks/use-entitlement";
import {
  activePlansQueryKey,
  startReadingPlan,
  stopReadingPlan,
  useActivePlanIds,
} from "@/hooks/use-active-plans";
import {
  ACTIVE_PLAN_LIMIT,
  canStopPlans,
  isCompanionPlanError,
  isPlanLimitError,
  planLimitMessage,
  startAction,
} from "@/lib/reading-plans";
import { errorToast } from "@/lib/error-toast";
import { AppShell } from "@/components/app/app-shell";
import { Icon } from "@/components/app/icon";
import {
  Button,
  Card,
  Chip,
  EmptyState,
  IconBadge,
  ScreenTitle,
  Skeleton,
} from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/plans")({
  head: () => ({ meta: [{ title: "Reading plans · Candlelit Word" }] }),
  component: Plans,
});

type Plan = {
  id: string;
  title: string;
  description: string | null;
  day_count: number;
  is_premium: boolean;
};

function Plans() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { entitlement } = useEntitlement();
  const isCompanion = entitlement?.isCompanion ?? false;

  const plansQuery = useQuery({
    queryKey: ["reading-plans"],
    queryFn: async (): Promise<Plan[]> => {
      const { data, error } = await supabase
        .from("reading_plans")
        .select("id, title, description, day_count, is_premium")
        .order("is_premium")
        .order("title");
      if (error) throw error;
      return (data ?? []) as Plan[];
    },
  });

  const activeQuery = useActivePlanIds(user.id);
  const activeIds = activeQuery.data ?? [];
  const canStop = canStopPlans(isCompanion, activeIds.length);
  const atLimit =
    startAction({ isActive: false, activeCount: activeIds.length, isCompanion }) === "at_limit";

  const start = useMutation({
    mutationFn: async (planId: string) => {
      await startReadingPlan(planId);
      const { error } = await supabase.rpc("unlock_achievement" as any, { _code: "plan_started" });
      if (error) console.error("[plans] achievement failed", error);
    },
    onSuccess: async () => {
      const addedToOthers = activeIds.length > 0 && isCompanion;
      await qc.invalidateQueries({ queryKey: activePlansQueryKey(user.id) });
      if (addedToOthers) {
        toast.success("Plan added", { description: "Its reading is on Today with your others." });
      } else {
        navigate({ to: "/home" });
      }
    },
    onError: (e) => {
      if (isPlanLimitError(e as { message?: string })) {
        toast.error(planLimitMessage(isCompanion));
      } else {
        const locked = isCompanionPlanError(e as { message?: string });
        errorToast(
          "plans",
          "Couldn't start the plan",
          e,
          locked ? "This plan is part of Companion." : undefined,
        );
      }
    },
  });

  const stop = useMutation({
    mutationFn: (planId: string) => stopReadingPlan(user.id, planId),
    onSuccess: () => qc.invalidateQueries({ queryKey: activePlansQueryKey(user.id) }),
    onError: (e) => {
      errorToast("plans", "Couldn't stop the plan", e);
    },
  });

  return (
    <AppShell title="Plans">
      <div className="space-y-stack-md">
        <ScreenTitle
          title="Reading plans"
          subtitle={
            isCompanion
              ? `Short, daily walks through Scripture. Follow up to ${ACTIVE_PLAN_LIMIT.companion} at once — there's no rush.`
              : "Short, daily walks through Scripture. Start one — there's no rush, and you can switch any time."
          }
        />

        {atLimit && (
          <Card tone="sunken" className="flex items-start gap-3">
            <Icon name="info" className="mt-0.5 text-base text-wood-warm" />
            <p className="text-sm text-on-surface-variant">{planLimitMessage(isCompanion)}</p>
          </Card>
        )}

        {plansQuery.isLoading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
        ) : plansQuery.isError ? (
          <EmptyState
            icon="cloud_off"
            title="We couldn't load plans"
            description="Please try again in a moment."
            action={
              <Button variant="secondary" size="sm" onClick={() => plansQuery.refetch()}>
                Try again
              </Button>
            }
          />
        ) : plansQuery.data && plansQuery.data.length > 0 ? (
          <ul className="space-y-3">
            {plansQuery.data.map((p) => {
              const isActive = activeIds.includes(p.id);
              const locked = p.is_premium && !isCompanion;
              return (
                <li key={p.id}>
                  <Card tone={isActive ? "highlight" : "base"}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-serif text-xl text-primary">{p.title}</h3>
                          {p.is_premium && (
                            <Chip tone="accent" icon="diamond" iconFilled>
                              Companion
                            </Chip>
                          )}
                        </div>
                        {p.description && (
                          <p className="mt-1 text-sm text-on-surface-variant">{p.description}</p>
                        )}
                        <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-wood-warm">
                          {p.day_count} days
                        </p>
                      </div>
                      <IconBadge name="auto_stories" tone="neutral" />
                    </div>

                    <div className="mt-4 border-t border-divider-soft pt-3">
                      {isActive ? (
                        <div className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-1.5 text-sm font-semibold text-primary">
                            <Icon name="check_circle" filled className="text-base" />
                            Active plan
                          </span>
                          {canStop && (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={stop.isPending && stop.variables === p.id}
                              onClick={() => stop.mutate(p.id)}
                            >
                              Stop
                            </Button>
                          )}
                        </div>
                      ) : locked ? (
                        <Link
                          to="/companion"
                          className="flex items-center gap-1.5 text-sm font-semibold text-wood-warm hover:text-primary"
                        >
                          <Icon name="lock" className="text-base" />
                          Unlock with Companion
                        </Link>
                      ) : (
                        <Button
                          size="sm"
                          disabled={atLimit}
                          loading={start.isPending && start.variables === p.id}
                          onClick={() => start.mutate(p.id)}
                        >
                          {start.isPending && start.variables === p.id ? "Starting…" : "Start plan"}
                        </Button>
                      )}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon="auto_stories"
            title="No plans yet"
            description="New reading plans are on the way."
          />
        )}
      </div>
    </AppShell>
  );
}

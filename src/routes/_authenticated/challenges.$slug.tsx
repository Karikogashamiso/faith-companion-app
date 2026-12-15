import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app/app-shell";
import { LoadFailed } from "@/components/app/group-states";
import { Icon } from "@/components/app/icon";
import { Button, Card, Chip, EmptyState, Skeleton } from "@/components/app/ui";
import { challengeProgress } from "@/lib/challenge";
import { errorToast } from "@/lib/error-toast";
import { sendQuery } from "@/lib/send-query";
import { todayLocalISO } from "@/lib/streak";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/challenges/$slug")({
  head: () => ({ meta: [{ title: "Challenge · Candlelit Word" }] }),
  component: ChallengeDetail,
});

type Day = {
  day_number: number;
  title: string;
  scripture_ref: string | null;
  prompt: string | null;
  prayer: string | null;
};

function DayText({ day }: { day: Day }) {
  return (
    <>
      {day.prompt && <p className="leading-relaxed text-on-surface">{day.prompt}</p>}
      {day.prayer && (
        <p className="border-l-2 border-primary/40 pl-3 font-serif italic text-on-surface-variant">
          {day.prayer}
        </p>
      )}
    </>
  );
}

function ChallengeDetail() {
  const { slug } = Route.useParams();
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const key = ["challenge", slug, user.id];
  const [openDay, setOpenDay] = useState<number | null>(null);

  const q = useQuery({
    queryKey: key,
    // The Supabase client already repeats a read that did not reach the server.
    retry: false,
    queryFn: async () => {
      const { data: c, error } = await (supabase as any)
        .from("challenges")
        .select("id, slug, title, subtitle, description, day_count, accent")
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle();
      if (error) throw error;
      if (!c) return null;
      const [days, part, count] = await Promise.all([
        (supabase as any)
          .from("challenge_days")
          .select("day_number, title, scripture_ref, prompt, prayer")
          .eq("challenge_id", c.id)
          .order("day_number"),
        (supabase as any)
          .from("challenge_participants")
          .select("last_completed_day, completed_at")
          .eq("challenge_id", c.id)
          .maybeSingle(),
        (supabase as any).rpc("challenge_participant_count", { _challenge_id: c.id }),
      ]);
      if (days.error) throw days.error;
      if (part.error) throw part.error;
      return {
        challenge: c,
        days: days.data as Day[],
        part: part.data as { last_completed_day: number; completed_at: string | null } | null,
        count: (count.data as number | null) ?? 0,
      };
    },
  });

  const join = useMutation({
    mutationFn: async () => {
      // Joining twice, as with a double tap, keeps the first row and returns none.
      const { data: joined, error } = await (supabase as any)
        .from("challenge_participants")
        .upsert(
          { user_id: user.id, challenge_id: q.data!.challenge.id },
          { onConflict: "user_id,challenge_id", ignoreDuplicates: true },
        )
        .select("challenge_id");
      if (error) throw error;
      return joined.length > 0;
    },
    onSuccess: (isNew) => {
      if (isNew) toast.success("You're in 🙏");
      return qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => errorToast("challenges", "Couldn't join", e),
  });

  const completeDay = useMutation({
    mutationFn: async (nextDay: number) => {
      const c = q.data!.challenge;
      const isLast = nextDay >= c.day_count;
      // Only from the day before: a second tap or another device finds no row to change,
      // and the day gives its XP once.
      const { data: saved, error } = await (supabase as any)
        .from("challenge_participants")
        .update({
          last_completed_day: nextDay,
          completed_at: isLast ? new Date().toISOString() : null,
        })
        .eq("user_id", user.id)
        .eq("challenge_id", c.id)
        .eq("last_completed_day", nextDay - 1)
        .select("challenge_id");
      if (error) throw error;
      // Best-effort streak credit — never block completion if it fails.
      await sendQuery(
        "[challenges] streak day",
        supabase
          .from("daily_activity")
          .upsert(
            { user_id: user.id, activity_date: todayLocalISO(), source: "challenge" },
            { onConflict: "user_id,activity_date" },
          ),
      );
      return { isLast, isNew: saved.length > 0 };
    },
    onSuccess: ({ isLast, isNew }) => {
      if (isNew) {
        toast.success(isLast ? "Challenge complete! 🎉" : "Day complete 🙏");
        void sendQuery("[challenges] add_xp", supabase.rpc("add_xp", { _amount: 10 }));
      }
      return qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => errorToast("challenges", "Couldn't save", e),
  });

  // Offline the query waits: it is neither loading nor failed, and there is no data.
  if (q.data === undefined) {
    return q.isFetching ? (
      <AppShell title="Challenge" backTo={{ to: "/challenges" }}>
        <Skeleton className="h-48" />
      </AppShell>
    ) : (
      <LoadFailed
        title="Challenge"
        description="Couldn't load this challenge"
        backTo={{ to: "/challenges" }}
        onRetry={() => void q.refetch()}
      />
    );
  }
  if (q.data === null) {
    return (
      <AppShell title="Challenge" backTo={{ to: "/challenges" }}>
        <EmptyState icon="flag" title="Challenge not found" description="It may have ended." />
        <div className="mt-4 text-center">
          <Link to="/challenges" className="text-sm font-semibold text-primary hover:underline">
            Back to challenges
          </Link>
        </div>
      </AppShell>
    );
  }

  const { challenge, days, part, count } = q.data;
  const prog = challengeProgress(part?.last_completed_day ?? 0, challenge.day_count);
  const today = days.find((d) => d.day_number === prog.currentDay);

  return (
    <AppShell title={challenge.title} backTo={{ to: "/challenges" }}>
      <div className="space-y-stack-md">
        <header className="space-y-2 text-center">
          <h1 className="font-serif text-3xl text-primary">{challenge.title}</h1>
          {challenge.subtitle && <p className="text-on-surface-variant">{challenge.subtitle}</p>}
          <p className="flex items-center justify-center gap-1.5 text-sm text-on-surface-variant">
            <Icon name="group" className="text-base text-primary" />
            {count.toLocaleString()} {count === 1 ? "person" : "people"} on this journey
          </p>
        </header>

        {/* Progress */}
        {part && (
          <div className="space-y-1">
            <div className="h-2 overflow-hidden rounded-full bg-surface-container">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${prog.percent}%` }}
              />
            </div>
            <p className="text-center text-xs text-on-surface-variant">
              {prog.done} of {prog.total} days · {prog.percent}%
            </p>
          </div>
        )}

        {/* Not joined yet */}
        {!part && (
          <Card className="space-y-4 text-center">
            {challenge.description && (
              <p className="text-on-surface-variant">{challenge.description}</p>
            )}
            <Button
              block
              leftIcon="local_fire_department"
              loading={join.isPending}
              onClick={() => join.mutate()}
            >
              Join the challenge
            </Button>
          </Card>
        )}

        {/* Completed */}
        {part && prog.isComplete && (
          <Card tone="info" className="space-y-2 text-center">
            <Icon name="celebration" filled className="text-4xl text-primary" />
            <p className="font-serif text-xl text-primary">You finished {challenge.title}!</p>
            <p className="text-sm text-on-surface-variant">
              Well done showing up. Revisit any day below whenever you need it.
            </p>
          </Card>
        )}

        {/* Today's day */}
        {part && !prog.isComplete && today && (
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <Chip tone="info">Day {today.day_number}</Chip>
              {today.scripture_ref && (
                <span className="text-sm font-semibold text-primary">{today.scripture_ref}</span>
              )}
            </div>
            <h2 className="font-serif text-xl text-primary">{today.title}</h2>
            <DayText day={today} />
            <Button
              block
              leftIcon="check_circle"
              loading={completeDay.isPending}
              onClick={() => completeDay.mutate(prog.currentDay)}
            >
              Mark Day {today.day_number} complete
            </Button>
          </Card>
        )}

        {/* Day list (review) */}
        {part && (
          <ul className="space-y-1.5">
            {days.map((d) => {
              const done = d.day_number <= (part.last_completed_day ?? 0);
              const isToday = d.day_number === prog.currentDay && !prog.isComplete;
              const isOpen = done && openDay === d.day_number;
              const row = (
                <>
                  <Icon
                    name={done ? "check_circle" : "radio_button_unchecked"}
                    filled={done}
                    className={done ? "text-primary" : "text-outline"}
                  />
                  <span className="min-w-0 flex-1 text-sm text-on-surface">
                    Day {d.day_number} · {d.title}
                  </span>
                  {d.scripture_ref && (
                    <span className="shrink-0 text-xs text-on-surface-variant">
                      {d.scripture_ref}
                    </span>
                  )}
                </>
              );
              return (
                <li
                  key={d.day_number}
                  className={cn(
                    "rounded-lg border",
                    isToday
                      ? "border-primary bg-secondary-container/30"
                      : "border-divider-soft bg-card",
                  )}
                >
                  {done ? (
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenDay(isOpen ? null : d.day_number)}
                      className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left"
                    >
                      {row}
                      <Icon
                        name={isOpen ? "expand_less" : "expand_more"}
                        className="text-on-surface-variant"
                      />
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 px-3 py-2">{row}</div>
                  )}
                  {isOpen && (
                    <div className="space-y-3 px-3 pb-3">
                      <DayText day={d} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppShell>
  );
}

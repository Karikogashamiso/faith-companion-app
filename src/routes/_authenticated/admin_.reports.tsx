import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app/app-shell";
import { Icon } from "@/components/app/icon";
import { Button, Card, Chip, EmptyState, ScreenTitle, Skeleton } from "@/components/app/ui";
import {
  KIND_LABELS,
  reasonLabel,
  summarizeReasons,
  type ReportableKind,
  type ReportResolution,
} from "@/lib/moderation";

export const Route = createFileRoute("/_authenticated/admin_/reports")({
  head: () => ({ meta: [{ title: "Reports · Candlelit Word" }] }),
  component: ReportsAdmin,
});

type ReportEntry = { reason: string; note: string | null; created_at: string };

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function ReportsAdmin() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const key = ["admin-reports"];

  const isAdmin = useQuery({
    queryKey: ["is-admin", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("is_admin");
      if (error) throw error;
      return Boolean(data);
    },
  });

  const items = useQuery({
    queryKey: key,
    enabled: isAdmin.data === true,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_reports");
      if (error) throw error;
      return data ?? [];
    },
  });

  const decide = useMutation({
    mutationFn: async (v: {
      kind: ReportableKind;
      itemId: string;
      resolution: ReportResolution;
    }) => {
      const { error } = await supabase.rpc("admin_resolve_reports", {
        _kind: v.kind,
        _item_id: v.itemId,
        _resolution: v.resolution,
      });
      if (error) throw error;
      return v.resolution;
    },
    onSuccess: async (resolution) => {
      toast(resolution === "removed" ? "Removed." : "Kept. Reports closed.");
      await qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => {
      console.error("[admin-reports] decision failed", e);
      toast.error("Couldn't save the decision", { description: (e as Error).message });
    },
  });

  if (isAdmin.isLoading) {
    return (
      <AppShell title="Reports">
        <Skeleton className="h-40" />
      </AppShell>
    );
  }
  if (!isAdmin.data) {
    return (
      <AppShell title="Reports">
        <EmptyState
          icon="lock"
          title="Admins only"
          description="This page requires the admin role."
        />
      </AppShell>
    );
  }

  return (
    <AppShell title="Reports">
      <div className="space-y-stack-md">
        <Link
          to="/admin"
          className="inline-flex items-center gap-1 text-sm text-on-surface-variant hover:text-primary"
        >
          <Icon name="arrow_back" className="text-base" />
          Admin
        </Link>
        <ScreenTitle
          title="Reported content"
          subtitle="Items with open reports, most reported first. Remove hides an item for everyone; Keep closes its reports."
        />

        {items.isLoading ? (
          <Skeleton className="h-40" />
        ) : items.isError ? (
          <EmptyState
            icon="error"
            title="Couldn't load reports"
            description={(items.error as Error).message}
          />
        ) : items.data && items.data.length > 0 ? (
          <ul className="space-y-3">
            {items.data.map((it) => {
              const reports = (it.reports ?? []) as ReportEntry[];
              const pending =
                decide.isPending && decide.variables?.itemId === it.item_id
                  ? decide.variables.resolution
                  : null;
              return (
                <li key={`${it.kind}:${it.item_id}`}>
                  <Card className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                      <Chip tone="accent">{KIND_LABELS[it.kind]}</Chip>
                      {it.hidden_for_everyone && (
                        <Chip icon="visibility_off">Hidden for everyone</Chip>
                      )}
                      <span className="ml-auto font-semibold text-primary">
                        {it.report_count} {it.report_count === 1 ? "report" : "reports"}
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant">
                      {it.author_name} · {it.shown_where}
                    </p>
                    <p className="whitespace-pre-wrap text-on-surface">{it.body}</p>
                    <div className="space-y-1 rounded-lg bg-surface-container p-3 text-xs text-on-surface-variant">
                      <p className="font-semibold text-primary">
                        {summarizeReasons(reports.map((r) => r.reason))}
                      </p>
                      {reports
                        .filter((r) => r.note)
                        .map((r, i) => (
                          <p key={i}>
                            {reasonLabel(r.reason)}: “{r.note}”
                          </p>
                        ))}
                      <p>
                        First {formatDate(it.first_reported_at)} · last{" "}
                        {formatDate(it.last_reported_at)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        block
                        leftIcon="check"
                        loading={pending === "kept"}
                        disabled={pending !== null}
                        onClick={() =>
                          decide.mutate({ kind: it.kind, itemId: it.item_id, resolution: "kept" })
                        }
                      >
                        Keep
                      </Button>
                      <Button
                        variant="destructive"
                        block
                        leftIcon="delete"
                        loading={pending === "removed"}
                        disabled={pending !== null}
                        onClick={() =>
                          decide.mutate({
                            kind: it.kind,
                            itemId: it.item_id,
                            resolution: "removed",
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon="task_alt"
            title="No open reports"
            description="Reported posts, requests and notes will show up here."
          />
        )}
      </div>
    </AppShell>
  );
}

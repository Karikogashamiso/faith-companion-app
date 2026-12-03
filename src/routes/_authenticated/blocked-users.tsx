import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app/app-shell";
import { Button, EmptyState, ListRow, ScreenTitle, Skeleton } from "@/components/app/ui";
import { moderationErrorMessage } from "@/lib/moderation";

export const Route = createFileRoute("/_authenticated/blocked-users")({
  head: () => ({ meta: [{ title: "Blocked users · Candlelit Word" }] }),
  component: BlockedUsers,
});

function BlockedUsers() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const key = ["blocked-users", user.id];

  const blocks = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_my_blocks");
      if (error) throw error;
      return data ?? [];
    },
  });

  const unblock = useMutation({
    mutationFn: async (blockId: string) => {
      const { error } = await supabase.rpc("unblock", { _block_id: blockId });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast("Unblocked.");
      await qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => {
      console.error("[blocked-users] unblock failed", e);
      toast.error("Couldn't unblock", { description: moderationErrorMessage(e as Error) });
    },
  });

  return (
    <AppShell title="Blocked users">
      <div className="space-y-stack-md">
        <ScreenTitle
          title="Blocked users"
          subtitle="You don't see posts, prayer requests or notes from people you block."
        />

        {blocks.isLoading ? (
          <Skeleton className="h-20" />
        ) : blocks.isError ? (
          <EmptyState
            icon="error"
            title="Couldn't load the list"
            description="Check your connection and try again."
          />
        ) : blocks.data && blocks.data.length > 0 ? (
          <ul className="space-y-2">
            {blocks.data.map((b) => (
              <li key={b.id}>
                <ListRow
                  interactive={false}
                  title={b.shown_name}
                  subtitle={`${b.shown_where} · blocked ${new Date(b.created_at).toLocaleDateString()}`}
                  trailing={
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={unblock.isPending && unblock.variables === b.id}
                      onClick={() => unblock.mutate(b.id)}
                    >
                      Unblock
                    </Button>
                  }
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon="person_off"
            title="No one is blocked"
            description="To block someone, tap ··· on their post and choose Block this person."
          />
        )}
      </div>
    </AppShell>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app/app-shell";
import { Icon } from "@/components/app/icon";
import { ContentActions } from "@/components/app/content-actions";
import { Avatar, Button, Card, EmptyState, Skeleton, Textarea } from "@/components/app/ui";
import { unlockAchievement } from "@/lib/achievements";
import { errorToast } from "@/lib/error-toast";
import { isItemGone, moderationErrorMessage, WALL_POST_MAX_LENGTH } from "@/lib/moderation";

export const Route = createFileRoute("/_authenticated/wall")({
  head: () => ({ meta: [{ title: "Prayer Wall · Candlelit Word" }] }),
  component: Wall,
});

type Prayer = {
  id: string;
  author_name: string;
  body: string;
  prayed_count: number;
  created_at: string;
};

function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function Wall() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [anon, setAnon] = useState(false);
  const [prayedLocal, setPrayedLocal] = useState<Set<string>>(new Set());

  const feed = useQuery({
    queryKey: ["global-wall", user.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("global_prayers")
        .select("id, author_name, body, prayed_count, created_at")
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      const { data: mine } = await (supabase as any)
        .from("global_prayer_prayed")
        .select("prayer_id")
        .eq("user_id", user.id);
      // Authors are hidden from the client; the server says which posts are the user's own.
      const { data: own, error: ownError } = await supabase.rpc("my_wall_post_ids");
      if (ownError) console.error("[wall] own posts failed", ownError);
      return {
        prayers: (data ?? []) as unknown as Prayer[],
        prayed: new Set(((mine ?? []) as any[]).map((m: any) => m.prayer_id as string)),
        own: new Set<string>(own ?? []),
      };
    },
  });

  const post = useMutation({
    mutationFn: async () => {
      const text = body.trim();
      if (!text) return;
      // The server sets the author name (profile name or "Anonymous") and the counter.
      const { error } = await supabase.rpc("post_global_prayer", {
        _body: text,
        _anonymous: anon,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setBody("");
      await qc.invalidateQueries({ queryKey: ["global-wall", user.id] });
    },
    onError: (e) => errorToast("wall", "Couldn't post your prayer", e, moderationErrorMessage(e)),
  });

  async function pray(id: string) {
    if (prayedLocal.has(id) || feed.data?.prayed.has(id)) return;
    setPrayedLocal(new Set([...prayedLocal, id]));
    const { error } = await supabase.rpc("pray_for_global" as any, { _prayer_id: id } as any);
    if (error) {
      // Revert the optimistic state so the button doesn't stay stuck.
      setPrayedLocal((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      errorToast("wall", "Couldn't record your prayer", error, moderationErrorMessage(error));
      if (isItemGone(error)) void qc.invalidateQueries({ queryKey: ["global-wall", user.id] });
      return;
    }
    void unlockAchievement("intercessor");
    await qc.invalidateQueries({ queryKey: ["global-wall", user.id] });
  }

  return (
    <AppShell title="Prayer Wall">
      <div className="space-y-stack-md">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-2xl text-primary">Community Feed</h3>
          <span className="label-caps text-primary">LATEST</span>
        </div>
        <div className="gold-rule" />

        {/* Composer */}
        <Card className="space-y-3">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            maxLength={WALL_POST_MAX_LENGTH}
            placeholder="Ask the community to pray with you…"
          />
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-on-surface-variant">
              <input
                type="checkbox"
                checked={anon}
                onChange={(e) => setAnon(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Post anonymously
            </label>
            <Button
              leftIcon="send"
              loading={post.isPending}
              disabled={body.trim().length === 0}
              onClick={() => post.mutate()}
            >
              Share
            </Button>
          </div>
        </Card>

        {/* Feed */}
        {feed.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : feed.data && feed.data.prayers.length > 0 ? (
          <ul className="space-y-3">
            {feed.data.prayers.map((p) => {
              const prayed = prayedLocal.has(p.id) || feed.data!.prayed.has(p.id);
              const count =
                p.prayed_count + (prayedLocal.has(p.id) && !feed.data!.prayed.has(p.id) ? 1 : 0);
              return (
                <li key={p.id}>
                  <div className="glass-card rounded-xl p-5 transition-all duration-300 hover:shadow-[0_4px_20px_rgba(230,195,100,0.1)]">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-full border border-primary/30 p-0.5">
                        <Avatar name={p.author_name} className="h-full w-full rounded-full" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-on-surface">{p.author_name}</p>
                        <p className="text-xs text-on-surface-variant uppercase tracking-wider">
                          {timeAgo(p.created_at)}
                        </p>
                      </div>
                      {!feed.data!.own.has(p.id) && (
                        <ContentActions
                          kind="wall_post"
                          itemId={p.id}
                          onHidden={() =>
                            void qc.invalidateQueries({ queryKey: ["global-wall", user.id] })
                          }
                        />
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-on-surface mb-4">{p.body}</p>
                    <div className="flex items-center justify-between pt-4 border-t border-outline-variant/30">
                      <div className="flex gap-2">
                        <button
                          onClick={() => pray(p.id)}
                          disabled={prayed}
                          className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold transition-all active:scale-95 ${
                            prayed
                              ? "bg-primary-container text-on-primary-container"
                              : "bg-surface-variant text-on-surface-variant hover:bg-primary-container hover:text-on-primary-container"
                          }`}
                        >
                          <Icon name="front_hand" filled={prayed} className="text-base" />
                          <span className="label-caps">{prayed ? "AMEN" : "I'LL PRAY"}</span>
                        </button>
                      </div>
                      <span className="text-xs text-on-surface-variant">
                        {count} {count === 1 ? "prayer" : "prayers"}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon="volunteer_activism"
            title="The wall is quiet"
            description="Share what's on your heart, and others will pray with you."
          />
        )}
      </div>
    </AppShell>
  );
}

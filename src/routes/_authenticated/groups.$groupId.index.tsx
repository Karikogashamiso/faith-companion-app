import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app/app-shell";
import { Icon } from "@/components/app/icon";
import { ContentActions } from "@/components/app/content-actions";
import { GroupExit } from "@/components/app/group-exit";
import { GroupGone, LoadFailed } from "@/components/app/group-states";
import { Avatar, Button, Card, Chip, Textarea } from "@/components/app/ui";
import { openedFromGroup } from "@/hooks/use-groups-return";
import { unlockAchievement } from "@/lib/achievements";
import { mayBeGone, NO_SESSION, rowState, type RowState } from "@/lib/group-access";

export const Route = createFileRoute("/_authenticated/groups/$groupId/")({
  head: () => ({ meta: [{ title: "Group · Candlelit Word" }] }),
  remountDeps: ({ params }) => params,
  component: GroupHome,
});

type Group = {
  id: string;
  name: string;
  join_code: string;
  owner_id: string;
  active_plan_id: string | null;
};
type Member = { user_id: string; role: string; joined_at: string };
type Profile = { id: string; display_name: string | null; share_progress: boolean };
type PrayerRequest = {
  id: string;
  body: string;
  author_id: string;
  status: "open" | "answered" | "archived";
  created_at: string;
  testimony: string | null;
  answered_at: string | null;
};

function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function GroupHome() {
  const { groupId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const me = user.id;
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [requests, setRequests] = useState<PrayerRequest[]>([]);
  const [myPrayed, setMyPrayed] = useState<Set<string>>(new Set());
  const [newRequest, setNewRequest] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<RowState | "loading">("loading");

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  async function load(): Promise<{ group: RowState; requestIds?: string[] }> {
    const { data: auth } = await supabase.auth.getSession();
    const noSession = auth.session ? null : NO_SESSION;
    const [{ data: g, error: ge }, { data: ms, error: mse }, { data: rs, error: rse }] =
      await Promise.all([
        supabase
          .from("groups")
          .select("id, name, join_code, owner_id, active_plan_id")
          .eq("id", groupId)
          .maybeSingle(),
        supabase.from("group_members").select("user_id, role, joined_at").eq("group_id", groupId),
        supabase
          .from("prayer_requests")
          .select("id, body, author_id, status, created_at, testimony, answered_at")
          .eq("group_id", groupId)
          .order("created_at", { ascending: false }),
      ]);

    const result = rowState(g, noSession, ge, mse, rse);
    if (result === "failed") {
      console.error("[group] load failed", noSession ?? ge ?? mse ?? rse);
      // A failed refresh keeps the group that is already on screen.
      setStatus((shown) => (shown === "found" ? shown : result));
      return { group: result };
    }
    setStatus(result);
    if (result === "gone") return { group: result };
    setGroup(g as Group | null);
    setMembers((ms ?? []) as Member[]);
    setRequests((rs ?? []) as PrayerRequest[]);

    const memberIds = (ms ?? []).map((m: any) => m.user_id);
    if (memberIds.length) {
      const { data: pr } = await supabase
        .from("profiles")
        .select("id, display_name, share_progress")
        .in("id", memberIds);
      const map: Record<string, Profile> = {};
      (pr ?? []).forEach((p: any) => (map[p.id] = p));
      setProfiles(map);
    }

    if (rs && rs.length) {
      const { data: my } = await supabase
        .from("prayer_responses")
        .select("request_id")
        .eq("responder_id", me)
        .in(
          "request_id",
          rs.map((r: any) => r.id),
        );
      setMyPrayed(new Set((my ?? []).map((m: any) => m.request_id)));
    }
    return { group: result, requestIds: (rs ?? []).map((r) => r.id) };
  }

  /** Says a write failed, unless the group turns out to be gone: the screen then says that. */
  async function writeFailed(title: string, error: { code?: string }, requestId?: string) {
    console.error("[group] write failed", error);
    let description = "Please try again.";
    if (mayBeGone(error)) {
      const now = await load();
      if (now.group === "gone") return;
      if (requestId && now.requestIds && !now.requestIds.includes(requestId))
        description = "This prayer request is no longer available.";
    }
    toast.error(title, { description });
  }

  async function postRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!newRequest.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("prayer_requests").insert({
      group_id: groupId,
      author_id: me,
      body: newRequest.trim(),
      status: "open",
    });
    setBusy(false);
    if (error) await writeFailed("Couldn't post request", error);
    else {
      setNewRequest("");
      void load();
    }
  }

  async function prayFor(reqId: string) {
    const { error } = await supabase
      .from("prayer_responses")
      .insert({ request_id: reqId, responder_id: me, prayed: true });
    if (error) {
      await writeFailed("Couldn't record your prayer", error, reqId);
      return;
    }
    setMyPrayed(new Set([...myPrayed, reqId]));
    void unlockAchievement("intercessor");
    void load(); // refresh prayed counts
  }

  if (status === "gone") return <GroupGone title="Group" />;
  if (status === "failed")
    return (
      <LoadFailed
        title="Group"
        description="Couldn't load this group"
        backTo={{ to: "/groups" }}
        onRetry={() => {
          setStatus("loading");
          void load();
        }}
      />
    );
  if (!group)
    return (
      <AppShell title="Group" backTo={{ to: "/groups" }}>
        <p className="text-sm text-on-surface-variant">Loading…</p>
      </AppShell>
    );

  const isOwner = me === group.owner_id;
  const threeDaysAgo = Date.now() - 3 * 24 * 3600 * 1000;
  const followups = requests.filter(
    (r) =>
      r.status === "open" && myPrayed.has(r.id) && new Date(r.created_at).getTime() < threeDaysAgo,
  );

  return (
    <AppShell title={group.name} backTo={{ to: "/groups" }}>
      <div className="space-y-stack-lg">
        <header className="space-y-2">
          <h1 className="break-words font-serif text-3xl text-primary">{group.name}</h1>
          <p className="flex flex-wrap items-center gap-1 text-sm text-on-surface-variant">
            <Icon name="group" className="text-base text-wood-warm" />
            {members.length} {members.length === 1 ? "member" : "members"} · share this code to
            invite:{" "}
            <span className="rounded-lg bg-crisis-blue px-2 py-0.5 font-mono text-xs font-bold text-primary">
              {group.join_code}
            </span>
          </p>
        </header>

        {followups.length > 0 && (
          <Card tone="info" className="space-y-2">
            <h2 className="flex items-center gap-2 font-serif text-lg text-primary">
              <Icon name="favorite" filled className="text-base text-wood-warm" />
              Want to check in?
            </h2>
            <p className="text-xs text-on-surface-variant">
              You prayed for these earlier — see how things are going.
            </p>
            <ul className="space-y-1 text-sm text-on-surface">
              {followups.map((r) => (
                <li key={r.id} className="line-clamp-1">
                  · {r.body}
                </li>
              ))}
            </ul>
          </Card>
        )}

        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-primary">Prayer requests</h2>
          <form onSubmit={postRequest}>
            <Card className="space-y-2">
              <Textarea
                value={newRequest}
                onChange={(e) => setNewRequest(e.target.value)}
                placeholder="Share what's on your heart…"
                rows={3}
                maxLength={1000}
              />
              <Button type="submit" leftIcon="send" disabled={busy || !newRequest.trim()}>
                Post request
              </Button>
            </Card>
          </form>

          {requests.length === 0 ? (
            <Card className="text-center text-sm text-on-surface-variant">
              No prayer requests here right now. Share what's on your heart.
            </Card>
          ) : (
            <ul className="space-y-3">
              {requests.map((r) => {
                const author = profiles[r.author_id];
                return (
                  <li key={r.id}>
                    <Card>
                      <div className="flex items-center justify-between text-xs text-on-surface-variant">
                        <span className="flex items-center gap-2">
                          <Avatar name={author?.display_name ?? "M"} className="h-7 w-7" />
                          {author?.display_name ?? "Member"} · {timeAgo(r.created_at)}
                        </span>
                        <span className="flex items-center gap-1">
                          {r.status === "answered" && (
                            <Chip tone="accent" icon="check">
                              Answered
                            </Chip>
                          )}
                          {r.author_id !== me && (
                            <ContentActions
                              kind="group_request"
                              itemId={r.id}
                              onHidden={() => void load()}
                              className="-my-2 -mr-2"
                            />
                          )}
                        </span>
                      </div>
                      <p className="mt-3 whitespace-pre-wrap text-on-surface">{r.body}</p>
                      {r.testimony && (
                        <p className="mt-3 rounded-lg bg-crisis-blue p-3 font-serif text-sm italic text-primary">
                          “{r.testimony}”
                        </p>
                      )}
                      <div className="mt-4 flex items-center gap-4 border-t border-divider-soft pt-3">
                        <button
                          onClick={() => prayFor(r.id)}
                          disabled={myPrayed.has(r.id)}
                          className="flex items-center gap-1.5 text-sm font-semibold text-primary transition-gentle hover:text-wood-warm disabled:text-on-surface-variant"
                        >
                          <Icon
                            name="front_hand"
                            filled={myPrayed.has(r.id)}
                            className="text-base"
                          />
                          {myPrayed.has(r.id) ? "You prayed" : "I prayed for this"}
                        </button>
                        <Link
                          to="/groups/$groupId/requests/$requestId"
                          params={{ groupId, requestId: r.id }}
                          state={openedFromGroup}
                          className="ml-auto flex items-center gap-1 text-sm text-on-surface-variant hover:text-primary"
                        >
                          Open
                          <Icon name="arrow_forward" className="text-base" />
                        </Link>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="font-serif text-2xl text-primary">Members</h2>
          <ul className="overflow-hidden rounded-xl border border-divider-soft bg-card text-sm">
            {members.map((m, i) => {
              const p = profiles[m.user_id];
              return (
                <li
                  key={m.user_id}
                  className={`flex items-center justify-between p-4 ${
                    i > 0 ? "border-t border-divider-soft" : ""
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-xs font-bold text-primary">
                      {(p?.display_name ?? "M").charAt(0).toUpperCase()}
                    </span>
                    <span className="font-medium text-on-surface">
                      {p?.display_name ?? "Member"}
                    </span>
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    {m.role}
                    {p?.share_progress ? " · sharing progress" : ""}
                  </span>
                </li>
              );
            })}
          </ul>
          {isOwner && (
            <p className="pt-2 text-xs text-on-surface-variant">
              You're the owner. Invite by sharing the join code above.
            </p>
          )}
        </section>

        <section className="border-t border-divider-soft pt-6">
          <GroupExit group={group} userId={me} onStale={async () => (await load()).group} />
        </section>
      </div>
    </AppShell>
  );
}

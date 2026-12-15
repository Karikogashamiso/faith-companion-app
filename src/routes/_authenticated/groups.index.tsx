import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app/app-shell";
import { LoadFailedCard } from "@/components/app/group-states";
import { Icon } from "@/components/app/icon";
import {
  Button,
  Card,
  Chip,
  EmptyState,
  IconBadge,
  Input,
  ListRow,
  ScreenTitle,
  SectionHeader,
  Skeleton,
} from "@/components/app/ui";
import { NO_SESSION } from "@/lib/group-access";
import { exitsSoFar, onGroupExit, withoutExited } from "@/lib/group-exits";

export const Route = createFileRoute("/_authenticated/groups/")({
  head: () => ({ meta: [{ title: "Groups · Candlelit Word" }] }),
  component: GroupsPage,
});

type Group = { id: string; name: string; join_code: string; owner_id: string };

function GroupsPage() {
  const navigate = useNavigate();
  const { user } = Route.useRouteContext();
  const [read, setRead] = useState<{ rows: Group[]; exits: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  useSyncExternalStore(onGroupExit, exitsSoFar, exitsSoFar);
  const groups = read && withoutExited(read.rows, read.exits);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    const exits = exitsSoFar();
    const { data: auth } = await supabase.auth.getSession();
    const { data, error: readError } = await supabase
      .from("groups")
      .select("id, name, join_code, owner_id")
      .order("created_at", { ascending: false });
    const error = auth.session ? readError : NO_SESSION;
    if (error) console.error("[groups] load failed", error);
    else setRead({ rows: (data ?? []) as Group[], exits });
    setFailed(Boolean(error));
  }

  async function createGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setCreateError(null);
    setJoinError(null);
    const { data, error } = await supabase
      .from("groups")
      // The database generates the join code.
      .insert({ name: name.trim(), owner_id: user.id })
      .select("id")
      .single();
    setBusy(false);
    if (error) {
      console.error("[groups] create failed", error);
      setCreateError("Couldn't create the group. Check your connection and try again.");
      return;
    }
    setName("");
    navigate({ to: "/groups/$groupId", params: { groupId: data.id }, state: { groupsBack: 1 } });
  }

  async function joinGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setJoinError(null);
    setCreateError(null);
    const { data, error } = await supabase.rpc("join_group_by_code", {
      _code: code.trim(),
    });
    setBusy(false);
    if (error) {
      const tooMany = error.message.includes("too_many_attempts");
      if (!tooMany) console.error("[groups] join failed", error);
      setJoinError(
        tooMany
          ? "Too many wrong codes. Please try again in an hour."
          : "Couldn't join the group. Check your connection and try again.",
      );
      return;
    }
    if (!data) {
      setJoinError("That code didn't match a group.");
      return;
    }
    setCode("");
    navigate({
      to: "/groups/$groupId",
      params: { groupId: data as string },
      state: { groupsBack: 1 },
    });
  }

  return (
    <AppShell title="Groups">
      <div className="space-y-stack-lg">
        <ScreenTitle
          title="Groups"
          subtitle="A small group, family, or church circle. Everything posted here is only visible to members."
        />

        <section className="space-y-3">
          <SectionHeader>Your groups</SectionHeader>
          {!groups && failed ? (
            <LoadFailedCard
              title="Couldn't load your groups"
              onRetry={() => {
                setFailed(false);
                void load();
              }}
            />
          ) : !groups ? (
            <Skeleton className="h-16" />
          ) : groups.length === 0 ? (
            <EmptyState
              icon="groups"
              title="No groups yet"
              description="Join one with a code, or start your own below."
            />
          ) : (
            <ul className="space-y-2">
              {groups.map((g) => (
                <li key={g.id}>
                  <Link
                    to="/groups/$groupId"
                    params={{ groupId: g.id }}
                    state={{ groupsBack: 1 }}
                    className="block"
                  >
                    <ListRow
                      leading={<IconBadge name="diversity_3" tone="neutral" />}
                      title={g.name}
                      trailing={
                        <Chip tone="info" className="font-mono">
                          {g.join_code}
                        </Chip>
                      }
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="grid gap-gutter sm:grid-cols-2">
          <form onSubmit={joinGroup}>
            <Card className="space-y-3">
              <h2 className="flex items-center gap-2 font-serif text-xl text-primary">
                <Icon name="login" className="text-base text-wood-warm" />
                Join with a code
              </h2>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="K7QM2XWP9D"
                maxLength={12}
                className="font-mono uppercase"
              />
              <FormError text={joinError} />
              <Button type="submit" block disabled={busy}>
                Join group
              </Button>
            </Card>
          </form>

          <form onSubmit={createGroup}>
            <Card className="space-y-3">
              <h2 className="flex items-center gap-2 font-serif text-xl text-primary">
                <Icon name="add_circle" className="text-base text-wood-warm" />
                Create a group
              </h2>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Group name"
                maxLength={80}
              />
              <FormError text={createError} />
              <Button type="submit" variant="secondary" block disabled={busy}>
                Create
              </Button>
            </Card>
          </form>
        </section>
      </div>
    </AppShell>
  );
}

function FormError({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
      {text}
    </p>
  );
}

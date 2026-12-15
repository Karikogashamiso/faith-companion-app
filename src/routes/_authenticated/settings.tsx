import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { apiErrorMessage, callFunction } from "@/lib/api";
import { signOut } from "@/lib/sign-out";
import { toast } from "sonner";
import { AppShell } from "@/components/app/app-shell";
import { Icon } from "@/components/app/icon";
import { Button, Card, IconBadge } from "@/components/app/ui";
import { getStoredTheme, setTheme, type Theme } from "@/lib/theme";
import { entitlementQueryKey, fetchEntitlement } from "@/hooks/use-entitlement";
import { followAppReturns, rememberStoreVisit } from "@/lib/store-return";
import { storeLinks } from "@/lib/store-subscriptions";
import { companionStatus } from "@/lib/companion-offer";
import { SETTINGS_SITE_PAGES } from "@/lib/site-pages";
import { resolveVersionId, type BibleVersion } from "@/lib/bible-versions";
import { pickableVersionsQuery } from "@/hooks/use-pickable-versions";
import { useBackButton } from "@/hooks/use-back-button";
import { AdminSettingsRow } from "@/components/app/admin-settings-row";
import { SETTINGS_TRADITIONS, TRADITION_LABELS, type Tradition } from "@/lib/traditions";
import { errorToast } from "@/lib/error-toast";

const THEME_OPTIONS: { value: Theme; label: string; icon: string }[] = [
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
  { value: "candlelit", label: "Candlelit", icon: "local_fire_department" },
  { value: "system", label: "System", icon: "contrast" },
];

function AppearanceToggle() {
  const [theme, setThemeState] = useState<Theme>(() => getStoredTheme());
  return (
    <div
      role="radiogroup"
      aria-label="Appearance"
      className="grid grid-cols-2 gap-1 rounded-lg border border-divider-soft bg-card p-1"
    >
      {THEME_OPTIONS.map((o) => {
        const active = theme === o.value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            onClick={() => {
              setTheme(o.value);
              setThemeState(o.value);
            }}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-md text-sm font-semibold transition-gentle ${
              active ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"
            }`}
          >
            <Icon name={o.icon} filled={active} className="text-base" />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings · Candlelit Word" }] }),
  component: Settings,
});

type Profile = {
  id: string;
  display_name: string | null;
  tradition: Tradition | null;
  ai_enabled: boolean;
  default_version_id: string | null;
};

function Settings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = Route.useRouteContext();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [versions, setVersions] = useState<BibleVersion[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  // null: not deleting; otherwise the stores the caller has an active subscription in.
  const [deleteStores, setDeleteStores] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const entitlement = useQuery({
    queryKey: entitlementQueryKey(user.id),
    queryFn: fetchEntitlement,
  });
  const status = companionStatus(entitlement.data ?? null);

  // Android back on the delete confirmation does what "Keep my account" does.
  useBackButton(() => {
    if (!deleting) setDeleteStores(null);
  }, deleteStores !== null);

  useEffect(() => {
    void load();
  }, []);

  // The Companion row follows a cancel made in the store's own app.
  useEffect(
    () =>
      followAppReturns({
        read: () =>
          queryClient.fetchQuery({
            queryKey: entitlementQueryKey(user.id),
            queryFn: fetchEntitlement,
            staleTime: 0,
          }),
      }),
    [queryClient, user.id],
  );

  async function load() {
    try {
      const [{ data: prof, error: profErr }, vers] = await Promise.all([
        supabase
          .from("profiles")
          .select("id,display_name,tradition,ai_enabled,default_version_id")
          .eq("id", user.id)
          .maybeSingle(),
        queryClient.fetchQuery(pickableVersionsQuery),
      ]);
      if (profErr) throw profErr;
      if (prof) setProfile(prof as unknown as Profile);
      setVersions(vers);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }

  async function update(patch: Partial<Profile>) {
    if (!profile) return;
    const prev = profile;
    setSaving(true);
    setMsg(null);
    setProfile({ ...profile, ...patch });
    const { error } = await supabase
      .from("profiles")
      .update(patch as never)
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      setProfile(prev); // revert the optimistic change on failure
      errorToast("settings", "Couldn't save", error);
      return;
    }
    setMsg("Saved");
    setTimeout(() => setMsg(null), 1500);
  }

  async function handleSignOut() {
    await signOut(queryClient);
    navigate({ to: "/auth", replace: true });
  }

  async function startDelete() {
    try {
      const current = await queryClient.fetchQuery({
        queryKey: entitlementQueryKey(user.id),
        queryFn: fetchEntitlement,
        staleTime: 0,
      });
      setDeleteStores(current.storeSubscriptions);
    } catch (err) {
      console.error("[settings] entitlement check before delete failed", err);
      setDeleteStores([]);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await callFunction("delete-account");
    } catch (err) {
      console.error("[settings] delete-account failed", err);
      toast.error("Couldn't delete your account", { description: apiErrorMessage(err) });
      setDeleting(false);
      return;
    }
    await signOut(queryClient);
    navigate({ to: "/", replace: true });
  }

  if (!profile) {
    return (
      <AppShell title="Settings">
        {loadError ? (
          <div className="space-y-3 text-center">
            <p className="text-sm text-on-surface-variant">Couldn't load your settings.</p>
            <button
              onClick={() => {
                setLoadError(false);
                void load();
              }}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary"
            >
              Try again
            </button>
          </div>
        ) : (
          <p className="text-sm text-on-surface-variant">Loading…</p>
        )}
      </AppShell>
    );
  }

  return (
    <AppShell title="Settings">
      <div className="space-y-stack-lg">
        <div className="flex items-center justify-between">
          <h1 className="font-serif text-3xl text-primary">Settings</h1>
          <span
            className={`text-xs ${msg === "Saved" ? "text-wood-warm" : "text-on-surface-variant"}`}
          >
            {msg ?? (saving ? "Saving…" : "")}
          </span>
        </div>

        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-wood-warm">
            Account
          </h2>
          <Card padding="sm">
            <div className="text-xs uppercase tracking-wide text-on-surface-variant">
              Signed in as
            </div>
            <div className="text-sm font-medium text-primary">{user.email}</div>
          </Card>
          <Link to="/companion" className="block">
            <Card padding="sm" interactive className="flex items-center justify-between">
              <span className="flex items-center gap-3">
                <IconBadge name="diamond" filled tone="ink" />
                <span>
                  <span className="block text-sm font-semibold text-primary">Companion</span>
                  {!entitlement.isPending && !status && (
                    <span className="block text-xs text-on-surface-variant">
                      Plans and what a subscription adds
                    </span>
                  )}
                </span>
              </span>
              <span className="flex items-center gap-2">
                {status && (
                  <span className="rounded-lg bg-crisis-blue px-2 py-0.5 text-xs font-bold text-primary">
                    {status}
                  </span>
                )}
                <Icon name="arrow_forward" className="text-on-surface-variant" />
              </span>
            </Card>
          </Link>
        </section>

        <Field label="Display name">
          <input
            type="text"
            value={profile.display_name ?? ""}
            onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
            onBlur={(e) => update({ display_name: e.target.value })}
            className="h-11 w-full rounded-lg border border-divider-soft bg-card px-3 text-sm focus:border-primary focus:outline-none"
          />
        </Field>

        <Field label="Tradition">
          <select
            value={profile.tradition ?? ""}
            onChange={(e) => update({ tradition: e.target.value as Tradition })}
            className="h-11 w-full rounded-lg border border-divider-soft bg-card px-3 text-sm focus:border-primary focus:outline-none"
          >
            <option value="" disabled>
              Choose…
            </option>
            {SETTINGS_TRADITIONS.map((t) => (
              <option key={t} value={t}>
                {TRADITION_LABELS[t]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Translation">
          <select
            value={resolveVersionId(profile.default_version_id, versions) ?? ""}
            onChange={(e) => update({ default_version_id: e.target.value })}
            className="h-11 w-full rounded-lg border border-divider-soft bg-card px-3 text-sm focus:border-primary focus:outline-none"
          >
            <option value="" disabled>
              Choose…
            </option>
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.abbreviation})
              </option>
            ))}
          </select>
        </Field>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-wood-warm">
            Reminders
          </h2>
          <Link
            to="/reminders"
            className="flex items-center gap-3 rounded-xl border border-divider-soft bg-card p-4 transition-colors hover:border-wood-warm"
          >
            <Icon name="alarm" className="text-wood-warm" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-primary">Daily reminders</div>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Verse and prayer reminders, their times and days.
              </p>
            </div>
            <Icon name="chevron_right" className="text-on-surface-variant" />
          </Link>
        </section>

        <Link
          to="/blocked-users"
          className="flex items-center gap-3 rounded-xl border border-divider-soft bg-card p-4 transition-colors hover:border-wood-warm"
        >
          <Icon name="person_off" className="text-wood-warm" />
          <div className="min-w-0 flex-1 text-sm font-semibold text-primary">Blocked users</div>
          <Icon name="chevron_right" className="text-on-surface-variant" />
        </Link>
        <AdminSettingsRow userId={user.id} />

        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-wood-warm">
            AI Study Helper
          </h2>
          <Card padding="sm">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <Icon name="auto_awesome" className="mt-0.5 text-wood-warm" />
                <div>
                  <div className="text-sm font-semibold text-primary">Enable AI study</div>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Optional. Citation-locked — only quotes verses we&apos;ve retrieved.
                  </p>
                </div>
              </div>
              <button
                role="switch"
                aria-checked={profile.ai_enabled}
                onClick={() => update({ ai_enabled: !profile.ai_enabled })}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  profile.ai_enabled ? "bg-primary" : "bg-surface-container-high"
                }`}
              >
                <span
                  className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-card shadow transition-transform ${
                    profile.ai_enabled ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
          </Card>
        </section>

        <Field label="Appearance">
          <AppearanceToggle />
        </Field>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-wood-warm">
            Help & legal
          </h2>
          <ul className="divide-y divide-divider-soft overflow-hidden rounded-xl border border-divider-soft bg-card">
            {SETTINGS_SITE_PAGES.map((page) => (
              <li key={page.url}>
                <a
                  href={page.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-container-low"
                >
                  <Icon name={page.icon} className="text-wood-warm" />
                  <span className="min-w-0 flex-1 text-sm font-semibold text-primary">
                    {page.label}
                  </span>
                  <Icon name="open_in_new" className="text-base text-on-surface-variant" />
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2 border-t border-divider-soft pt-6">
          <Button variant="secondary" block leftIcon="logout" onClick={handleSignOut}>
            Sign out
          </Button>
          {deleteStores === null ? (
            <>
              <Button variant="destructive" block onClick={startDelete}>
                Delete account
              </Button>
              <p className="pt-2 text-center text-xs text-on-surface-variant">
                Deleting your account is permanent.
              </p>
            </>
          ) : (
            <Card
              tone="sunken"
              className="space-y-3"
              role="alertdialog"
              aria-label="Delete account"
            >
              <p className="text-sm font-semibold text-on-surface">Delete your account?</p>
              <p className="text-sm text-on-surface-variant">
                This permanently removes your profile, prayers, progress, and any groups you own,
                for everyone in them. This cannot be undone.
              </p>
              {deleteStores.length > 0 && (
                <StoreSubscriptionNotice
                  stores={deleteStores}
                  onOpenStore={() => rememberStoreVisit(entitlement.data ?? null)}
                />
              )}
              <Button variant="destructive" block loading={deleting} onClick={handleDelete}>
                Delete permanently
              </Button>
              <Button
                variant="secondary"
                block
                disabled={deleting}
                onClick={() => setDeleteStores(null)}
              >
                Keep my account
              </Button>
            </Card>
          )}
        </section>
      </div>
    </AppShell>
  );
}

function StoreSubscriptionNotice({
  stores,
  onOpenStore,
}: {
  stores: string[];
  onOpenStore: () => void;
}) {
  const links = storeLinks(stores);
  return (
    <div
      role="note"
      className="space-y-2 rounded-lg border border-wood-warm/40 bg-secondary-container/40 p-3 text-sm"
    >
      <p className="font-semibold text-on-surface">Your subscription stays active</p>
      <p className="text-on-surface-variant">
        Deleting your account does not cancel your Companion subscription. Only you can cancel it,
        in the store you subscribed in. Cancel it there first so you are not charged again.
      </p>
      {links.length > 0 ? (
        <ul className="space-y-1">
          {links.map((l) => (
            <li key={l.url}>
              <a
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onOpenStore}
                className="font-semibold text-primary underline"
              >
                Manage subscriptions in {l.label}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-on-surface-variant">
          Open the subscriptions page of the store you subscribed in.
        </p>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="text-xs font-semibold uppercase tracking-widest text-wood-warm">
        {label}
      </span>
      {children}
    </label>
  );
}

import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { type Entitlement, useEntitlement } from "@/hooks/use-entitlement";
import { AppShell } from "@/components/app/app-shell";
import { Icon } from "@/components/app/icon";
import { getLocalizedPricing } from "@/lib/pricing";
import { APP_STORE_PAGES } from "@/lib/app-store-pages";
import { storeLinks } from "@/lib/store-subscriptions";
import { isNativePlatform } from "@/lib/native";
import { configureIap, purchasePlan, restoreNative } from "@/lib/native-iap";
import { AI_DAILY_LIMITS } from "../../../supabase/functions/_shared/ai-limits.ts";

type PlanId =
  | "companion_weekly"
  | "companion_monthly"
  | "companion_annual"
  | "companion_lifetime";

export const Route = createFileRoute("/_authenticated/companion")({
  beforeLoad: async () => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    const { data: profile } = await supabase
      .from("profiles")
      .select("ai_enabled")
      .eq("id", userData.user.id)
      .maybeSingle();
    if (profile && profile.ai_enabled === false) {
      throw redirect({ to: "/settings" });
    }
  },
  head: () => ({
    meta: [
      { title: "Companion · Candlelit Word" },
      {
        name: "description",
        content:
          "Companion unlocks depth — more AI study each day, advanced plans, leader tools. Scripture itself is always free.",
      },
    ],
  }),
  component: CompanionPaywall,
});

function CompanionPaywall() {
  const { entitlement, aiUsedToday, aiDailyLimit, reload } = useEntitlement();
  const pricing = getLocalizedPricing();
  const isCompanion = entitlement?.isCompanion ?? false;

  // Purchases happen only in the native shell, through the store.
  const canPurchase = isNativePlatform();
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);
  const [restoring, setRestoring] = useState(false);

  // In the native shell, initialize RevenueCat with the user's uid (so the
  // RevenueCat webhook reconciles the purchase to this account).
  useEffect(() => {
    if (!canPurchase) return;
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) void configureIap(data.user.id);
    });
  }, [canPurchase]);

  async function handleSubscribe(plan: PlanId) {
    if (!canPurchase) return;
    setBusyPlan(plan);
    try {
      const res = await purchasePlan(plan);
      if (res.ok) {
        toast.success("Thank you for subscribing!", {
          description: "Your Companion access is activating.",
        });
        void reload();
      } else if (res.reason !== "cancelled") {
        console.error("[companion] purchase failed", res.reason, res.message);
        toast.error("Purchase didn't complete", {
          description: res.message ?? "Please try again.",
        });
      }
    } catch (e) {
      console.error("[companion] purchase failed", e);
      toast.error("Purchase didn't complete", { description: "Please try again." });
    } finally {
      setBusyPlan(null);
    }
  }

  async function handleRestore() {
    setRestoring(true);
    try {
      const res = await restoreNative();
      if (res.ok) {
        void reload();
        toast.success("Purchases restored");
      } else {
        toast.error("Couldn't restore purchases", {
          description:
            "Check that you're signed in to the store you subscribed in, then try again.",
        });
      }
    } finally {
      setRestoring(false);
    }
  }

  return (
    <AppShell title="Companion">
      <div className="space-y-stack-lg">
        <header className="space-y-3 text-center">
          <div className="flex justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-on-primary">
              <Icon name="diamond" filled />
            </div>
          </div>
          <h1 className="font-serif text-4xl tracking-tight text-primary">
            Companion
          </h1>
          <p className="mx-auto max-w-md text-on-surface-variant">
            Depth, not access. The Bible, search, the daily verse, the widget,
            one reading plan, groups, and prayer requests are{" "}
            <strong className="text-primary">free forever</strong>.
          </p>
        </header>

        {isCompanion && entitlement ? (
          <SubscriberCard entitlement={entitlement} />
        ) : (
          <section className="space-y-1 rounded-xl border border-divider-soft bg-card p-5">
            <p className="text-sm text-on-surface">
              You've used <strong className="text-primary">{aiUsedToday}</strong>{" "}
              of <strong className="text-primary">{aiDailyLimit}</strong> free AI
              study sessions today.
            </p>
            <p className="text-xs text-on-surface-variant">
              The free allowance resets each day. No tricks, no nags.
            </p>
          </section>
        )}

        <section className="grid gap-3 rounded-xl border border-divider-soft bg-card p-6">
          <h2 className="font-serif text-xl text-primary">What's always free</h2>
          <FeatureList
            accent="wood-warm"
            items={[
              "Full Bible reading & translation switching",
              "Keyword search across Scripture",
              "Daily verse + lock-screen widget",
              "One reading plan at a time",
              "Joining groups, posting prayer requests, praying for others",
              "A daily allowance of AI study sessions",
            ]}
          />
        </section>

        <section className="grid gap-3 rounded-xl border-2 border-primary bg-card p-6">
          <h2 className="font-serif text-xl text-primary">What Companion adds</h2>
          <FeatureList
            accent="primary"
            items={[
              `${AI_DAILY_LIMITS.ask.companion} AI study questions a day`,
              "Full audio library — guided prayer, Scripture & sleep",
              "Multiple reading plans & saved study notes",
              "Group leader tools: larger groups, plan scheduling, exports",
              "Early access to new translations as licensing allows",
            ]}
          />
        </section>

        {!isCompanion && (
          <>
            <section className="grid gap-3 sm:grid-cols-2">
              <PlanCard
                id="companion_weekly"
                label="Weekly"
                price={pricing.weekly}
                cadence="per week"
                note="Most flexible"
                onSelect={canPurchase ? handleSubscribe : undefined}
                busy={busyPlan === "companion_weekly"}
                disabled={busyPlan !== null}
              />
              <PlanCard
                id="companion_monthly"
                label="Monthly"
                price={pricing.monthly}
                cadence="per month"
                note=""
                onSelect={canPurchase ? handleSubscribe : undefined}
                busy={busyPlan === "companion_monthly"}
                disabled={busyPlan !== null}
              />
              <PlanCard
                id="companion_annual"
                label="Annual"
                price={pricing.annual}
                cadence="per year"
                note={`${pricing.annualPerMonth}/mo · save ${pricing.annualSavingsPct}%`}
                highlight
                onSelect={canPurchase ? handleSubscribe : undefined}
                busy={busyPlan === "companion_annual"}
                disabled={busyPlan !== null}
              />
              <PlanCard
                id="companion_lifetime"
                label="Lifetime"
                price={pricing.lifetime}
                cadence="one payment"
                note=""
                onSelect={canPurchase ? handleSubscribe : undefined}
                busy={busyPlan === "companion_lifetime"}
                disabled={busyPlan !== null}
              />
            </section>
            <p className="text-center text-xs text-on-surface-variant">
              Shown in your local currency. The store shows the final price.
            </p>
            {!canPurchase && <GetTheApp />}
          </>
        )}

        <section className="space-y-2 rounded-xl border border-divider-soft bg-surface-container-low p-5 text-sm text-on-surface-variant">
          <p>
            <strong className="text-primary">Honest terms.</strong> 7-day free
            trial on annual; cancel anytime from your store account and you keep
            access through the period you paid for. We never sell or share your
            reading, prayer, or AI history.
          </p>
          {canPurchase && (
            <button
              onClick={handleRestore}
              disabled={restoring}
              className="font-semibold text-primary hover:underline disabled:opacity-50"
            >
              {restoring ? "Restoring…" : "Restore purchases"}
            </button>
          )}
        </section>
      </div>
    </AppShell>
  );
}

function SubscriberCard({ entitlement }: { entitlement: Entitlement }) {
  const links = storeLinks(entitlement.storeSubscriptions);
  const upcoming = (iso: string | null) =>
    iso && Date.parse(iso) > Date.now()
      ? new Date(iso).toLocaleDateString(undefined, { dateStyle: "long" })
      : null;
  const trialEnds = upcoming(entitlement.trial_ends_at);
  const periodEnds = upcoming(entitlement.expires_at);
  return (
    <section className="flex items-start gap-3 rounded-xl border border-divider-soft bg-crisis-blue p-5 text-primary">
      <Icon name="verified" filled className="mt-0.5" />
      <div className="space-y-1">
        <p className="font-semibold">You're on Companion.</p>
        {entitlement.tier === "companion_gift" ? (
          <p className="text-sm text-on-surface-variant">Companion was given to you as a gift.</p>
        ) : trialEnds ? (
          <p className="text-sm text-on-surface-variant">Your free trial runs until {trialEnds}.</p>
        ) : periodEnds ? (
          <p className="text-sm text-on-surface-variant">Current period ends {periodEnds}.</p>
        ) : null}
        <p className="text-sm text-on-surface-variant">
          Thanks for supporting the work. Your subscription is managed in the store you
          subscribed in.
        </p>
        {links.map((l) => (
          <a
            key={l.url}
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block font-semibold text-primary hover:underline"
          >
            Manage subscription in {l.label}
          </a>
        ))}
      </div>
    </section>
  );
}

/** Shown in a browser, where nothing can be bought. */
function GetTheApp() {
  return (
    <section
      role="note"
      className="space-y-2 rounded-xl border border-wood-warm/40 bg-card p-5 text-sm"
    >
      <p className="flex items-center gap-2 font-semibold text-primary">
        <Icon name="smartphone" className="text-base" />
        Companion is bought in the mobile app
      </p>
      <p className="text-on-surface-variant">
        Subscribe in the Candlelit Word app for iPhone or Android, signed in with this
        account. Companion then unlocks here too.
      </p>
      {APP_STORE_PAGES.map((p) => (
        <a
          key={p.url}
          href={p.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block font-semibold text-primary hover:underline"
        >
          Get the app on {p.label}
        </a>
      ))}
    </section>
  );
}

function FeatureList({
  items,
  accent,
}: {
  items: string[];
  accent: "primary" | "wood-warm";
}) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map((it) => (
        <li key={it} className="flex items-start gap-2 text-on-surface">
          <Icon
            name="check_circle"
            filled
            className={`mt-0.5 text-base ${
              accent === "primary" ? "text-primary" : "text-wood-warm"
            }`}
          />
          {it}
        </li>
      ))}
    </ul>
  );
}

function PlanCard({
  id,
  label,
  price,
  cadence,
  note,
  highlight,
  onSelect,
  busy,
  disabled,
}: {
  id: PlanId;
  label: string;
  price: string;
  cadence: string;
  note: string;
  highlight?: boolean;
  /** Omitted where nothing can be bought: the card only shows the price. */
  onSelect?: (plan: PlanId) => void;
  busy: boolean;
  disabled: boolean;
}) {
  const className = `relative flex flex-col items-start gap-1 rounded-xl border bg-card p-5 text-left transition-all ${
    highlight ? "border-2 border-primary" : "border border-divider-soft"
  }`;
  const content = (
    <>
      <span className="text-sm font-semibold uppercase tracking-wide text-on-surface-variant">
        {label}
      </span>
      <span className="font-serif text-3xl text-primary">{price}</span>
      <span className="text-xs text-on-surface-variant">{cadence}</span>
      {note && <span className="mt-1 text-xs font-semibold text-wood-warm">{note}</span>}
      {busy && <span className="mt-1 text-xs font-semibold text-primary">Starting…</span>}
    </>
  );
  if (!onSelect) return <div className={className}>{content}</div>;
  return (
    <button
      onClick={() => onSelect(id)}
      disabled={disabled}
      aria-busy={busy}
      className={`${className} hover:border-wood-warm disabled:opacity-60`}
    >
      {content}
    </button>
  );
}

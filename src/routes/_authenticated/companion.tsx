import { createFileRoute } from "@tanstack/react-router";
import { type Entitlement, useEntitlement } from "@/hooks/use-entitlement";
import { useStorePlans } from "@/hooks/use-store-plans";
import { AppShell } from "@/components/app/app-shell";
import { CompanionPurchase } from "@/components/app/companion-purchase";
import { FeatureList } from "@/components/app/feature-list";
import { Icon } from "@/components/app/icon";
import { alwaysFree, companionBenefits } from "@/lib/companion-offer";
import { storeLinks } from "@/lib/store-subscriptions";

// Open whatever the AI setting is: subscription state, plans and restore are not AI features.
export const Route = createFileRoute("/_authenticated/companion")({
  head: () => ({
    meta: [
      { title: "Companion · Candlelit Word" },
      {
        name: "description",
        content:
          "Companion adds more AI study each day and the Companion reading plans. Scripture itself is always free.",
      },
    ],
  }),
  component: CompanionPaywall,
});

function CompanionPaywall() {
  const { entitlement, aiUsedToday, aiDailyLimit, reload } = useEntitlement();
  const store = useStorePlans();
  const isCompanion = entitlement?.isCompanion ?? false;

  async function showSubscriber() {
    await reload();
    window.scrollTo({ top: 0, behavior: "smooth" });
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
          <p className="mx-auto max-w-md text-on-surface-variant">
            Depth, not access. The Bible, search, the daily verse, the free reading plans, groups,
            and prayer requests are <strong className="text-primary">free forever</strong>.
          </p>
        </header>

        {isCompanion && entitlement ? (
          <>
            <SubscriberCard entitlement={entitlement} />
            <section className="grid gap-3 rounded-xl border-2 border-primary bg-card p-6">
              <h2 className="font-serif text-xl text-primary">What Companion adds</h2>
              <FeatureList accent="primary" items={companionBenefits()} />
            </section>
          </>
        ) : (
          <>
            <CompanionPurchase store={store} onActive={showSubscriber} />
            <section className="space-y-1 rounded-xl border border-divider-soft bg-card p-5">
              <p className="text-sm text-on-surface">
                You've used <strong className="text-primary">{aiUsedToday}</strong> of{" "}
                <strong className="text-primary">{aiDailyLimit}</strong> free AI study questions
                today.
              </p>
              <p className="text-xs text-on-surface-variant">
                The free allowance resets each day. No tricks, no nags.
              </p>
            </section>
          </>
        )}

        <section className="grid gap-3 rounded-xl border border-divider-soft bg-card p-6">
          <h2 className="font-serif text-xl text-primary">What's always free</h2>
          <FeatureList accent="wood-warm" items={alwaysFree()} />
        </section>

        <section className="rounded-xl border border-divider-soft bg-surface-container-low p-5 text-sm text-on-surface-variant">
          <p>
            <strong className="text-primary">Honest terms.</strong> Cancel anytime from your store
            account and you keep access through the period you paid for. We never sell your reading,
            prayer, or AI history, and never use it for advertising.
          </p>
        </section>
      </div>
    </AppShell>
  );
}

function SubscriberCard({ entitlement }: { entitlement: Entitlement }) {
  const links = storeLinks(entitlement.storeSubscriptions);
  const upcoming = (iso: string | null) =>
    iso && Date.parse(iso) > Date.now()
      ? new Date(iso).toLocaleDateString("en-US", { dateStyle: "long" })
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
          Thanks for supporting the work. Your subscription is managed in the store you subscribed
          in.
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

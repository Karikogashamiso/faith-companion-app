import { Fragment, type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { waitForCompanion } from "@/hooks/use-entitlement";
import { APP_STORE_PAGES } from "@/lib/app-store-pages";
import { companionBenefits, purchaseLabel, renewalTerms } from "@/lib/companion-offer";
import { isNativePlatform, nativePlatform } from "@/lib/native";
import { purchasePlan, restoreNative } from "@/lib/native-iap";
import { getLocalizedPricing, PLAN_IDS, type PlanId } from "@/lib/pricing";
import { purchaseErrorCode, purchaseProblem } from "@/lib/purchase-errors";
import { SITE_PAGES } from "@/lib/site-pages";
import { priceParts, priceTextClass } from "@/lib/price-text";
import { type PaywallPrices, paywallPrices, type StorePlans, yearlyNote } from "@/lib/store-plans";
import { FeatureList } from "./feature-list";
import { Icon } from "./icon";
import { Button } from "./ui";

export type PurchaseStore = { plans: StorePlans; userId: string | null; retry: () => void };

type PlanView = {
  id: PlanId;
  label: string;
  price: string;
  period: "month" | "year";
  trialDays: number | null;
  note: string[];
};

function planViews(prices: PaywallPrices): PlanView[] {
  return [
    {
      id: PLAN_IDS.yearly,
      label: "Yearly",
      price: prices.yearly,
      period: "year",
      trialDays: prices.yearlyTrialDays,
      note: yearlyNote(prices),
    },
    {
      id: PLAN_IDS.monthly,
      label: "Monthly",
      price: prices.monthly,
      period: "month",
      trialDays: prices.monthlyTrialDays,
      note: [],
    },
  ];
}

/**
 * The one place Companion is bought: what it adds, the two plans, the button that buys
 * the chosen one, its terms and Restore. Where nothing can be bought it only shows prices.
 */
export function CompanionPurchase({
  store,
  onActive,
  onBusyChange,
  offAction,
}: {
  store: PurchaseStore;
  /** Runs once a purchase or restore went through and the wait for access is over. */
  onActive: (via: "purchase" | "restore", active: boolean) => Promise<void> | void;
  onBusyChange?: (busy: boolean) => void;
  /** Shown instead of the "get the app" or "coming soon" note where nothing can be bought. */
  offAction?: ReactNode;
}) {
  const { plans, userId, retry } = store;
  const prices = paywallPrices(plans, getLocalizedPricing());
  const views = prices ? planViews(prices) : [];
  const priceText = priceTextClass(views.map((v) => v.price));
  const [chosenId, setChosenId] = useState<PlanId>(PLAN_IDS.yearly);
  const chosen = views.find((v) => v.id === chosenId) ?? null;
  const [buying, setBuying] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [activating, setActivating] = useState(false);
  const busy = buying || restoring || activating;

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  async function activate(via: "purchase" | "restore") {
    setActivating(true);
    try {
      const active = await waitForCompanion();
      if (via === "restore") {
        toast.success("Purchases restored");
      } else {
        toast.success("Thank you for subscribing!", {
          description: active
            ? "Companion is active."
            : "Your access is still activating and will show shortly.",
        });
      }
      try {
        await onActive(via, active);
      } catch (e) {
        console.error("[purchase] after access failed", e);
      }
    } finally {
      setActivating(false);
    }
  }

  async function buy() {
    if (!userId || !chosen) return;
    setBuying(true);
    try {
      const res = await purchasePlan(chosen.id, userId);
      if (res.ok) {
        await activate("purchase");
      } else if (res.reason !== "cancelled") {
        const code = purchaseErrorCode(res.error);
        console.error("[purchase] purchase failed", res.reason, code, res.error);
        const { title, description, pending } = purchaseProblem(res.error);
        (pending ? toast : toast.error)(title, { description });
      }
    } catch (e) {
      console.error("[purchase] purchase failed", e);
      toast.error("Purchase didn't complete", { description: "Please try again." });
    } finally {
      setBuying(false);
    }
  }

  async function restore() {
    if (!userId) return;
    setRestoring(true);
    try {
      const res = await restoreNative(userId);
      if (!res.ok) {
        toast.error("Couldn't restore purchases", {
          description:
            "Check that you're signed in to the store you subscribed in, then try again.",
        });
      } else if (!res.active) {
        toast("Nothing to restore", {
          description: "This store account has no active Companion subscription.",
        });
      } else {
        await activate("restore");
      }
    } catch (e) {
      console.error("[purchase] restore failed", e);
      toast.error("Couldn't restore purchases", { description: "Please try again." });
    } finally {
      setRestoring(false);
    }
  }

  return (
    <section aria-labelledby="companion-offer" className="space-y-4">
      <div className="grid gap-3 rounded-xl border-2 border-primary bg-card p-5">
        <h2 id="companion-offer" className="font-serif text-xl text-primary">
          What Companion adds
        </h2>
        <FeatureList accent="primary" items={companionBenefits()} />
      </div>

      {plans.status === "loading" && (
        <p
          role="status"
          className="flex items-center justify-center gap-2 text-sm text-on-surface-variant"
        >
          <Icon name="progress_activity" className="animate-spin text-base" />
          Loading plans…
        </p>
      )}
      {plans.status === "failed" && <PlansFailed onRetry={retry} />}

      {plans.status === "off" && (
        <>
          <div className="grid gap-3">
            {views.map((v) => (
              <div
                key={v.id}
                className={`flex items-start justify-between gap-3 rounded-xl bg-card p-4 ${
                  v.id === PLAN_IDS.yearly
                    ? "border-2 border-primary"
                    : "border border-divider-soft"
                }`}
              >
                <PlanContent plan={v} priceText={priceText} />
              </div>
            ))}
          </div>
          <p className="text-center text-xs text-on-surface-variant">
            Shown in your local currency. The store shows the final price.
          </p>
          {offAction ?? (isNativePlatform() ? <ComingSoon /> : <GetTheApp />)}
        </>
      )}

      {plans.status === "ready" && chosen && (
        <>
          <fieldset disabled={busy} className="grid gap-3">
            <legend className="sr-only">Choose a plan</legend>
            {views.map((v) => {
              const checked = v.id === chosen.id;
              return (
                <label
                  key={v.id}
                  className={`relative flex cursor-pointer items-start justify-between gap-3 rounded-xl bg-card p-4 transition-all has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:disabled]:cursor-default has-[:disabled]:opacity-60 ${
                    checked
                      ? "border-2 border-primary"
                      : "border border-divider-soft hover:border-wood-warm"
                  }`}
                >
                  <input
                    type="radio"
                    name="companion-plan"
                    value={v.id}
                    checked={checked}
                    onChange={() => setChosenId(v.id)}
                    className="sr-only"
                  />
                  <PlanContent plan={v} priceText={priceText} checked={checked} />
                </label>
              );
            })}
          </fieldset>

          <Button
            block
            size="lg"
            onClick={() => void buy()}
            loading={buying}
            disabled={busy || !userId}
            aria-busy={buying}
          >
            {buying ? "Starting…" : purchaseLabel(chosen.trialDays)}
          </Button>

          {activating && (
            <p
              role="status"
              className="flex items-center justify-center gap-2 text-sm text-on-surface-variant"
            >
              <Icon name="progress_activity" className="animate-spin text-base" />
              Activating your access…
            </p>
          )}

          <p className="text-xs text-on-surface-variant">
            <KeepWhole
              text={renewalTerms({
                price: chosen.price,
                period: chosen.period,
                trialDays: chosen.trialDays,
                platform: nativePlatform(),
              })}
              part={chosen.price}
            />
          </p>
        </>
      )}

      <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <LegalLink page={SITE_PAGES.terms} />
        <LegalLink page={SITE_PAGES.privacy} />
        {plans.status === "ready" && userId && (
          <button
            onClick={() => void restore()}
            disabled={busy}
            className="ml-auto font-semibold text-primary hover:underline disabled:opacity-50"
          >
            {restoring ? "Restoring…" : "Restore purchases"}
          </button>
        )}
      </p>
    </section>
  );
}

function PlanContent({
  plan,
  priceText,
  checked,
}: {
  plan: PlanView;
  priceText: string;
  /** Whether this selectable plan is chosen; left out for a read-only price. */
  checked?: boolean;
}) {
  return (
    <>
      <span className="flex shrink-0 flex-col items-start gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-on-surface-variant">
          {checked !== undefined && (
            <Icon
              name={checked ? "check_circle" : "radio_button_unchecked"}
              filled={checked}
              className={`text-base ${checked ? "text-primary" : "text-on-surface-variant/60"}`}
            />
          )}
          {plan.label}
        </span>
        {plan.trialDays && (
          <span className="rounded-lg bg-crisis-blue px-2 py-0.5 text-xs font-bold text-primary">
            {plan.trialDays}-day free trial
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col items-end gap-0.5 text-right">
        <span className={`font-serif leading-tight text-primary ${priceText}`}>
          <PriceText price={plan.price} />
        </span>
        <span className="text-xs text-on-surface-variant">per {plan.period}</span>
        {plan.note.length > 0 && (
          <span className="text-xs font-semibold text-wood-warm">
            {plan.note.map((part, i) => (
              <Fragment key={part}>
                {i > 0 && " "}
                <span className="whitespace-nowrap">
                  {part}
                  {i < plan.note.length - 1 && " ·"}
                </span>
              </Fragment>
            ))}
          </span>
        )}
      </span>
    </>
  );
}

/** The store's price as written; it may wrap only where a space stands between number and currency. */
function PriceText({ price }: { price: string }) {
  const parts = priceParts(price);
  if (!parts) return <span className="whitespace-nowrap">{price}</span>;
  return (
    <>
      {parts.before && <span className="whitespace-nowrap">{parts.before}</span>}
      {/\s$/.test(parts.before) && <wbr />}
      <span className="whitespace-nowrap">{parts.number}</span>
      {/^\s/.test(parts.after) && <wbr />}
      {parts.after && <span className="whitespace-nowrap">{parts.after}</span>}
    </>
  );
}

/** `text` with `part` kept on one line. */
function KeepWhole({ text, part }: { text: string; part: string }) {
  const at = text.indexOf(part);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <span className="whitespace-nowrap">{part}</span>
      {text.slice(at + part.length)}
    </>
  );
}

function LegalLink({ page }: { page: { label: string; url: string } }) {
  return (
    <a
      href={page.url}
      target="_blank"
      rel="noopener noreferrer"
      className="text-on-surface-variant underline underline-offset-2 hover:text-primary"
    >
      {page.label}
    </a>
  );
}

/** Shown when the store's plans could not be read. */
function PlansFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <section
      role="alert"
      className="space-y-3 rounded-xl border border-wood-warm/40 bg-card p-5 text-sm"
    >
      <p className="font-semibold text-primary">The plans couldn't be loaded</p>
      <p className="text-on-surface-variant">Check your connection and try again.</p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </section>
  );
}

/** Shown in an app build that has no store key yet. */
function ComingSoon() {
  return (
    <section
      role="note"
      className="space-y-2 rounded-xl border border-wood-warm/40 bg-card p-5 text-sm"
    >
      <p className="flex items-center gap-2 font-semibold text-primary">
        <Icon name="schedule" className="text-base" />
        Subscriptions are coming soon
      </p>
      <p className="text-on-surface-variant">
        Companion can't be bought in the app yet. Everything that's free stays free.
      </p>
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
        Subscribe in the Candlelit Word app for iPhone or Android, signed in with this account.
        Companion then unlocks here too.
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

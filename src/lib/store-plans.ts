import type { PurchasesPackage, PurchasesStoreProduct } from "@revenuecat/purchases-capacitor";
import { priceInTemplate } from "./price-text";
import { type LocalPricing, PLAN_IDS, type PlanId, TRIAL_DAYS } from "./pricing";

/** One plan as the store sells it to this person: the paywall shows these, not its own table. */
export type StorePlan = {
  id: PlanId;
  price: string;
  amount: number;
  /** The same price per month, as a number. */
  perMonthAmount: number | null;
  /** Days of the free trial this person would get, or null without one. */
  trialDays: number | null;
};

const UNIT_DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };

/** The plan a package of the current offering sells, or null for any other package. */
export function planOfPackage(pkg: PurchasesPackage): PlanId | null {
  if (pkg.packageType === "MONTHLY") return PLAN_IDS.monthly;
  if (pkg.packageType === "ANNUAL") return PLAN_IDS.yearly;
  // Google Play names a subscription "product:base-plan".
  const productId = pkg.product.identifier.split(":")[0];
  return Object.values(PLAN_IDS).find((id) => id === productId) ?? null;
}

/** Length of the product's free trial in days, or null when it has none. */
export function trialDaysOf(product: PurchasesStoreProduct): number | null {
  const intro = product.introPrice;
  if (intro && intro.price === 0) {
    const days = (UNIT_DAYS[intro.periodUnit] ?? 0) * intro.periodNumberOfUnits * intro.cycles;
    return days > 0 ? days : null;
  }
  const free = product.defaultOption?.freePhase;
  if (free) {
    const days =
      (UNIT_DAYS[free.billingPeriod.unit] ?? 0) *
      free.billingPeriod.value *
      (free.billingCycleCount ?? 1);
    return days > 0 ? days : null;
  }
  return null;
}

/**
 * The monthly and yearly plans of an offering. `noTrial` holds the products whose trial
 * the store will not give this person again.
 */
export function storePlans(
  packages: PurchasesPackage[],
  noTrial: ReadonlySet<string> = new Set(),
): StorePlan[] {
  const plans: StorePlan[] = [];
  for (const pkg of packages) {
    const id = planOfPackage(pkg);
    if (!id || plans.some((p) => p.id === id)) continue;
    const product = pkg.product;
    plans.push({
      id,
      price: product.priceString,
      amount: product.price,
      perMonthAmount: product.pricePerMonth,
      trialDays: noTrial.has(product.identifier) ? null : trialDaysOf(product),
    });
  }
  return plans;
}

/** Percent saved by paying yearly instead of twelve monthly payments, or null if nothing is saved. */
export function yearlySavingsPct(monthly: StorePlan, yearly: StorePlan): number | null {
  if (monthly.amount <= 0) return null;
  const pct = Math.round((1 - yearly.amount / (monthly.amount * 12)) * 100);
  return pct > 0 ? pct : null;
}

export type StorePlans =
  /** Nothing can be bought here (a browser, or an app build without its store key). */
  | { status: "off" }
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; monthly: StorePlan; yearly: StorePlan };

export type PaywallPrices = {
  monthly: string;
  yearly: string;
  yearlyPerMonth: string | null;
  yearlySavingsPct: number | null;
  monthlyTrialDays: number | null;
  yearlyTrialDays: number | null;
};

/**
 * What a paywall shows: the store's own prices where the app sells, the display table
 * where nothing can be bought, and null while the store's prices are not known.
 */
export function paywallPrices(plans: StorePlans, table: LocalPricing): PaywallPrices | null {
  if (plans.status === "off") {
    return {
      monthly: table.monthly,
      yearly: table.yearly,
      yearlyPerMonth: table.yearlyPerMonth,
      yearlySavingsPct: table.yearlySavingsPct,
      monthlyTrialDays: TRIAL_DAYS,
      yearlyTrialDays: TRIAL_DAYS,
    };
  }
  if (plans.status !== "ready") return null;
  return {
    monthly: plans.monthly.price,
    yearly: plans.yearly.price,
    yearlyPerMonth: priceInTemplate(
      plans.yearly.price,
      plans.yearly.amount,
      plans.yearly.perMonthAmount,
    ),
    yearlySavingsPct: yearlySavingsPct(plans.monthly, plans.yearly),
    monthlyTrialDays: plans.monthly.trialDays,
    yearlyTrialDays: plans.yearly.trialDays,
  };
}

/** The note under the yearly price: its cost per month and the saving, each kept whole. */
export function yearlyNote(prices: PaywallPrices): string[] {
  return [
    prices.yearlyPerMonth && `${prices.yearlyPerMonth}/mo`,
    prices.yearlySavingsPct && `save ${prices.yearlySavingsPct}%`,
  ].filter((part): part is string => Boolean(part));
}

/**
 * Companion plans and region-aware price *display*. The actual charge is set
 * per store in App Store Connect / Google Play; this localizes what we show so
 * prices feel fair in each market (Hallow adjusts Poland/Philippines rather than
 * charging US prices globally, and growth is highest in LatAm/PH). Pure +
 * locale-injectable for testing.
 *
 * Amounts are PPP-adjusted price points in each market's local currency.
 */

/** Store product identifiers of the two plans (App Store, Google Play, RevenueCat). */
export const PLAN_IDS = {
  monthly: "companion_monthly",
  yearly: "companion_yearly",
} as const;

export type PlanId = (typeof PLAN_IDS)[keyof typeof PLAN_IDS];

/** Free trial before the first charge, set up as the introductory offer of both plans. */
export const TRIAL_DAYS = 7;

export type LocalPricing = {
  region: string;
  currency: string;
  monthly: string;
  yearly: string;
  yearlyPerMonth: string;
  /** % saved by paying yearly instead of 12× monthly (rounded). */
  yearlySavingsPct: number;
};

const MARKETS: Record<
  string,
  {
    currency: string;
    monthly: number;
    yearly: number;
    locale: string;
  }
> = {
  US: { currency: "USD", monthly: 4.99, yearly: 39.99, locale: "en-US" },
  GB: { currency: "GBP", monthly: 3.99, yearly: 32.99, locale: "en-GB" },
  PH: { currency: "PHP", monthly: 149, yearly: 999, locale: "en-PH" },
  IN: { currency: "INR", monthly: 299, yearly: 1999, locale: "en-IN" },
  BR: { currency: "BRL", monthly: 19.9, yearly: 119, locale: "pt-BR" },
  MX: { currency: "MXN", monthly: 99, yearly: 699, locale: "es-MX" },
  NG: { currency: "NGN", monthly: 2500, yearly: 17000, locale: "en-NG" },
  PL: { currency: "PLN", monthly: 24.99, yearly: 159, locale: "pl-PL" },
};

/** Pull the region subtag from a BCP-47 locale ("en-PH" → "PH"); US fallback. */
export function regionFromLocale(locale: string | undefined): string {
  const region = locale?.split("-")[1]?.toUpperCase();
  return region && MARKETS[region] ? region : "US";
}

export function getLocalizedPricing(locale?: string): LocalPricing {
  const resolved =
    locale ??
    (typeof navigator !== "undefined" ? navigator.language : "en-US");
  const region = regionFromLocale(resolved);
  const m = MARKETS[region];
  const fmt = (n: number) =>
    new Intl.NumberFormat(m.locale, {
      style: "currency",
      currency: m.currency,
      maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
    }).format(n);
  return {
    region,
    currency: m.currency,
    monthly: fmt(m.monthly),
    yearly: fmt(m.yearly),
    yearlyPerMonth: fmt(Math.round((m.yearly / 12) * 100) / 100),
    yearlySavingsPct: Math.round((1 - m.yearly / (m.monthly * 12)) * 100),
  };
}

import { AI_DAILY_LIMITS } from "../../supabase/functions/_shared/ai-limits.ts";
import { FEATURES } from "./features";
import type { nativePlatform } from "./native";
import { ACTIVE_PLAN_LIMIT } from "./reading-plans";

type Features = { readonly listen: boolean };
type Platform = ReturnType<typeof nativePlatform>;

/** What Companion adds, as the server enforces it. The only list of it in the app. */
export function companionBenefits(features: Features = FEATURES): string[] {
  return [
    `${AI_DAILY_LIMITS.ask.companion} AI study questions a day instead of ${AI_DAILY_LIMITS.ask.free}`,
    "The Companion reading plans",
    `Follow up to ${ACTIVE_PLAN_LIMIT.companion} reading plans at once, each with its own day`,
    ...(features.listen
      ? ["The full audio library: guided prayer, Scripture and hymns, with offline downloads"]
      : []),
  ];
}

/** What everyone has without a subscription. */
export function alwaysFree(): string[] {
  return [
    "Full Bible reading & translation switching",
    "Keyword search across Scripture",
    "The daily verse",
    "The free reading plans",
    "Saving verses to your Journal",
    "Joining groups, posting prayer requests, praying for others",
    `${AI_DAILY_LIMITS.ask.free} AI study questions a day`,
  ];
}

/** The label of the button that buys a plan. */
export function purchaseLabel(trialDays: number | null): string {
  return trialDays ? `Start ${trialDays}-day free trial` : "Subscribe";
}

function storeName(platform: Platform): string {
  if (platform === "ios") return "App Store";
  if (platform === "android") return "Google Play";
  return "store";
}

/** How the chosen plan renews and how to cancel it, in plain words. */
export function renewalTerms({
  price,
  period,
  trialDays,
  platform,
}: {
  price: string;
  period: "month" | "year";
  trialDays: number | null;
  platform: Platform;
}): string {
  const cancel = `Cancel anytime in your ${storeName(platform)} account settings.`;
  if (trialDays) {
    return `Free for ${trialDays} days, then ${price} a ${period}, renewing automatically until you cancel. Cancel at least a day before the trial ends and you won't be charged. ${cancel}`;
  }
  return `Renews automatically at ${price} a ${period} until you cancel. ${cancel}`;
}

type CompanionState = {
  isCompanion: boolean;
  tier: string;
  trial_ends_at: string | null;
  expires_at: string | null;
  willRenew: boolean | null;
};

/** `iso` formatted with `options` while it is still ahead of `now`, otherwise null. */
function upcomingDate(
  iso: string | null,
  now: number,
  options: Intl.DateTimeFormatOptions,
): string | null {
  if (!iso || !(Date.parse(iso) > now)) return null;
  return new Date(iso).toLocaleDateString("en-US", options);
}

/** The line under "You're on Companion.": how the access was given, or when it renews or ends. */
export function subscriptionLine(entitlement: CompanionState, now = Date.now()): string | null {
  if (entitlement.tier === "companion_gift") return "Companion was given to you as a gift.";
  const long = { dateStyle: "long" } as const;
  const trialEnds = upcomingDate(entitlement.trial_ends_at, now, long);
  if (trialEnds) {
    return entitlement.willRenew === false
      ? `Your free trial ends ${trialEnds}. It won't renew.`
      : `Your free trial runs until ${trialEnds}.`;
  }
  const periodEnds = upcomingDate(entitlement.expires_at, now, long);
  if (!periodEnds) return null;
  if (entitlement.willRenew === true) return `Renews on ${periodEnds}.`;
  if (entitlement.willRenew === false) return `Ends on ${periodEnds}. It won't renew.`;
  return `Current period ends ${periodEnds}.`;
}

/** A short status for the Settings row: how this person has Companion, or null without it. */
export function companionStatus(
  entitlement: CompanionState | null,
  now = Date.now(),
): string | null {
  if (!entitlement?.isCompanion) return null;
  if (entitlement.tier === "companion_gift") return "Gift";
  if (entitlement.willRenew === false) {
    const ends = upcomingDate(entitlement.expires_at, now, { month: "short", day: "numeric" });
    if (ends) return `Ends ${ends}`;
  }
  if (upcomingDate(entitlement.trial_ends_at, now, {})) return "Free trial";
  return "Active";
}

import { AI_DAILY_LIMITS } from "../../supabase/functions/_shared/ai-limits.ts";
import { FEATURES } from "./features";
import type { nativePlatform } from "./native";

type Features = { readonly listen: boolean };
type Platform = ReturnType<typeof nativePlatform>;

/** What Companion adds, as the server enforces it. The only list of it in the app. */
export function companionBenefits(features: Features = FEATURES): string[] {
  return [
    `${AI_DAILY_LIMITS.ask.companion} AI study questions a day instead of ${AI_DAILY_LIMITS.ask.free}`,
    "The Companion reading plans",
    ...(features.listen ? ["The full audio library: guided prayer, Scripture and sleep"] : []),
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

/** One word for the Settings row: how this person has Companion, or null without it. */
export function companionStatus(
  entitlement: { isCompanion: boolean; tier: string; trial_ends_at: string | null } | null,
  now = Date.now(),
): "Gift" | "Free trial" | "Active" | null {
  if (!entitlement?.isCompanion) return null;
  if (entitlement.tier === "companion_gift") return "Gift";
  if (entitlement.trial_ends_at && Date.parse(entitlement.trial_ends_at) > now) {
    return "Free trial";
  }
  return "Active";
}

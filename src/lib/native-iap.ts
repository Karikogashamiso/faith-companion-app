/**
 * In-app purchases through RevenueCat, only inside the iOS and Android apps.
 *
 * Flow: purchase here → RevenueCat → the `revenuecat-webhook` Edge Function records the
 * store's grant → the app reflects Companion. RevenueCat's app user id is the Supabase
 * user id, so the webhook knows whose purchase it is.
 */
import { isNativePlatform, nativePlatform } from "./native";
import type { PlanId } from "./pricing";
import { planOfPackage, storePlans, type StorePlan } from "./store-plans";

type PurchasesModule = typeof import("@revenuecat/purchases-capacitor");

/** The public RevenueCat SDK key of this platform's app, or "" when the build has none. */
function storeKey(): string {
  const platform = nativePlatform();
  const key =
    platform === "ios"
      ? import.meta.env.VITE_RC_IOS_KEY
      : platform === "android"
        ? import.meta.env.VITE_RC_ANDROID_KEY
        : "";
  return typeof key === "string" ? key.trim() : "";
}

/** Whether this app can sell: a build without its platform's key says subscriptions are coming. */
export function canBuyInApp(): boolean {
  return isNativePlatform() && storeKey() !== "";
}

let configured = false;
let current: { userId: string; ready: Promise<PurchasesModule | null> } | null = null;

/** The plugin bound to this user, or null when purchases are unavailable. */
function purchasesFor(userId: string): Promise<PurchasesModule | null> {
  if (current?.userId === userId) return current.ready;
  const ready = (async () => {
    if (!canBuyInApp()) return null;
    try {
      const mod = await import("@revenuecat/purchases-capacitor");
      if (configured) {
        await mod.Purchases.logIn({ appUserID: userId });
      } else {
        await mod.Purchases.configure({ apiKey: storeKey(), appUserID: userId });
        configured = true;
      }
      return mod;
    } catch (err) {
      console.error("[iap] could not start purchases", err);
      if (current?.userId === userId) current = null;
      return null;
    }
  })();
  current = { userId, ready };
  return ready;
}

/** What the store sells to this user now. Throws when the plans cannot be read. */
export async function loadStorePlans(userId: string): Promise<StorePlan[]> {
  const mod = await purchasesFor(userId);
  if (!mod) throw new Error("purchases unavailable");
  const offerings = await mod.Purchases.getOfferings();
  const packages = (offerings.current?.availablePackages ?? []).filter(planOfPackage);

  // Google Play does not say whether a trial was already used; its purchase sheet shows the real terms.
  const noTrial = new Set<string>();
  if (nativePlatform() === "ios" && packages.length > 0) {
    try {
      const eligibility = await mod.Purchases.checkTrialOrIntroductoryPriceEligibility({
        productIdentifiers: packages.map((p) => p.product.identifier),
      });
      for (const [productId, { status }] of Object.entries(eligibility)) {
        if (status === mod.INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE) {
          noTrial.add(productId);
        }
      }
    } catch (err) {
      console.error("[iap] trial eligibility check failed", err);
    }
  }
  return storePlans(packages, noTrial);
}

export type PurchaseResult = {
  ok: boolean;
  reason?: "unavailable" | "no_offering" | "cancelled" | "error";
  message?: string;
};

/** Buy a plan for this user. */
export async function purchasePlan(planId: PlanId, userId: string): Promise<PurchaseResult> {
  const mod = await purchasesFor(userId);
  if (!mod) return { ok: false, reason: "unavailable" };
  try {
    const offerings = await mod.Purchases.getOfferings();
    const pkg = offerings.current?.availablePackages.find((p) => planOfPackage(p) === planId);
    if (!pkg) return { ok: false, reason: "no_offering" };
    await mod.Purchases.purchasePackage({ aPackage: pkg });
    return { ok: true };
  } catch (err) {
    const e = err as { code?: unknown; message?: string };
    if (String(e?.code) === mod.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) {
      return { ok: false, reason: "cancelled" };
    }
    return { ok: false, reason: "error", message: e?.message };
  }
}

/** Restore this store account's purchases to this user; `active` says whether any gives access. */
export async function restoreNative(userId: string): Promise<{ ok: boolean; active: boolean }> {
  const mod = await purchasesFor(userId);
  if (!mod) return { ok: false, active: false };
  try {
    const { customerInfo } = await mod.Purchases.restorePurchases();
    return { ok: true, active: Object.keys(customerInfo.entitlements.active).length > 0 };
  } catch (err) {
    console.error("[iap] restore failed", err);
    return { ok: false, active: false };
  }
}

/** Unbind the store SDK from the user who is signing out. */
export async function signOutOfStore(): Promise<void> {
  const bound = current;
  current = null;
  if (!bound) return;
  try {
    const mod = await bound.ready;
    await mod?.Purchases.logOut();
  } catch (err) {
    console.error("[iap] store sign-out failed", err);
  }
}

import { APP_ID } from "./app-scheme";

// Where a store subscription is cancelled. Only the subscriber can cancel it, in the
// store it was bought in; deleting the account does not.
export type StoreLink = { label: string; url: string };

export const APP_STORE_SUBSCRIPTIONS_URL = "https://apps.apple.com/account/subscriptions";
export const PLAY_SUBSCRIPTIONS_URL = "https://play.google.com/store/account/subscriptions";

/** The one subscription the app sells on Google Play; monthly and yearly are its base plans. */
export const PLAY_SUBSCRIPTION_ID = "companion";

/**
 * Google Play's page for one subscription of this app, or the page with all of the
 * person's subscriptions without an id. Takes the Play id (`companion`) or the form
 * RevenueCat and the grants use (`companion:monthly`).
 */
export function playSubscriptionUrl(productId: string | null | undefined): string {
  const sku = productId?.split(":")[0].trim();
  if (!sku) return PLAY_SUBSCRIPTIONS_URL;
  return `${PLAY_SUBSCRIPTIONS_URL}?${new URLSearchParams({ sku, package: APP_ID })}`;
}

const STORE_LINKS: Record<string, StoreLink> = {
  APP_STORE: { label: "App Store", url: APP_STORE_SUBSCRIPTIONS_URL },
  MAC_APP_STORE: { label: "App Store", url: APP_STORE_SUBSCRIPTIONS_URL },
  PLAY_STORE: { label: "Google Play", url: playSubscriptionUrl(PLAY_SUBSCRIPTION_ID) },
};

/** One link per store, in a stable order; stores without a known page get none. */
export function storeLinks(stores: string[]): StoreLink[] {
  const seen = new Set<string>();
  return stores
    .map((s) => STORE_LINKS[s])
    .filter((l): l is StoreLink => !!l && !seen.has(l.url) && !!seen.add(l.url));
}

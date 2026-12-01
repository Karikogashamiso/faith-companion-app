// Where a store subscription is cancelled. Only the subscriber can cancel it, in the
// store it was bought in; deleting the account does not.
export type StoreLink = { label: string; url: string };

const STORE_LINKS: Record<string, StoreLink> = {
  APP_STORE: { label: "App Store", url: "https://apps.apple.com/account/subscriptions" },
  MAC_APP_STORE: { label: "App Store", url: "https://apps.apple.com/account/subscriptions" },
  PLAY_STORE: {
    label: "Google Play",
    url: "https://play.google.com/store/account/subscriptions",
  },
};

/** One link per store, in a stable order; stores without a known page get none. */
export function storeLinks(stores: string[]): StoreLink[] {
  const seen = new Set<string>();
  return stores
    .map((s) => STORE_LINKS[s])
    .filter((l): l is StoreLink => !!l && !seen.has(l.url) && !!seen.add(l.url));
}

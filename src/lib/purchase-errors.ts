import type { PURCHASES_ERROR_CODE } from "@revenuecat/purchases-capacitor";

export type PurchaseProblem = { title: string; description: string; pending?: boolean };

const FAILED = "Purchase didn't complete";

// The store SDK starts on the Companion screen, so only Restore there is sure to bring the access.
const PENDING: PurchaseProblem = {
  title: "Your payment is pending",
  description:
    "You don't need to pay again. Once it goes through, tap Restore purchases on the Companion screen.",
  pending: true,
};
const NOT_ALLOWED: PurchaseProblem = {
  title: FAILED,
  description: "Purchases aren't allowed on this device or for this store account.",
};
const NO_CONNECTION: PurchaseProblem = {
  title: FAILED,
  description: "Couldn't reach the store. Check your connection and try again.",
};
const STORE_PROBLEM: PurchaseProblem = {
  title: FAILED,
  description: "The store had a problem. Please try again in a few minutes.",
};
const ALREADY_SUBSCRIBED: PurchaseProblem = {
  title: "You're already subscribed",
  description: "Tap Restore purchases to use your subscription here.",
};
const OTHER_ACCOUNT: PurchaseProblem = {
  title: FAILED,
  description:
    "This store account's subscription is used by another Candlelit Word account. Sign in with that account.",
};
const OTHER: PurchaseProblem = { title: FAILED, description: "Please try again." };

const BY_CODE = new Map<string, PurchaseProblem>([
  ["2", STORE_PROBLEM], // STORE_PROBLEM_ERROR
  ["3", NOT_ALLOWED], // PURCHASE_NOT_ALLOWED_ERROR
  ["6", ALREADY_SUBSCRIBED], // PRODUCT_ALREADY_PURCHASED_ERROR
  ["7", OTHER_ACCOUNT], // RECEIPT_ALREADY_IN_USE_ERROR
  ["10", NO_CONNECTION], // NETWORK_ERROR
  ["13", OTHER_ACCOUNT], // RECEIPT_IN_USE_BY_OTHER_SUBSCRIBER_ERROR
  ["20", PENDING], // PAYMENT_PENDING_ERROR
  ["32", NO_CONNECTION], // PRODUCT_REQUEST_TIMED_OUT_ERROR
  ["33", NO_CONNECTION], // API_ENDPOINT_BLOCKED
  ["35", NO_CONNECTION], // OFFLINE_CONNECTION_ERROR
] satisfies [`${PURCHASES_ERROR_CODE}`, PurchaseProblem][]);

/** The store SDK's code of an error, as text; undefined for any other error. */
export function purchaseErrorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return code === undefined || code === null ? undefined : String(code);
}

/** What to tell the person about a purchase that did not go through. */
export function purchaseProblem(error: unknown): PurchaseProblem {
  return BY_CODE.get(purchaseErrorCode(error) ?? "") ?? OTHER;
}

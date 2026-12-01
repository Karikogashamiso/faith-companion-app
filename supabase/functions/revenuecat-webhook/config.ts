import { DEFAULT_ENTITLEMENT_ID } from "../_shared/revenuecat.ts";

export type WebhookConfig = {
  /** Exact Authorization header value configured in the RevenueCat dashboard. */
  authorization: string;
  /** HMAC signing secret; when set, every delivery must carry a valid signature. */
  signingSecret: string | null;
  /** Sandbox purchases grant access only when REVENUECAT_ALLOW_SANDBOX is exactly "true". */
  allowSandbox: boolean;
  entitlementId: string;
};

/** Read from function secrets only; nothing in a request can change these. */
export function webhookConfig(): WebhookConfig {
  return {
    authorization: Deno.env.get("REVENUECAT_WEBHOOK_AUTH") ?? "",
    signingSecret: Deno.env.get("REVENUECAT_WEBHOOK_SIGNING_SECRET") || null,
    allowSandbox: Deno.env.get("REVENUECAT_ALLOW_SANDBOX") === "true",
    entitlementId: Deno.env.get("REVENUECAT_ENTITLEMENT_ID") || DEFAULT_ENTITLEMENT_ID,
  };
}

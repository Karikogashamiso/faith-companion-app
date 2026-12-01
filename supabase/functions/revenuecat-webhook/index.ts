import { ApiError } from "../_shared/errors.ts";
import { errorResponse, json } from "../_shared/http.ts";
import { decideEvent, MAX_WEBHOOK_BODY_BYTES, parseWebhookBody } from "../_shared/revenuecat.ts";
import { readBodyText } from "../_shared/validate.ts";
import { safeEqual, verifySignature } from "../_shared/webhook-auth.ts";
import { applyDecision } from "./apply.ts";
import { webhookConfig } from "./config.ts";

const FN = "revenuecat-webhook";

// Called by RevenueCat's servers, not by the app. RevenueCat treats any status but 200
// as a failure and retries, so events that are understood but change nothing get 200,
// and only a failure that a retry can fix (the database) gets a 5xx.
Deno.serve(async (req) => {
  const requestId = crypto.randomUUID();
  try {
    if (req.headers.get("origin") !== null) {
      throw new ApiError("origin_not_allowed", { cause: new Error("Browser request") });
    }
    if (req.method !== "POST") {
      throw new ApiError("method_not_allowed", { cause: new Error(`Method ${req.method}`) });
    }

    const config = webhookConfig();
    if (!config.authorization) {
      throw new ApiError("internal", { cause: new Error("REVENUECAT_WEBHOOK_AUTH is not set") });
    }
    if (!(await safeEqual(req.headers.get("authorization") ?? "", config.authorization))) {
      throw new ApiError("unauthorized", { cause: new Error("Authorization header mismatch") });
    }

    const raw = await readBodyText(req, MAX_WEBHOOK_BODY_BYTES);
    if (config.signingSecret) {
      const header = req.headers.get("x-revenuecat-webhook-signature");
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (!(await verifySignature(header, raw, config.signingSecret, nowSeconds))) {
        throw new ApiError("unauthorized", { cause: new Error("Bad webhook signature") });
      }
    }

    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch (err) {
      throw new ApiError("invalid_input", { cause: err });
    }
    const event = parseWebhookBody(body);
    const decision = decideEvent(event, {
      entitlementId: config.entitlementId,
      allowSandbox: config.allowSandbox,
      nowMs: Date.now(),
    });
    const applied = await applyDecision(decision, config.allowSandbox);

    console.log(
      JSON.stringify({
        fn: FN,
        requestId,
        eventId: decision.eventId,
        type: decision.type,
        environment: decision.environment,
        store: decision.store,
        appUserId: decision.appUserId,
        userId: applied.userId,
        action: decision.action,
        decision: applied.decision,
      }),
    );
    return json({ ok: true, decision: applied.decision });
  } catch (err) {
    return errorResponse(FN, err, requestId);
  }
});

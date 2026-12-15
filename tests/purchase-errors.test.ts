import { describe, expect, it } from "bun:test";
import { PURCHASES_ERROR_CODE as CODE } from "@revenuecat/purchases-capacitor";
import { purchaseErrorCode, purchaseProblem } from "../src/lib/purchase-errors";

const of = (code: unknown) => purchaseProblem({ code, message: "SDK text" });

describe("purchaseProblem", () => {
  it("does not call a pending payment a failure or invite to pay again", () => {
    const { title, description, pending } = of(CODE.PAYMENT_PENDING_ERROR);
    expect(pending).toBe(true);
    expect(title).toBe("Your payment is pending");
    expect(description).toContain("don't need to pay again");
    expect(description).not.toContain("try again");
  });

  it("says when purchases are not allowed", () => {
    expect(of(CODE.PURCHASE_NOT_ALLOWED_ERROR).description).toContain("aren't allowed");
  });

  it("points to the connection when the store or its service cannot be reached", () => {
    for (const code of [
      CODE.NETWORK_ERROR,
      CODE.OFFLINE_CONNECTION_ERROR,
      CODE.PRODUCT_REQUEST_TIMED_OUT_ERROR,
      CODE.API_ENDPOINT_BLOCKED,
    ])
      expect(of(code).description).toContain("Check your connection");
  });

  it("says when the store itself had a problem", () => {
    expect(of(CODE.STORE_PROBLEM_ERROR).description).toContain("The store had a problem");
  });

  it("points a subscriber to Restore, and to the other account when it is used there", () => {
    expect(of(CODE.PRODUCT_ALREADY_PURCHASED_ERROR).description).toContain("Restore purchases");
    for (const code of [
      CODE.RECEIPT_ALREADY_IN_USE_ERROR,
      CODE.RECEIPT_IN_USE_BY_OTHER_SUBSCRIBER_ERROR,
    ])
      expect(of(code).description).toContain("another Candlelit Word account");
  });

  it("reads the code as a number too", () => {
    expect(of(20)).toEqual(of("20"));
  });

  it("asks to try again for every other error", () => {
    const own = new Set(["2", "3", "6", "7", "10", "13", "20", "32", "33", "35"]);
    for (const code of Object.values(CODE).filter((c) => !own.has(c)))
      expect(of(code)).toEqual({
        title: "Purchase didn't complete",
        description: "Please try again.",
      });
    for (const error of [undefined, null, new Error("boom"), {}, { code: "toString" }])
      expect(purchaseProblem(error).description).toBe("Please try again.");
  });

  it("never shows the store's own text", () => {
    for (const code of Object.values(CODE))
      expect(JSON.stringify(of(code))).not.toContain("SDK text");
  });
});

describe("purchaseErrorCode", () => {
  it("is the SDK's code, or nothing", () => {
    expect(purchaseErrorCode({ code: 6 })).toBe("6");
    expect(purchaseErrorCode(new Error("boom"))).toBeUndefined();
    expect(purchaseErrorCode(undefined)).toBeUndefined();
  });
});

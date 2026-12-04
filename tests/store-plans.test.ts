import { describe, expect, it } from "bun:test";
import type { PurchasesPackage } from "@revenuecat/purchases-capacitor";
import { getLocalizedPricing, PLAN_IDS, TRIAL_DAYS } from "../src/lib/pricing";
import {
  paywallPrices,
  planOfPackage,
  storePlans,
  trialDaysOf,
  yearlySavingsPct,
} from "../src/lib/store-plans";

type Product = PurchasesPackage["product"];

function pkg(packageType: string, product: Partial<Product>): PurchasesPackage {
  return {
    packageType,
    product: {
      identifier: "x",
      price: 0,
      priceString: "",
      pricePerMonthString: null,
      introPrice: null,
      defaultOption: null,
      ...product,
    },
  } as unknown as PurchasesPackage;
}

const weekFree = {
  price: 0,
  priceString: "$0.00",
  cycles: 1,
  period: "P1W",
  periodUnit: "WEEK",
  periodNumberOfUnits: 1,
};

const monthly = pkg("MONTHLY", {
  identifier: "companion_monthly",
  price: 4.99,
  priceString: "$4.99",
  pricePerMonthString: "$4.99",
  introPrice: weekFree,
});
const yearly = pkg("ANNUAL", {
  identifier: "companion_yearly",
  price: 39.99,
  priceString: "$39.99",
  pricePerMonthString: "$3.33",
  introPrice: weekFree,
});

describe("planOfPackage", () => {
  it("reads the plan from the package type", () => {
    expect(planOfPackage(monthly)).toBe(PLAN_IDS.monthly);
    expect(planOfPackage(yearly)).toBe(PLAN_IDS.yearly);
  });
  it("reads the plan of a custom package from the product, with or without a base plan", () => {
    expect(planOfPackage(pkg("CUSTOM", { identifier: "companion_yearly" }))).toBe(PLAN_IDS.yearly);
    expect(planOfPackage(pkg("CUSTOM", { identifier: "companion_monthly:monthly" }))).toBe(
      PLAN_IDS.monthly,
    );
  });
  it("ignores other packages", () => {
    expect(planOfPackage(pkg("LIFETIME", { identifier: "companion_lifetime" }))).toBeNull();
  });
});

describe("trialDaysOf", () => {
  it("counts an App Store free trial in days", () => {
    expect(trialDaysOf(monthly.product)).toBe(7);
    expect(
      trialDaysOf(
        pkg("MONTHLY", { introPrice: { ...weekFree, periodUnit: "DAY", periodNumberOfUnits: 3 } })
          .product,
      ),
    ).toBe(3);
  });
  it("does not count a paid introductory price as a trial", () => {
    expect(trialDaysOf(pkg("MONTHLY", { introPrice: { ...weekFree, price: 0.99 } }).product)).toBe(
      null,
    );
  });
  it("counts a Google Play free phase in days", () => {
    const product = pkg("MONTHLY", {
      defaultOption: {
        freePhase: { billingPeriod: { unit: "DAY", value: 7 }, billingCycleCount: 1 },
      } as unknown as Product["defaultOption"],
    }).product;
    expect(trialDaysOf(product)).toBe(7);
  });
  it("is null without any trial", () => {
    expect(trialDaysOf(pkg("MONTHLY", {}).product)).toBeNull();
  });
});

describe("storePlans", () => {
  it("takes the price and the trial from the store's products", () => {
    expect(storePlans([monthly, yearly])).toEqual([
      { id: PLAN_IDS.monthly, price: "$4.99", amount: 4.99, perMonth: "$4.99", trialDays: 7 },
      { id: PLAN_IDS.yearly, price: "$39.99", amount: 39.99, perMonth: "$3.33", trialDays: 7 },
    ]);
  });
  it("shows no trial for a product whose trial the store will not give again", () => {
    const plans = storePlans([monthly, yearly], new Set(["companion_yearly"]));
    expect(plans.map((p) => p.trialDays)).toEqual([7, null]);
  });
  it("keeps one package per plan and drops the rest", () => {
    const plans = storePlans([monthly, pkg("LIFETIME", {}), monthly]);
    expect(plans.map((p) => p.id)).toEqual([PLAN_IDS.monthly]);
  });
});

describe("paywallPrices", () => {
  const table = getLocalizedPricing("en-US");
  it("shows the display table where nothing can be bought", () => {
    const prices = paywallPrices({ status: "off" }, table);
    expect(prices?.monthly).toBe(table.monthly);
    expect(prices?.yearlyTrialDays).toBe(TRIAL_DAYS);
  });
  it("shows nothing until the store's prices are known", () => {
    expect(paywallPrices({ status: "loading" }, table)).toBeNull();
    expect(paywallPrices({ status: "failed" }, table)).toBeNull();
  });
  it("shows the store's prices where the app sells", () => {
    const [m, y] = storePlans([
      pkg("MONTHLY", { price: 24.99, priceString: "24,99 zł" }),
      pkg("ANNUAL", { price: 199.99, priceString: "199,99 zł", pricePerMonthString: "16,67 zł" }),
    ]);
    expect(paywallPrices({ status: "ready", monthly: m, yearly: y }, table)).toEqual({
      monthly: "24,99 zł",
      yearly: "199,99 zł",
      yearlyPerMonth: "16,67 zł",
      yearlySavingsPct: 33,
      monthlyTrialDays: null,
      yearlyTrialDays: null,
    });
  });
});

describe("yearlySavingsPct", () => {
  it("is null when yearly saves nothing", () => {
    const [m, y] = storePlans([pkg("MONTHLY", { price: 1 }), pkg("ANNUAL", { price: 12 })]);
    expect(yearlySavingsPct(m, y)).toBeNull();
  });
});

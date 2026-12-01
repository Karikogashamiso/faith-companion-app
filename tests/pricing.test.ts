import { describe, expect, it } from "bun:test";
import { getLocalizedPricing, PLAN_IDS, regionFromLocale } from "../src/lib/pricing";

describe("regionFromLocale", () => {
  it("extracts a known region subtag", () => {
    expect(regionFromLocale("en-PH")).toBe("PH");
    expect(regionFromLocale("pt-BR")).toBe("BR");
  });
  it("falls back to US for unknown or missing regions", () => {
    expect(regionFromLocale("en-ZZ")).toBe("US");
    expect(regionFromLocale("en")).toBe("US");
    expect(regionFromLocale(undefined)).toBe("US");
  });
});

describe("getLocalizedPricing", () => {
  it("prices in the local currency for a known market", () => {
    const ph = getLocalizedPricing("en-PH");
    expect(ph.region).toBe("PH");
    expect(ph.currency).toBe("PHP");
    expect(ph.monthly).toContain("149");
    expect(ph.yearly).toContain("999");
  });
  it("defaults to USD", () => {
    const us = getLocalizedPricing("en-US");
    expect(us.currency).toBe("USD");
    expect(us.monthly).toContain("4.99");
  });
  it("computes a per-month figure and the saving for the yearly plan", () => {
    const us = getLocalizedPricing("en-US");
    expect(us.yearly).toContain("39.99");
    expect(us.yearlyPerMonth).toContain("3.33");
    expect(us.yearlySavingsPct).toBe(33);
  });
  it("offers only the monthly and yearly plans", () => {
    expect(Object.values(PLAN_IDS)).toEqual(["companion_monthly", "companion_yearly"]);
    expect(Object.keys(getLocalizedPricing("en-GB")).sort()).toEqual([
      "currency",
      "monthly",
      "region",
      "yearly",
      "yearlyPerMonth",
      "yearlySavingsPct",
    ]);
  });
});

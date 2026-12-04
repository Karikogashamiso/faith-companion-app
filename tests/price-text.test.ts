import { describe, expect, it } from "bun:test";
import {
  priceInTemplate,
  priceParts,
  priceSizeStep,
  priceTextClass,
  priceUnits,
} from "../src/lib/price-text";

const NBSP = "\u00a0";
const NNBSP = "\u202f";

describe("priceParts", () => {
  it("splits a price around its number and keeps every character", () => {
    expect(priceParts("$39.99")).toEqual({ before: "$", number: "39.99", after: "" });
    expect(priceParts("IDR 1,599,000.00")).toEqual({
      before: "IDR ",
      number: "1,599,000.00",
      after: "",
    });
    expect(priceParts(`2${NBSP}149,99${NBSP}UAH`)).toEqual({
      before: "",
      number: `2${NBSP}149,99`,
      after: `${NBSP}UAH`,
    });
  });
  it("is null without exactly one number", () => {
    expect(priceParts("Free")).toBeNull();
    expect(priceParts("2 x $4.99")).toBeNull();
  });
});

describe("priceInTemplate", () => {
  it("writes the per-month price like a dollar price", () => {
    expect(priceInTemplate("$39.99", 39.99, 3.3325)).toBe("$3.33");
  });
  it("keeps the store's grouping, decimal comma and trailing currency", () => {
    expect(priceInTemplate("2 149,99 UAH", 2149.99, 179.1658)).toBe("179,17 UAH");
    expect(priceInTemplate(`2${NBSP}149,99${NBSP}UAH`, 2149.99, 179.1658)).toBe(`179,17${NBSP}UAH`);
    expect(priceInTemplate(`2${NNBSP}149,99${NNBSP}UAH`, 2149.99, 2000)).toBe(
      `2${NNBSP}000,00${NNBSP}UAH`,
    );
  });
  it("keeps a currency code in front", () => {
    expect(priceInTemplate("IDR 1,599,000.00", 1599000, 133250)).toBe("IDR 133,250.00");
    expect(priceInTemplate("COP 159.900,00", 159900, 13325)).toBe("COP 13.325,00");
    expect(priceInTemplate("NGN 59,900.00", 59900, 4991.67)).toBe("NGN 4,991.67");
  });
  it("keeps a price without decimals without decimals", () => {
    expect(priceInTemplate("₩55,000", 55000, 4583.33)).toBe("₩4,583");
    expect(priceInTemplate("¥6,000", 6000, 500)).toBe("¥500");
  });
  it("tells grouping from decimals by the product's own price", () => {
    expect(priceInTemplate("KWD 1.500", 1.5, 0.125)).toBe("KWD 0.125");
    expect(priceInTemplate("KWD 1.500", 1500, 125)).toBe("KWD 125");
  });
  it("keeps Indian grouping", () => {
    expect(priceInTemplate("₹1,99,999.00", 199999, 166666.58)).toBe("₹1,66,666.58");
  });
  it("is null for a missing per-month price", () => {
    expect(priceInTemplate("$39.99", 39.99, null)).toBeNull();
  });
  it("is null when the template cannot be read with certainty", () => {
    expect(priceInTemplate("$39.99", 49.99, 3.33)).toBeNull();
    expect(priceInTemplate("Free", 0, 0)).toBeNull();
    expect(priceInTemplate("١٬٩٩٩٫٠٠ ر.س", 1999, 166.58)).toBeNull();
    expect(priceInTemplate("1,2,3", 123, 10)).toBeNull();
    expect(priceInTemplate("$999", 999, 1000)).toBeNull();
  });
});

describe("priceUnits", () => {
  it("counts separators and spaces as half", () => {
    expect(priceUnits("$39.99")).toBe(5.5);
    expect(priceUnits("2\u00a0149,99\u00a0UAH")).toBe(10.5);
    expect(priceUnits("IDR 1,599,000.00")).toBe(14);
  });
});

describe("priceSizeStep", () => {
  it("takes the largest size that fits and the smallest when none does", () => {
    expect(priceSizeStep(5.5, 126)).toBe(0);
    expect(priceSizeStep(10.5, 126)).toBe(3);
    expect(priceSizeStep(40, 126)).toBe(4);
  });
});

describe("priceTextClass", () => {
  it("keeps short prices at the largest size on every screen", () => {
    expect(priceTextClass(["$4.99", "$39.99"])).toBe("text-2xl");
    expect(priceTextClass(["₩6,900", "₩55,000"])).toBe("text-2xl");
  });
  it("steps down by the longest price of the two and grows on wider screens", () => {
    expect(priceTextClass(["269,99 UAH", "2 149,99 UAH"])).toBe(
      "text-base min-[360px]:text-lg min-[400px]:text-2xl",
    );
    expect(priceTextClass(["NGN 7,900.00", "NGN 59,900.00"])).toBe(
      "text-sm min-[360px]:text-lg min-[400px]:text-xl",
    );
    expect(priceTextClass(["IDR 159,000.00", "IDR 1,599,000.00"])).toBe(
      "text-sm min-[360px]:text-base min-[400px]:text-lg",
    );
  });
  it("needs no price at all", () => {
    expect(priceTextClass([])).toBe("text-2xl");
  });
});

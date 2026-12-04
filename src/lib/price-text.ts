/** A store's price string split around its one number, kept exactly as the store wrote it. */
export type PriceParts = { before: string; number: string; after: string };

const NUMBER_RUN = /\d(?:[\d.,'\u2019 \u00a0\u2009\u202f]*\d)?/g;

/** The price split around its number, or null when it holds no number or more than one. */
export function priceParts(price: string): PriceParts | null {
  const runs = [...price.matchAll(NUMBER_RUN)];
  if (runs.length !== 1) return null;
  const run = runs[0];
  const start = run.index ?? 0;
  return {
    before: price.slice(0, start),
    number: run[0],
    after: price.slice(start + run[0].length),
  };
}

type NumberFormat = {
  decimal: string;
  fraction: number;
  group: string;
  /** Digit groups of the integer part, from the right. */
  groupSizes: number[];
  integerDigits: number;
};

function readAs(digits: string[], seps: string[], withDecimal: boolean) {
  const intDigits = withDecimal ? digits.slice(0, -1) : digits;
  const groupSeps = withDecimal ? seps.slice(0, -1) : seps;
  const fractionDigits = withDecimal ? digits[digits.length - 1] : "";
  const decimal = withDecimal ? seps[seps.length - 1] : "";
  const group = groupSeps[0] ?? "";
  if (groupSeps.some((s) => s !== group) || (decimal && decimal === group)) return null;
  if (withDecimal && fractionDigits.length > 3) return null;
  if (intDigits.length > 1) {
    const [first, ...rest] = intDigits;
    if (first.length > 3 || rest[rest.length - 1].length !== 3) return null;
    if (rest.some((g) => g.length < 2 || g.length > 3)) return null;
  }
  const format: NumberFormat = {
    decimal,
    fraction: fractionDigits.length,
    group,
    groupSizes: intDigits.map((g) => g.length).reverse(),
    integerDigits: intDigits.join("").length,
  };
  return { value: Number(`${intDigits.join("")}.${fractionDigits || "0"}`), format };
}

function formatAs(amount: number, f: NumberFormat): string | null {
  const minor = Math.round(amount * 10 ** f.fraction);
  let int = String(Math.floor(minor / 10 ** f.fraction));
  if (int.length > f.integerDigits) return null;
  const groups: string[] = [];
  for (const size of f.groupSizes) {
    if (!int) break;
    groups.unshift(int.slice(-size));
    int = int.slice(0, -size);
  }
  const fraction = String(minor % 10 ** f.fraction).padStart(f.fraction, "0");
  return groups.join(f.group) + (f.fraction ? f.decimal + fraction : "");
}

/**
 * `amount` written the way the store wrote `template`, whose own value is `templateAmount`:
 * same currency part, separators and decimals. Null when that cannot be read with certainty.
 */
export function priceInTemplate(
  template: string,
  templateAmount: number,
  amount: number | null,
): string | null {
  if (amount === null || !Number.isFinite(amount) || amount < 0) return null;
  const parts = priceParts(template);
  if (!parts) return null;
  const tokens = parts.number.split(/(\D)/);
  const digits = tokens.filter((_, i) => i % 2 === 0);
  const seps = tokens.filter((_, i) => i % 2 === 1);
  if (digits.some((d) => d === "")) return null;
  const matches = [false, true]
    .filter((withDecimal) => !withDecimal || seps.length > 0)
    .map((withDecimal) => readAs(digits, seps, withDecimal))
    .filter(
      (r) =>
        r !== null && Math.abs(r.value - templateAmount) <= 0.5 * 10 ** -r.format.fraction + 1e-9,
    );
  if (matches.length !== 1 || !matches[0]) return null;
  const number = formatAs(amount, matches[0].format);
  return number === null ? null : parts.before + number + parts.after;
}

/** Font sizes of a plan price in px, largest first, with their classes per screen width. */
const PRICE_SIZES = [26, 22, 18, 16, 14];

/**
 * Room in px a plan row leaves its price on the narrowest screen of each tier: the screen
 * less page padding, card padding and the name column with a two-digit trial badge.
 */
const PRICE_TIERS = [
  { room: 126, classes: ["text-2xl", "text-xl", "text-lg", "text-base", "text-sm"] },
  {
    room: 166,
    classes: [
      "min-[360px]:text-2xl",
      "min-[360px]:text-xl",
      "min-[360px]:text-lg",
      "min-[360px]:text-base",
      "min-[360px]:text-sm",
    ],
  },
  {
    room: 206,
    classes: [
      "min-[400px]:text-2xl",
      "min-[400px]:text-xl",
      "min-[400px]:text-lg",
      "min-[400px]:text-base",
      "min-[400px]:text-sm",
    ],
  },
];

/** Widest serif character width, in em, per unit of `priceUnits`. */
const EM_PER_UNIT = 0.72;

/** Length of a price in units of width: separators and spaces count half. */
export function priceUnits(price: string): number {
  return [...price].reduce((sum, ch) => sum + (/[.,'\u2019\s]/.test(ch) ? 0.5 : 1), 0);
}

/** Index into `PRICE_SIZES` of the largest size at which `units` fit in `room` px. */
export function priceSizeStep(units: number, room: number): number {
  const step = PRICE_SIZES.findIndex((px) => units * EM_PER_UNIT * px <= room);
  return step < 0 ? PRICE_SIZES.length - 1 : step;
}

/** The font size classes that keep the longest of these prices on one line in a plan row. */
export function priceTextClass(prices: string[]): string {
  const units = Math.max(0, ...prices.map(priceUnits));
  const classes: string[] = [];
  let previous = -1;
  for (const tier of PRICE_TIERS) {
    const step = priceSizeStep(units, tier.room);
    if (step !== previous) classes.push(tier.classes[step]);
    previous = step;
  }
  return classes.join(" ");
}

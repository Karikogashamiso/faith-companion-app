import { Icon } from "./icon";

/** A checked list of what a plan includes. */
export function FeatureList({
  items,
  accent,
}: {
  items: readonly string[];
  accent: "primary" | "wood-warm";
}) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map((it) => (
        <li key={it} className="flex items-start gap-2 text-on-surface">
          <Icon
            name="check_circle"
            filled
            className={`mt-0.5 text-base ${
              accent === "primary" ? "text-primary" : "text-wood-warm"
            }`}
          />
          {it}
        </li>
      ))}
    </ul>
  );
}

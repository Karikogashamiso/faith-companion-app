import type { Database } from "@/integrations/supabase/types";

export type Tradition = Database["public"]["Enums"]["tradition"];

/**
 * The name of each `profiles.tradition` value, the same on every screen that shows
 * it (onboarding, `/welcome`, Settings), so the answer picked in one reads the same
 * in the others.
 */
export const TRADITION_LABELS: Record<Tradition, string> = {
  catholic: "Catholic",
  orthodox: "Orthodox",
  anglican: "Anglican / Episcopal",
  lutheran: "Lutheran",
  reformed: "Reformed",
  baptist: "Baptist",
  methodist: "Methodist",
  pentecostal: "Pentecostal",
  non_denominational: "Non-denominational",
  unspecified: "Just exploring",
  other: "Other",
};

/** The traditions onboarding and `/welcome` offer, in order; "other" is Settings only. */
export const OFFERED_TRADITIONS = [
  "catholic",
  "orthodox",
  "anglican",
  "lutheran",
  "reformed",
  "baptist",
  "methodist",
  "pentecostal",
  "non_denominational",
  "unspecified",
] as const satisfies readonly Tradition[];

export type OfferedTradition = (typeof OFFERED_TRADITIONS)[number];

/** Every tradition Settings lists: the offered ones, then "other". */
export const SETTINGS_TRADITIONS: readonly Tradition[] = [...OFFERED_TRADITIONS, "other"];

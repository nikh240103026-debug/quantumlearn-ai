import type { CSSProperties } from "react";

import type { MasterclassLevel } from "@/lib/masterclass";

/*
 * The premium metal of each batch: bronze for Beginner, gold for
 * Intermediate, platinum for Advanced. Pages set these as CSS variables
 * (tierStyle) and style with them, e.g. bg-[var(--tier)] or
 * bg-[rgb(var(--tier-rgb)/.1)], so one component serves all three.
 */
export type Tier = {
  metal: "Bronze" | "Gold" | "Platinum";
  /** The metal itself: timelines, buttons, highlights. */
  main: string;
  /** "r g b" of main, for see-through fills. */
  rgb: string;
  /** Polished highlight and shadowed edge of the metal. */
  light: string;
  deep: string;
  /** Text on the metal. */
  ink: string;
};

export const TIERS: Record<MasterclassLevel, Tier> = {
  beginner: { metal: "Bronze", main: "#dc9f6a", rgb: "220 159 106", light: "#fbe0c2", deep: "#9c5b2b", ink: "#2b1607" },
  intermediate: { metal: "Gold", main: "#f3c53f", rgb: "243 197 63", light: "#fff4c4", deep: "#b47c0b", ink: "#2a1d02" },
  advanced: { metal: "Platinum", main: "#d3dae2", rgb: "211 218 226", light: "#ffffff", deep: "#7f8b99", ink: "#0f172a" },
};

/** The CSS variables for a batch, to put on a page or section. */
export function tierStyle(level: MasterclassLevel): CSSProperties {
  const tier = TIERS[level];
  return {
    "--tier": tier.main,
    "--tier-rgb": tier.rgb,
    "--tier-light": tier.light,
    "--tier-deep": tier.deep,
    "--tier-ink": tier.ink,
  } as CSSProperties;
}

/** Text in the batch's metal, as a gradient. */
export const TIER_TEXT = "bg-gradient-to-r from-[var(--tier-light)] via-[var(--tier)] to-[var(--tier-deep)] bg-clip-text text-transparent";

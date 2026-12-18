import { BookOpen, Crown, Gem, Sparkles, type LucideIcon } from "lucide-react";

/*
 * What is sold, in words and colours: shared by the pricing page, the
 * premium section on the home page and the premium box. Prices and what is
 * on sale come from the database (lib/offers.ts); this file only describes.
 */

/** The two plans first; the single passes and courses are older ways to buy. */
export type OfferKind = "premium" | "pro" | "plus" | "masterclass" | "course";

/** A plan someone holds. */
export type Tier = "premium" | "pro";

/** Daily AI messages, once the plans are on sale. Kept in step with lib/ai-guards.ts. */
export const AI_PER_DAY = { free: 10, premium: 30, pro: 100 } as const;

/** A product on sale, as /api/billing/offers gives it. */
export type Offer = {
  id: string;
  kind: OfferKind;
  title: string;
  description: string;
  amount_paise: number;
  days: number | null;
  course_id: string | null;
};

/** What opened the premium box: the kind of thing that is locked, and why. */
export type PremiumRequest = { kind: OfferKind; courseId?: string; reason?: string };

export const OFFER_ORDER: OfferKind[] = ["premium", "pro", "masterclass", "plus", "course"];

type KindInfo = {
  label: string;
  icon: LucideIcon;
  /** The premium box's heading. */
  headline: string;
  /** Default benefits, used when the product has no description lines. */
  gets: string[];
  cta: string;
  tone: string;
  fill: string;
  card: string;
  /** The buy button. */
  button: string;
  /** The glow behind the premium box and the home cards. */
  glow: string;
  /** The round medal with the icon. */
  medal: string;
};

export const KINDS: Record<OfferKind, KindInfo> = {
  premium: {
    label: "Premium",
    icon: Crown,
    headline: "Go Premium",
    gets: [
      "Every Masterclass lecture, quiz, Lab exercise and certificate",
      "Every paid course",
      `${AI_PER_DAY.premium} AI tutor messages a day (free: ${AI_PER_DAY.free})`,
    ],
    cta: "Get Premium",
    tone: "text-amber-300",
    fill: "bg-amber-400/[.1]",
    card: "bg-gradient-to-br from-amber-500/15 via-white/[.04] to-white/[.04]",
    button: "bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 text-stone-950 shadow-amber-900/40 hover:brightness-110",
    glow: "rgba(245,180,60,.32)",
    medal: "bg-gradient-to-br from-amber-100 via-yellow-400 to-amber-600 text-stone-950",
  },
  pro: {
    label: "Premium Pro",
    icon: Gem,
    headline: "Go Premium Pro",
    gets: ["Everything in Premium", `${AI_PER_DAY.pro} AI tutor messages a day`],
    cta: "Get Premium Pro",
    tone: "text-fuchsia-200",
    fill: "bg-fuchsia-400/[.12]",
    card: "bg-gradient-to-br from-fuchsia-500/15 via-violet-500/[.08] to-amber-500/[.08]",
    button: "bg-gradient-to-r from-fuchsia-300 via-violet-400 to-amber-300 text-stone-950 shadow-fuchsia-900/40 hover:brightness-110",
    glow: "rgba(200,120,255,.32)",
    medal: "bg-gradient-to-br from-fuchsia-200 via-violet-400 to-amber-300 text-stone-950",
  },
  masterclass: {
    label: "Masterclass pass",
    icon: Crown,
    headline: "Unlock the Quantum Lab Masterclass",
    gets: [
      "Every lecture video, beginner to advanced (module 01 is free)",
      "A graded quiz and Lab exercise for every lecture",
      "Progress across all 150 lectures",
      "A certificate for each level",
    ],
    cta: "Get the pass",
    tone: "text-amber-300",
    fill: "bg-amber-400/[.1]",
    card: "bg-gradient-to-br from-amber-500/15 via-white/[.04] to-white/[.04]",
    button: "bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 text-stone-950 shadow-amber-900/40 hover:brightness-110",
    glow: "rgba(245,180,60,.32)",
    medal: "bg-gradient-to-br from-amber-100 via-yellow-400 to-amber-600 text-stone-950",
  },
  plus: {
    label: "Plus",
    icon: Sparkles,
    headline: "Get more from the AI tutor",
    gets: ["A higher daily limit for the AI tutor", "Everything in Free"],
    cta: "Get Plus",
    tone: "text-sky-300",
    fill: "bg-sky-500/10",
    card: "bg-gradient-to-br from-sky-500/12 via-white/[.04] to-white/[.04]",
    button: "bg-gradient-to-r from-sky-400 to-violet-500 text-white shadow-sky-900/40 hover:brightness-110",
    glow: "rgba(90,150,255,.3)",
    medal: "bg-gradient-to-br from-sky-200 via-sky-400 to-violet-600 text-white",
  },
  course: {
    label: "Course",
    icon: BookOpen,
    headline: "Unlock this course",
    gets: ["Every lesson of the course", "A certificate when you finish"],
    cta: "Buy course",
    tone: "text-violet-300",
    fill: "bg-violet-500/10",
    card: "bg-gradient-to-br from-violet-500/12 via-white/[.04] to-white/[.04]",
    button: "bg-gradient-to-r from-violet-400 to-fuchsia-500 text-white shadow-violet-900/40 hover:brightness-110",
    glow: "rgba(160,110,255,.3)",
    medal: "bg-gradient-to-br from-violet-200 via-violet-400 to-fuchsia-600 text-white",
  },
};

export const kindOf = (kind: string): OfferKind => (kind in KINDS ? (kind as OfferKind) : "plus");

export const isTier = (kind: string): kind is Tier => kind === "premium" || kind === "pro";

/** The product's own description lines, or what its kind always gives. */
export function benefitsOf(offer: Pick<Offer, "kind" | "description">): string[] {
  const written = offer.description
    .split("\n")
    .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
  return written.length ? written : KINDS[kindOf(offer.kind)].gets;
}

/**
 * What unlocks what was asked for, best match first: the plans when they are
 * on sale, otherwise the older single pass, Plus or course.
 */
export function offersFor(offers: Offer[], request: PremiumRequest): Offer[] {
  const find = (kind: OfferKind) => offers.find((offer) => offer.kind === kind);
  const plans = [find("premium"), find("pro")].filter((offer): offer is Offer => Boolean(offer));
  let picks: (Offer | undefined)[];
  switch (request.kind) {
    case "pro":
      picks = [find("pro")];
      break;
    case "premium":
    case "masterclass":
      picks = plans.length ? plans : [find("masterclass")];
      break;
    case "plus":
      picks = find("pro") ? [find("pro")] : [find("plus")];
      break;
    case "course":
      picks = [...plans, offers.find((offer) => offer.kind === "course" && offer.course_id === request.courseId)];
      break;
  }
  return picks.filter((offer): offer is Offer => Boolean(offer));
}

/** The first of them, for links that need just one. */
export const offerFor = (offers: Offer[], request: PremiumRequest): Offer | null => offersFor(offers, request)[0] ?? null;

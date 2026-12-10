import { Crown } from "lucide-react";

const TONES = {
  /** The Masterclass as a whole. */
  gold: "bg-gradient-to-r from-amber-300 to-yellow-500 text-stone-950 shadow-amber-900/40",
  /** One batch: bronze, gold or platinum, from the --tier variables. */
  tier: "bg-gradient-to-r from-[var(--tier-light)] to-[var(--tier)] text-[var(--tier-ink)] shadow-black/40",
};

/** The "Premium" tag of the Quantum Lab Masterclass. */
export function PremiumBadge({ size = "sm", tone = "gold", className = "" }: { size?: "xs" | "sm"; tone?: keyof typeof TONES; className?: string }) {
  const small = size === "xs";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full font-bold uppercase tracking-wider shadow-sm ${TONES[tone]} ${
        small ? "px-1.5 py-px text-[9px]" : "px-2.5 py-0.5 text-[10px]"
      } ${className}`}
    >
      <Crown size={small ? 9 : 11} strokeWidth={2.5} aria-hidden="true" /> Premium
    </span>
  );
}

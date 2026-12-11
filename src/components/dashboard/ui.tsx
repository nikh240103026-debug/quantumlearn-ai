import type { CSSProperties, ReactNode } from "react";

import { daysBetween } from "@/lib/dashboard/insights";
import { localDateKey } from "@/lib/local-date";

/*
 * Dashboard building blocks. Borderless: surfaces are separated by
 * fill and spacing. Written for the dark-drawn page; theme.css flips
 * the palette when the computer is set to light.
 */

export const cardClass = "qd-spot rounded-[28px] bg-white/[.04] p-6 sm:p-8";

export function Card({
  children,
  className = "",
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div id={id} className={`${cardClass} ${className}`}>
      {children}
    </div>
  );
}

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-300 ${className}`}>
      {children}
    </p>
  );
}

export function SectionHeading({
  index,
  eyebrow,
  title,
  intro,
  action,
}: {
  index: string;
  eyebrow: string;
  title: string;
  intro?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/40">
          <span className="text-blue-300">{index}</span>
          <span className="h-px w-8 bg-white/15" aria-hidden />
          {eyebrow}
        </p>
        <h2 className="mt-4 max-w-3xl text-3xl font-medium leading-[1.05] tracking-[-0.045em] text-white sm:text-[2.6rem]">
          {title}
        </h2>
        {intro && <p className="mt-3 max-w-2xl text-sm leading-6 text-white/50 sm:text-base sm:leading-7">{intro}</p>}
      </div>
      {action}
    </div>
  );
}

export type Tone = "urgent" | "attention" | "info" | "success";

export const toneClass: Record<Tone, { chip: string; dot: string; icon: string }> = {
  urgent: { chip: "bg-amber-400/12 text-amber-300", dot: "bg-amber-400", icon: "bg-amber-400/15 text-amber-300" },
  attention: { chip: "bg-blue-400/12 text-blue-300", dot: "bg-blue-400", icon: "bg-blue-400/15 text-blue-300" },
  info: { chip: "bg-white/[.06] text-white/70", dot: "bg-white/40", icon: "bg-white/[.07] text-white/70" },
  success: { chip: "bg-emerald-400/12 text-emerald-300", dot: "bg-emerald-400", icon: "bg-emerald-400/15 text-emerald-300" },
};

export function Chip({ tone = "info", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${toneClass[tone].chip}`}
    >
      {children}
    </span>
  );
}

// Circular progress. Animates in when inside a revealed section.
export function Ring({
  value,
  size = 120,
  stroke = 10,
  className = "",
  trackClass = "stroke-white/[.08]",
  barClass = "stroke-blue-400",
  children,
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  className?: string;
  trackClass?: string;
  barClass?: string;
  children?: ReactNode;
  label: string;
}) {
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <div
      className={`relative shrink-0 ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className={trackClass} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length - (clamped / 100) * length}
          className={`qd-ring ${barClass}`}
          style={{ "--qd-ring-length": length } as CSSProperties}
        />
      </svg>
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>}
    </div>
  );
}

export function Delta({ now, before, unit = "" }: { now: number; before: number; unit?: string }) {
  const diff = now - before;
  if (diff === 0) {
    return <span className="text-xs font-semibold text-white/40">Same as last week</span>;
  }
  const up = diff > 0;
  return (
    <span className={`text-xs font-semibold ${up ? "text-emerald-300" : "text-rose-300"}`}>
      {up ? "▲" : "▼"} {Math.abs(diff).toLocaleString("en-IN")}
      {unit && ` ${unit}`} vs last week
    </span>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/[.03] p-6 sm:p-8">
      <p className="text-sm font-semibold text-white">{title}</p>
      {children && <p className="mt-2 max-w-md text-sm leading-6 text-white/50">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

// "2 h ago", "Yesterday", "3 Dec": calendar days in the learner's
// timezone, computed on the server at render time.
export function timeAgo(iso: string | null, now: Date, timeZone: string) {
  if (!iso) return "Recently";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "Recently";
  const seconds = Math.max(0, (now.getTime() - t) / 1000);
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;

  const today = localDateKey(now.toISOString(), timeZone);
  const day = localDateKey(iso, timeZone);
  const days = today && day ? daysBetween(day, today) : 0;
  if (days <= 0) return `${Math.floor(seconds / 3600)} h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone });
}

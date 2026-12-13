import Link from "next/link";
import { ArrowRight, Play } from "lucide-react";

import { PremiumBadge } from "@/components/masterclass/PremiumBadge";

/*
 * The small live preview on the right of each menu panel. Each one is
 * a real door into that section, drawn with SVG/CSS only (no images),
 * and only mounted while its panel is open.
 */

export function NavFeature({ group, onNavigate }: { group: string; onNavigate: () => void }) {
  switch (group) {
    case "Learn":
      return (
        <FeatureCard
          href="/masterclass"
          onNavigate={onNavigate}
          eyebrow={<PremiumBadge size="xs" />}
          title="Quantum Lab Masterclass"
          text="150 video lectures, beginner to advanced."
          cta="Browse lectures"
          tone="from-amber-400/[.14] via-amber-300/[.05]"
        >
          <LectureStrip />
        </FeatureCard>
      );
    case "Quantum Lab":
      return (
        <FeatureCard
          href="/quantum-lab"
          onNavigate={onNavigate}
          title="Entangle two qubits"
          text="Add an H and a CNOT, run it, and see the results."
          cta="Open the lab"
          tone="from-sky-400/[.14] via-sky-300/[.04]"
        >
          <BellCircuit />
        </FeatureCard>
      );
    case "Coding":
      return (
        <FeatureCard
          href="/coding"
          onNavigate={onNavigate}
          title="Run real Qiskit"
          text="Write Python in the browser and run it on our simulator."
          cta="Open the playground"
          tone="from-violet-400/[.16] via-violet-300/[.04]"
        >
          <CodeSnippet />
        </FeatureCard>
      );
    default:
      return (
        <FeatureCard
          href="/practice"
          onNavigate={onNavigate}
          title="A quick practice set"
          text="Short question sets on every topic, then review each answer."
          cta="Start a practice set"
          tone="from-emerald-400/[.13] via-emerald-300/[.04]"
        >
          <AnswerBubbles />
        </FeatureCard>
      );
  }
}

function FeatureCard({
  href,
  onNavigate,
  eyebrow,
  title,
  text,
  cta,
  tone,
  children,
}: {
  href: string;
  onNavigate: () => void;
  eyebrow?: React.ReactNode;
  title: string;
  text: string;
  cta: string;
  tone: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={`group/feature flex h-full flex-col rounded-xl bg-gradient-to-br ${tone} to-transparent p-4 transition hover:brightness-125`}
    >
      <div className="flex h-[92px] items-center justify-center overflow-hidden rounded-lg bg-black/30">{children}</div>
      {eyebrow && <div className="mt-3">{eyebrow}</div>}
      <p className={`${eyebrow ? "mt-1.5" : "mt-3"} text-[13.5px] font-semibold text-white`}>{title}</p>
      <p className="mt-1 text-[12px] leading-[18px] text-white/55">{text}</p>
      <span className="mt-auto inline-flex items-center gap-1.5 pt-3 text-[12.5px] font-medium text-white/85">
        {cta}
        <ArrowRight size={13} className="transition-transform group-hover/feature:translate-x-0.5" />
      </span>
    </Link>
  );
}

/* --------------------------------------------------------------- previews */

function BellCircuit() {
  return (
    <svg viewBox="0 0 200 80" className="h-full w-full" aria-hidden="true">
      {/* wires */}
      <line x1="14" y1="26" x2="186" y2="26" stroke="rgba(255,255,255,.18)" strokeWidth="1.5" />
      <line x1="14" y1="56" x2="186" y2="56" stroke="rgba(255,255,255,.18)" strokeWidth="1.5" />
      <text x="4" y="29" fontSize="8" fill="rgba(255,255,255,.45)" fontFamily="monospace">q0</text>
      <text x="4" y="59" fontSize="8" fill="rgba(255,255,255,.45)" fontFamily="monospace">q1</text>
      {/* H gate */}
      <rect x="46" y="16" width="20" height="20" rx="4" fill="#3b82f6" />
      <text x="56" y="30" fontSize="11" fill="#fff" textAnchor="middle" fontWeight="700" fontFamily="sans-serif">H</text>
      {/* CNOT */}
      <line x1="104" y1="26" x2="104" y2="56" stroke="#a78bfa" strokeWidth="1.5" />
      <circle cx="104" cy="26" r="4" fill="#a78bfa" />
      <circle cx="104" cy="56" r="8" fill="none" stroke="#a78bfa" strokeWidth="1.5" />
      <line x1="96" y1="56" x2="112" y2="56" stroke="#a78bfa" strokeWidth="1.5" />
      <line x1="104" y1="48" x2="104" y2="64" stroke="#a78bfa" strokeWidth="1.5" />
      {/* measurements */}
      {[26, 56].map((y) => (
        <g key={y}>
          <rect x="146" y={y - 10} width="22" height="20" rx="4" fill="rgba(34,211,238,.16)" />
          <path d={`M150 ${y + 5} Q157 ${y - 6} 164 ${y + 5}`} fill="none" stroke="#22d3ee" strokeWidth="1.3" />
          <line x1="157" y1={y + 5} x2="162" y2={y - 4} stroke="#22d3ee" strokeWidth="1.3" />
        </g>
      ))}
      {/* photons */}
      <circle cx="14" cy="26" r="3" fill="#fff" className="ql-nav-photon" />
      <circle cx="14" cy="56" r="3" fill="#fff" className="ql-nav-photon" style={{ animationDelay: "0.35s" }} />
    </svg>
  );
}

function CodeSnippet() {
  return (
    <pre className="w-full overflow-hidden px-2.5 font-mono text-[9.5px] leading-[16px] text-slate-200">
      <span className="qc-kw">from</span> qiskit <span className="qc-kw">import</span>{" "}
      <span className="qc-cls">QuantumCircuit</span>
      {"\n"}qc = <span className="qc-cls">QuantumCircuit</span>(<span className="qc-num">2</span>)
      {"\n"}qc.<span className="qc-fn">h</span>(<span className="qc-num">0</span>)
      {"\n"}qc.<span className="qc-fn">cx</span>(<span className="qc-num">0</span>, <span className="qc-num">1</span>)
      <span className="ql-nav-caret" />
    </pre>
  );
}

function AnswerBubbles() {
  return (
    <div className="flex items-center gap-3">
      {["A", "B", "C", "D"].map((letter) => (
        <span
          key={letter}
          className={`flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-semibold ${
            letter === "C" ? "ql-nav-bubble text-white" : "bg-white/[.07] text-white/50"
          }`}
        >
          {letter}
        </span>
      ))}
    </div>
  );
}

function LectureStrip() {
  return (
    <div className="flex w-full items-center gap-3 px-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-300 text-stone-950">
        <Play size={16} fill="currentColor" />
      </span>
      <span className="flex h-8 flex-1 items-end gap-[3px]" aria-hidden="true">
        {Array.from({ length: 22 }, (_, index) => (
          <span
            key={index}
            className="ql-nav-wave w-full rounded-full bg-amber-200/70"
            style={{ animationDelay: `${(index % 7) * 0.11}s`, height: `${30 + ((index * 37) % 70)}%` }}
          />
        ))}
      </span>
    </div>
  );
}

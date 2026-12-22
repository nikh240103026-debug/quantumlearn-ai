"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { Sparkles } from "lucide-react";

import "katex/dist/katex.min.css";

import { ReportAiReply } from "@/components/ai/ReportAiReply";
import { notePremium } from "@/components/premium/premium-client";
import type { CircuitDocument } from "@/lib/quantum/types";
import type { EngineResult } from "@/lib/quantum/engine";
import { displayName } from "@/lib/quantum/gates";
import { formatParam } from "@/lib/quantum/expr";
import { describeCondition } from "@/lib/quantum/circuit";
import type { QubitReport } from "@/lib/quantum/analysis";

import { PanelTitle, SmallButton } from "../ui";

type Props = {
  doc: CircuitDocument;
  live: EngineResult | null;
  reports: QubitReport[];
  /** The last Real chip fit (chip name, SWAPs, before/after, match score), if any. */
  chip?: Record<string, unknown> | null;
};

const SUGGESTIONS = [
  "Explain what my circuit does, step by step.",
  "Why do I get these measurement probabilities?",
  "Is any qubit entangled here? How can you tell?",
  "How would this circuit behave on real noisy hardware?",
];

const CHIP_SUGGESTION = "Why did my circuit get longer on the real chip?";

/** A compact, human-readable description so large circuits fit the tutor's budget. */
function describe(doc: CircuitDocument, live: EngineResult | null, reports: QubitReport[]) {
  const ops = [...doc.ops]
    .sort((a, b) => a.column - b.column || a.qubit - b.qubit)
    .slice(0, 120)
    .map((op) => {
      const block = op.gate === "BLOCK" ? doc.blocks.find((b) => b.id === op.blockId) : undefined;
      return {
        column: op.column + 1,
        gate: block ? `${block.name}${op.inverse ? "†" : ""} (block on q${op.qubit}..q${op.qubit + block.size - 1})` : displayName(op),
        target: op.qubit,
        ...(op.target2 !== undefined ? { target2: op.target2 } : {}),
        ...(op.controls?.length ? { controls: op.controls } : {}),
        ...(op.params?.length ? { angles: op.params.map(formatParam) } : {}),
        ...(op.condition ? { onlyIf: describeCondition(op.condition) } : {}),
        ...(op.negControls?.length ? { openControls: op.negControls } : {}),
        ...(op.basis ? { measurementBasis: op.basis } : {}),
      };
    });

  const top = live
    ? live.probabilities
        .map((p, i) => [i.toString(2).padStart(doc.qubits, "0"), p] as const)
        .filter(([, p]) => p > 1e-6)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 16)
        .map(([basis, p]) => ({ basis, probability: Number(p.toFixed(5)) }))
    : [];

  const amplitudes =
    live && live.mode === "vector" && live.branches.length === 1
      ? Array.from(live.branches[0].re, (re, i) => ({ i, re, im: live.branches[0].im[i] }))
          .filter((a) => a.re * a.re + a.im * a.im > 1e-6)
          .slice(0, 16)
          .map((a) => ({ basis: a.i.toString(2).padStart(doc.qubits, "0"), re: Number(a.re.toFixed(4)), im: Number(a.im.toFixed(4)) }))
      : [];

  return {
    qubits: doc.qubits,
    circuit: ops,
    state: amplitudes,
    probabilities: top,
    qubitSummaries: reports.map((r) => ({
      qubit: r.qubit,
      bloch: [Number(r.bloch.x.toFixed(3)), Number(r.bloch.y.toFixed(3)), Number(r.bloch.z.toFixed(3))],
      entropyBits: Number(r.entropy.toFixed(3)),
    })),
    params: doc.params,
    noise: doc.noise ?? null,
    measurementBranches: live?.collapsed ? live.branches.length : 0,
  };
}

export default function TutorPanel({ doc, live, reports, chip = null }: Props) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function ask(text: string) {
    const q = text.trim();
    if (!q || loading) return;
    setLoading(true);
    setAnswer("");
    setError("");

    try {
      const summary = describe(doc, live, reports);
      const response = await fetch("/api/quantum-tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          qubits: summary.qubits,
          circuit: summary.circuit,
          state: summary.state,
          probabilities: summary.probabilities,
          labContext: {
            qubitSummaries: summary.qubitSummaries,
            params: summary.params,
            noise: summary.noise,
            measurementBranches: summary.measurementBranches,
            realChip: chip,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        notePremium(data);
        throw new Error(data.error || "The tutor couldn't answer right now.");
      }
      setAnswer(typeof data.answer === "string" ? data.answer : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <PanelTitle eyebrow="AI tutor" title="Ask about this circuit" />
      <div className="flex flex-wrap gap-1.5">
        {(chip ? [...SUGGESTIONS, CHIP_SUGGESTION] : SUGGESTIONS).map((s) => (
          <button key={s} type="button" onClick={() => { setQuestion(s); void ask(s); }} className="bg-[#13213a] px-2.5 py-1.5 text-left text-[11px] text-slate-300 hover:bg-[#1a2c4c]">
            {s}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(question);
        }}
      >
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="e.g. Why does the inverse QFT give 001 here?"
          maxLength={1000}
          aria-label="Question for the tutor"
          className="min-w-0 flex-1 bg-[#13213a] px-3 py-2 text-xs text-white outline-none placeholder:text-slate-500"
        />
        <SmallButton tone="primary" disabled={loading || !question.trim()} onClick={() => void ask(question)}>
          <Sparkles size={12} /> {loading ? "Thinking…" : "Ask"}
        </SmallButton>
      </form>
      {error && <p className="mt-3 text-xs text-red-300">{error}</p>}
      {answer && (
        <div className="mt-4 bg-[#0b1424] p-4">
          <div className="ql-prose text-sm leading-6 text-slate-200">
            <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{answer}</ReactMarkdown>
          </div>
          <div className="mt-3">
            <ReportAiReply content={answer} page="Quantum Lab" />
          </div>
        </div>
      )}
      <p className="mt-3 text-[10px] text-slate-500">The tutor sees your gates, the most likely outcomes, each qubit&apos;s Bloch vector{chip ? " and your last Real chip fit" : ""}. AI answers can be wrong; check them in the lab.</p>
    </div>
  );
}

"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, FlaskConical, XCircle } from "lucide-react";

import { callApi } from "@/components/ui/useApi";

type Lab = { task: string; template: string | null; question: string; options: { id: string; text: string }[] };

/** Do the task in the Lab, then answer what it showed. Checked on the server. */
export function LectureLab({ code, lab, passedBefore }: { code: string; lab: Lab; passedBefore: boolean }) {
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<{ right: boolean; explanation?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit() {
    setBusy(true);
    setProblem("");
    try {
      setResult(await callApi(`/api/masterclass/${code}/lab`, "POST", { answer }));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const passed = passedBefore || result?.right;
  const href = lab.template ? `/quantum-lab?template=${encodeURIComponent(lab.template)}` : "/quantum-lab";

  return (
    <section aria-labelledby="lab" className="rounded-2xl bg-gradient-to-br from-[rgb(var(--tier-rgb)/.12)] via-white/[.03] to-white/[.04] p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="lab" className="flex items-center gap-2 text-lg font-semibold"><FlaskConical size={19} className="text-[var(--tier)]" /> Lab exercise</h2>
        {passed && <p className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">Done</p>}
      </div>

      <ol className="mt-5 space-y-4 text-sm leading-6">
        <li className="flex gap-3">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[rgb(var(--tier-rgb)/.25)] text-xs font-bold text-[var(--tier-light)]">1</span>
          <div className="min-w-0">
            <p className="text-white/90">{lab.task}</p>
            <a href={href} target="_blank" rel="noopener" className="mt-3 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[var(--tier-light)] to-[var(--tier)] px-4 py-2 text-sm font-semibold text-[var(--tier-ink)] transition hover:brightness-110">
              Open the Quantum Lab <ExternalLink size={14} />
            </a>
            <p className="mt-2 text-xs text-white/60">Opens in a new tab, so this page and your notes stay here.</p>
          </div>
        </li>
        <li className="flex gap-3">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[rgb(var(--tier-rgb)/.25)] text-xs font-bold text-[var(--tier-light)]">2</span>
          <fieldset className="min-w-0 flex-1" disabled={Boolean(result?.right) || busy}>
            <legend className="font-semibold">{lab.question}</legend>
            <div className="mt-3 grid gap-2">
              {lab.options.map((option) => {
                const picked = answer === option.id;
                const shade = picked
                  ? result
                    ? result.right
                      ? "bg-emerald-500/20"
                      : "bg-red-500/20"
                    : "bg-[rgb(var(--tier-rgb)/.25)]"
                  : "bg-white/[.04] hover:bg-white/[.08]";
                return (
                  <label key={option.id} className={`cursor-pointer rounded-xl px-4 py-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--tier)] ${shade}`}>
                    <input type="radio" name={`${code}-lab`} className="sr-only" checked={picked} onChange={() => { setAnswer(option.id); setResult(null); }} />
                    {option.text}
                  </label>
                );
              })}
            </div>
          </fieldset>
        </li>
      </ol>

      {result && (
        <p role="status" className="mt-5 flex items-start gap-2 text-sm leading-6 text-white/85">
          {result.right ? <CheckCircle2 size={17} className="mt-1 shrink-0 text-emerald-300" /> : <XCircle size={17} className="mt-1 shrink-0 text-red-300" />}
          <span>{result.right ? result.explanation : "That's not what the Lab shows. Check the steps and look again."}</span>
        </p>
      )}
      {!result?.right && (
        <button
          type="button"
          className="mt-5 rounded-full bg-white/[.1] px-5 py-2.5 text-sm font-semibold transition hover:bg-white/[.16] disabled:opacity-50"
          disabled={busy || !answer || Boolean(result)}
          onClick={() => void submit()}
        >
          {busy ? "Checking…" : "Check my result"}
        </button>
      )}
      {problem && <p role="alert" className="mt-3 text-sm text-red-300">{problem}</p>}
    </section>
  );
}

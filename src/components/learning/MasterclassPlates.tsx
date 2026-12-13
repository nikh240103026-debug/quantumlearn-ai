import { ArrowUpRight, CheckCircle2, Crown, Lock, Play } from "lucide-react";

import { MASTERCLASS_MODULES } from "@/data/masterclassSyllabus";
import { formatDuration, isComplete, LEVELS, MASTERCLASS_TITLE, type MasterclassLevel } from "@/lib/masterclass";
import { getProgress, getVideos } from "@/lib/masterclass-server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

/*
 * One premium tier per level: bronze for Beginner, gold for Intermediate,
 * platinum for Advanced. Each batch sits on a glow of its metal, and its
 * plates are the polished, lighter version of the same metal.
 */
const TIERS: Record<MasterclassLevel, { metal: string; glow: string; plate: string; ink: string; label: string; ring: string; play: string }> = {
  beginner: {
    metal: "Bronze",
    glow: "bg-[radial-gradient(ellipse_at_top_left,rgba(205,127,50,.32),transparent_65%),radial-gradient(ellipse_at_bottom_right,rgba(150,85,35,.22),transparent_60%)]",
    plate: "from-[#fbe0c2] via-[#dc9f6a] to-[#9c5b2b]",
    ink: "text-[#2b1607]",
    label: "bg-gradient-to-r from-[#f6cfa5] via-[#d9965e] to-[#a8642f] bg-clip-text text-transparent",
    ring: "hover:shadow-[0_18px_40px_-12px_rgba(205,127,50,.7)]",
    play: "bg-[#2b1607]/80 text-[#fbe0c2] group-hover:bg-[#2b1607]",
  },
  intermediate: {
    metal: "Gold",
    glow: "bg-[radial-gradient(ellipse_at_top_left,rgba(234,179,8,.28),transparent_65%),radial-gradient(ellipse_at_bottom_right,rgba(180,120,10,.22),transparent_60%)]",
    plate: "from-[#fff4c4] via-[#f3c53f] to-[#b47c0b]",
    ink: "text-[#2a1d02]",
    label: "bg-gradient-to-r from-amber-100 via-yellow-300 to-amber-500 bg-clip-text text-transparent",
    ring: "hover:shadow-[0_18px_40px_-12px_rgba(234,179,8,.7)]",
    play: "bg-[#2a1d02]/80 text-[#fff4c4] group-hover:bg-[#2a1d02]",
  },
  advanced: {
    metal: "Platinum",
    glow: "bg-[radial-gradient(ellipse_at_top_left,rgba(226,232,240,.22),transparent_65%),radial-gradient(ellipse_at_bottom_right,rgba(148,163,184,.2),transparent_60%)]",
    plate: "from-[#ffffff] via-[#d3dae2] to-[#7f8b99]",
    ink: "text-slate-900",
    label: "bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent",
    ring: "hover:shadow-[0_18px_40px_-12px_rgba(203,213,225,.6)]",
    play: "bg-slate-900/80 text-slate-100 group-hover:bg-slate-900",
  },
};

/** The Masterclass on the roadmap: one plate per module, in three premium batches. Each opens the module in a new tab. */
export async function MasterclassPlates({ userId }: { userId: string }) {
  const supabase = await createSupabaseServerClient();
  const [videos, progress] = await Promise.all([getVideos(), getProgress(supabase, userId)]);
  const released = MASTERCLASS_MODULES.flatMap((m) => m.lectures).filter((lecture) => videos.has(lecture.code)).length;

  return (
    <section id="masterclass" className="scroll-mt-24 bg-gradient-to-b from-slate-950 via-[#0b0906] to-slate-950">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <Crown size={14} /> Premium · {MASTERCLASS_TITLE}
            </p>
            <h2 className="mt-2 text-2xl font-bold text-white">Learn by building in the Quantum Lab</h2>
            <p className="mt-1 text-sm text-slate-400">
              14 module playlists in three batches. {released} of 150 lectures out now, each with a graded quiz and lab exercise.
            </p>
          </div>
          <a
            href="/masterclass"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-4 py-2 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/25"
          >
            All 150 lectures <ArrowUpRight size={15} />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>

        <div className="mt-6 space-y-5">
          {LEVELS.map((level) => {
            const tier = TIERS[level.id];
            const modules = MASTERCLASS_MODULES.filter((m) => m.level === level.id);
            return (
              <section key={level.id} aria-labelledby={`batch-${level.id}`} className={`rounded-3xl bg-white/[.02] p-4 sm:p-6 ${tier.glow}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 id={`batch-${level.id}`} className="text-lg font-bold">
                    <span className={tier.label}>{level.title} batch</span>
                    <span className="ml-2 text-xs font-semibold uppercase tracking-[.2em] text-white/50">{tier.metal}</span>
                  </h3>
                  <p className="text-xs text-white/55">
                    Modules {String(modules[0].number).padStart(2, "0")}–{String(modules[modules.length - 1].number).padStart(2, "0")} · certificate at the end
                  </p>
                </div>

                <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                  {modules.map((m) => {
                    const out = m.lectures.filter((lecture) => videos.has(lecture.code));
                    const seconds = out.reduce((sum, lecture) => sum + (videos.get(lecture.code)?.durationSeconds ?? 0), 0);
                    const done = m.lectures.filter((lecture) => isComplete(progress.get(lecture.code))).length;
                    const number = String(m.number).padStart(2, "0");
                    return (
                      <li key={m.number}>
                        <a
                          href={`/masterclass?module=${m.number}#module-${m.number}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`ql-always-dark group relative flex h-full min-h-44 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br p-5 transition duration-300 hover:-translate-y-1 ${tier.plate} ${tier.ink} ${tier.ring} ${out.length ? "" : "saturate-[.65]"}`}
                        >
                          {/* Polish: a fixed highlight, and a sheen that sweeps across on hover. */}
                          <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/55 via-white/0 to-transparent" />
                          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/60 to-transparent opacity-0 transition-all duration-700 group-hover:left-full group-hover:opacity-100" />
                          <span aria-hidden="true" className="absolute -right-2 -top-5 text-[96px] font-black leading-none opacity-15">{m.number}</span>

                          <span className="relative">
                            <span className="flex items-center gap-2 text-xs font-semibold opacity-80">
                              Module {number}
                              <span className="inline-flex items-center gap-1 rounded-full bg-black/75 px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-white">
                                <Crown size={9} strokeWidth={2.5} aria-hidden="true" /> Premium
                              </span>
                            </span>
                            <span className="mt-2 block text-lg font-bold leading-6">{m.title}</span>
                          </span>

                          <span className="relative mt-6 flex items-end justify-between gap-2 text-sm font-medium">
                            <span className="min-w-0">
                              {out.length ? (
                                <>
                                  <span className="block">{out.length} of {m.lectures.length} videos</span>
                                  <span className="block text-xs opacity-75">
                                    {formatDuration(seconds)}
                                    {done > 0 && (
                                      <span className="ml-1.5 inline-flex items-center gap-1">
                                        · <CheckCircle2 size={12} aria-hidden="true" /> {done} done
                                      </span>
                                    )}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="block">{m.lectures.length} lectures</span>
                                  <span className="block text-xs opacity-75">Coming soon</span>
                                </>
                              )}
                            </span>
                            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition ${tier.play}`}>
                              {out.length ? <Play size={16} fill="currentColor" /> : <Lock size={15} />}
                            </span>
                          </span>
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </section>
  );
}

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";

import type { Mastery, PracticeTrend, Rhythm, TopicScore } from "@/lib/dashboard/insights";

import { ActivityHeatmap } from "./ActivityHeatmap";
import { CountUp, Reveal } from "./motion";
import { Card, Chip, Empty, SectionHeading } from "./ui";

export function InsightsSection({
  rhythm,
  todayKey,
  mastery,
  trend,
  strong,
  review,
  scoredTopics,
  coding,
  lab,
}: {
  rhythm: Rhythm;
  todayKey: string;
  mastery: Mastery;
  trend: PracticeTrend;
  strong: TopicScore[];
  review: TopicScore[];
  scoredTopics: number;
  coding: { solved: number; points: number };
  lab: { runs: number; maxQubits: number; challenges: number };
}) {
  const hours = Math.round((rhythm.totalMinutes / 60) * 10) / 10;

  return (
    <section id="insights" aria-labelledby="insights-title" className="scroll-mt-44">
      <Reveal>
        <SectionHeading
          index="02"
          eyebrow="Insights"
          title="How you learn, in numbers."
          intro="Your rhythm, your mastery and where your scores are strong or slipping, built from everything you have done here."
        />
      </Reveal>

      {/* ------------------------------------------------ rhythm */}
      <Reveal>
        <Card>
          <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">
                Learning rhythm · last 12 months
              </p>
              <div className="mt-6">
                <ActivityHeatmap weeks={rhythm.weeks} todayKey={todayKey} />
              </div>
            </div>

            <dl className="grid shrink-0 grid-cols-2 gap-3 xl:w-[300px]">
              <Stat label="Active days" value={<CountUp value={rhythm.activeDays} />} hint="last 12 months" />
              <Stat
                label="Hours (est.)"
                value={<CountUp value={hours} decimals={hours % 1 ? 1 : 0} />}
                hint="last 12 months"
              />
              <Stat
                label="Best day"
                value={rhythm.bestDay ? `${rhythm.bestDay.minutes} min` : "—"}
                hint={rhythm.bestDay ? dayName(rhythm.bestDay.date) : undefined}
              />
              <Stat label="Favourite day" value={rhythm.favouriteWeekday?.slice(0, 3) ?? "—"} />
              <div className="col-span-2 rounded-2xl bg-blue-400/[.08] p-4">
                <p className="text-sm leading-6 text-white/70">
                  {rhythm.partOfDay ? (
                    <>
                      You do most of your learning in the{" "}
                      <span className="font-semibold text-blue-300">{rhythm.partOfDay.label}</span> (
                      {rhythm.partOfDay.share}% of activity)
                      {rhythm.favouriteWeekday && (
                        <>
                          , especially on <span className="font-semibold text-blue-300">{rhythm.favouriteWeekday}s</span>
                        </>
                      )}
                      . Plan your next session then.
                    </>
                  ) : (
                    "Learn on a few different days and your personal rhythm will show up here."
                  )}
                </p>
              </div>
            </dl>
          </div>
        </Card>
      </Reveal>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* ---------------------------------------------- mastery */}
        <Reveal>
          <Card className="h-full">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">Mastery profile</p>
                <p className="mt-4 text-6xl font-medium tracking-[-0.06em] text-white">
                  <CountUp value={mastery.overall} />
                  <span className="text-2xl text-white/35">%</span>
                </p>
              </div>
              <Chip tone={mastery.overall >= 70 ? "success" : mastery.overall >= 35 ? "attention" : "info"}>
                {mastery.overall >= 70 ? "Strong" : mastery.overall >= 35 ? "Building" : "Getting started"}
              </Chip>
            </div>

            <div className="mt-6 grid grid-cols-1 items-center gap-6 sm:grid-cols-[minmax(0,260px)_1fr]">
              <Radar parts={mastery.parts} />
              <ul className="space-y-4">
                {mastery.parts.map((part, index) => (
                  <li key={part.key}>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <span className="text-white/70">{part.label}</span>
                      <span className="text-xs text-white/45">
                        {part.value}%{part.weight ? ` · ${part.weight}% of score` : " · not scored"}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[.07]">
                      <div
                        className="qd-fill h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-300"
                        style={{ width: `${part.value}%`, "--i": index } as CSSProperties}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-3 text-center">
              <Mini label="Coding solved" value={coding.solved} />
              <Mini label="Lab runs" value={lab.runs} />
              <Mini label="Lab puzzles" value={lab.challenges} />
            </div>
          </Card>
        </Reveal>

        {/* ---------------------------------------------- practice */}
        <Reveal delay={100}>
          <Card className="flex h-full flex-col">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">Practice trajectory</p>
                <p className="mt-4 text-6xl font-medium tracking-[-0.06em] text-white">
                  <CountUp value={trend.average} />
                  <span className="ml-1 text-2xl tracking-normal text-white/35">% avg</span>
                </p>
              </div>
              {trend.change !== null && (
                <Chip tone={trend.change > 0 ? "success" : trend.change < 0 ? "urgent" : "info"}>
                  {trend.change > 0 ? <TrendingUp size={12} aria-hidden /> : trend.change < 0 ? <TrendingDown size={12} aria-hidden /> : null}
                  {trend.change > 0 ? "+" : ""}
                  {trend.change} pts, last 3 sessions
                </Chip>
              )}
            </div>

            {trend.points.length >= 2 ? (
              <PracticeChart points={trend.points} average={trend.average} />
            ) : (
              <div className="mt-6">
                <Empty
                  title={trend.points.length ? "One session so far." : "No practice yet."}
                  action={
                    <Link href="/practice" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-300">
                      Start practising <ArrowRight size={14} aria-hidden />
                    </Link>
                  }
                >
                  Finish two or more practice sessions to see your score trend.
                </Empty>
              </div>
            )}

            <div className="mt-auto grid grid-cols-3 gap-3 pt-6 text-center">
              <Mini label="Best" value={trend.best} suffix="%" />
              <Mini label="Sessions" value={trend.attempts} hint="all time" />
              <Mini label="Questions" value={trend.questions} hint="all time" />
            </div>
          </Card>
        </Reveal>
      </div>

      {/* ------------------------------------------------ topics */}
      <Reveal className="mt-5">
        <Card>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">Topic strengths</p>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/50">
                From your practice sessions and lesson quizzes, lesson by lesson.
              </p>
            </div>
            <Link href="/progress" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-300 hover:text-blue-200">
              Full topic report <ArrowRight size={14} aria-hidden />
            </Link>
          </div>

          {scoredTopics === 0 ? (
            <div className="mt-6">
              <Empty title="No scored topics yet.">
                Take a lesson quiz or a practice session and your strongest and weakest topics will appear here.
              </Empty>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
              <TopicList title="Strong" tone="success" topics={strong} empty="No topic above 80% yet. Keep practising." />
              <TopicList
                title="Needs review"
                tone="urgent"
                topics={review}
                empty="Nothing below 60%. Nice and steady."
                review
              />
            </div>
          )}
        </Card>
      </Reveal>
    </section>
  );
}

function dayName(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white/[.04] p-4">
      <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">{label}</dt>
      <dd className="mt-2 text-2xl font-medium tracking-tight text-white">{value}</dd>
      {hint && <dd className="text-xs text-white/40">{hint}</dd>}
    </div>
  );
}

function Mini({ label, value, suffix = "", hint }: { label: string; value: number; suffix?: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white/[.04] px-2 py-3">
      <p className="text-xl font-semibold tracking-tight text-white">
        <CountUp value={value} suffix={suffix} />
      </p>
      <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">{label}</p>
      {hint && <p className="text-[10px] text-white/30">{hint}</p>}
    </div>
  );
}

function TopicList({
  title,
  tone,
  topics,
  empty,
  review = false,
}: {
  title: string;
  tone: "success" | "urgent";
  topics: TopicScore[];
  empty: string;
  review?: boolean;
}) {
  return (
    <div className="rounded-2xl bg-white/[.03] p-5">
      <Chip tone={tone}>{title}</Chip>
      {topics.length === 0 ? (
        <p className="mt-4 text-sm text-white/45">{empty}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {topics.map((topic, index) => (
            <li key={topic.slug}>
              <Link href={`/learn/${topic.slug}`} className="group block">
                <div className="flex items-center justify-between gap-4 text-sm">
                  <span className="truncate font-medium text-white/85 transition-colors group-hover:text-blue-300">
                    {topic.title}
                  </span>
                  <span className={`shrink-0 text-xs font-semibold ${review ? "text-amber-300" : "text-emerald-300"}`}>
                    {topic.score}%
                  </span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[.07]">
                  <div
                    className={`qd-fill h-full rounded-full ${review ? "bg-amber-400" : "bg-emerald-400"}`}
                    style={{ width: `${topic.score}%`, "--i": index } as CSSProperties}
                  />
                </div>
                <p className="mt-1 text-[11px] text-white/35">
                  {topic.attempts} {topic.attempts === 1 ? "attempt" : "attempts"}
                  {review && " · tap to reread the lesson"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Five-axis radar of the mastery parts.
function Radar({ parts }: { parts: Mastery["parts"] }) {
  const size = 230;
  const c = size / 2;
  const r = 82;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / parts.length;
  const point = (i: number, value: number) => {
    const d = (Math.max(4, value) / 100) * r;
    return `${c + Math.cos(angle(i)) * d},${c + Math.sin(angle(i)) * d}`;
  };
  const ring = (fraction: number) =>
    parts.map((_, i) => `${c + Math.cos(angle(i)) * r * fraction},${c + Math.sin(angle(i)) * r * fraction}`).join(" ");

  return (
    <svg
      viewBox={`-48 -8 ${size + 96} ${size + 16}`}
      className="mx-auto w-full max-w-[300px]"
      role="img"
      aria-label={`Mastery radar: ${parts.map((part) => `${part.label} ${part.value}%`).join(", ")}`}
    >
      {[0.25, 0.5, 0.75, 1].map((fraction) => (
        <polygon key={fraction} points={ring(fraction)} fill="none" className="stroke-white/[.09]" strokeWidth="1" />
      ))}
      {parts.map((_, i) => (
        <line
          key={i}
          x1={c}
          y1={c}
          x2={c + Math.cos(angle(i)) * r}
          y2={c + Math.sin(angle(i)) * r}
          className="stroke-white/[.07]"
          strokeWidth="1"
        />
      ))}
      <g className="qd-radar">
        <polygon
          points={parts.map((part, i) => point(i, part.value)).join(" ")}
          className="fill-blue-400/25 stroke-blue-300"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {parts.map((part, i) => {
          const [x, y] = point(i, part.value).split(",").map(Number);
          return <circle key={part.key} cx={x} cy={y} r="3.5" className="fill-cyan-300" />;
        })}
      </g>
      {parts.map((part, i) => {
        const x = c + Math.cos(angle(i)) * (r + 20);
        const y = c + Math.sin(angle(i)) * (r + 20);
        return (
          <text
            key={part.key}
            x={x}
            y={y}
            textAnchor={Math.abs(x - c) < 8 ? "middle" : x > c ? "start" : "end"}
            dominantBaseline="middle"
            className="fill-white/50 text-[10px] font-semibold"
          >
            {part.label === "Quantum Lab" ? "Lab" : part.label}
          </text>
        );
      })}
    </svg>
  );
}

function PracticeChart({ points, average }: { points: PracticeTrend["points"]; average: number }) {
  const width = 600;
  const height = 190;
  const pad = 14;
  const x = (i: number) => pad + (i * (width - pad * 2)) / Math.max(1, points.length - 1);
  const y = (v: number) => height - pad - (v / 100) * (height - pad * 2);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${height - pad} L${x(0).toFixed(1)},${height - pad} Z`;

  return (
    <div className="mt-6">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-48 w-full overflow-visible" role="img" aria-label={`Last ${points.length} practice scores: ${points.map((p) => `${p.value}%`).join(", ")}`}>
        <defs>
          <linearGradient id="qd-practice-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="rgb(59 130 246)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="rgb(59 130 246)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[25, 50, 75].map((v) => (
          <line key={v} x1={pad} x2={width - pad} y1={y(v)} y2={y(v)} className="stroke-white/[.06]" strokeWidth="1" />
        ))}
        <path d={area} fill="url(#qd-practice-fill)" />
        <line
          x1={pad}
          x2={width - pad}
          y1={y(average)}
          y2={y(average)}
          className="stroke-white/30"
          strokeWidth="1"
          strokeDasharray="4 6"
        />
        <path d={line} pathLength={1} fill="none" className="qd-line stroke-blue-300" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r={i === points.length - 1 ? 5.5 : 3.5} className={i === points.length - 1 ? "fill-cyan-300" : "fill-blue-300"}>
            <title>{`${p.value}%`}</title>
          </circle>
        ))}
      </svg>
      <div className="mt-2 flex justify-between text-[10px] font-semibold uppercase tracking-[0.16em] text-white/35">
        <span>Older</span>
        <span>Dashed line = your average</span>
        <span className="text-blue-300">Latest</span>
      </div>
    </div>
  );
}


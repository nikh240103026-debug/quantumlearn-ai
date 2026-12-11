import type { CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Bell,
  CalendarClock,
  ClipboardList,
  Flame,
  GraduationCap,
  Layers,
  Radio,
  RefreshCw,
  Sparkles,
  Trophy,
  type LucideIcon,
} from "lucide-react";

import type { Alert, CourseSummary, StreakStatus } from "@/lib/dashboard/insights";

import { Reveal } from "./motion";
import { Card, Chip, Eyebrow, Ring, toneClass } from "./ui";

const ALERT_ICONS: [string, LucideIcon][] = [
  ["live-", Radio],
  ["soon-", CalendarClock],
  ["streak", Flame],
  ["task-", ClipboardList],
  ["claim-", Award],
  ["final-", GraduationCap],
  ["flashcards", Layers],
  ["weak-", RefreshCw],
  ["unread", Bell],
  ["goal", Trophy],
];

function iconFor(id: string) {
  return ALERT_ICONS.find(([prefix]) => id.startsWith(prefix))?.[1] ?? Sparkles;
}

export function TodaySection({
  focus,
  alerts,
  streak,
  todayMinutes,
  dailyGoal,
  dateLabel,
}: {
  focus: CourseSummary | null;
  alerts: Alert[];
  streak: StreakStatus;
  todayMinutes: number;
  dailyGoal: number;
  dateLabel: string;
}) {
  const goalPercent = dailyGoal > 0 ? Math.round((todayMinutes / dailyGoal) * 100) : 0;

  return (
    <section id="today" aria-labelledby="today-title" className="scroll-mt-44">
      <h2 id="today-title" className="sr-only">
        Today
      </h2>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Reveal>
          <ResumePanel focus={focus} />
        </Reveal>

        <Reveal delay={120}>
          <Card className="h-full">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Eyebrow>Today</Eyebrow>
                <p className="mt-2 text-lg font-medium tracking-tight text-white">{dateLabel}</p>
              </div>
              <StreakChip streak={streak} />
            </div>

            <div className="mt-6 flex items-center gap-6">
              <Ring
                value={goalPercent}
                size={112}
                stroke={9}
                barClass={goalPercent >= 100 ? "stroke-emerald-400" : "stroke-blue-400"}
                label={`About ${todayMinutes} of ${dailyGoal} minutes of today's goal`}
              >
                <span className="text-2xl font-semibold tracking-tight text-white">{todayMinutes}</span>
                <span className="text-[10px] uppercase tracking-[0.14em] text-white/45">of {dailyGoal} min</span>
              </Ring>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  {goalPercent >= 100
                    ? "Daily goal reached"
                    : todayMinutes > 0
                      ? `${Math.max(0, dailyGoal - todayMinutes)} min to today's goal`
                      : "Nothing logged yet today"}
                </p>
                <p className="mt-1.5 text-xs leading-5 text-white/45">
                  Estimated from lessons, practice and lab runs.{" "}
                  <Link href="/settings" className="font-semibold text-blue-300 hover:text-blue-200">
                    Change goal
                  </Link>
                </p>
              </div>
            </div>

            <div className="mt-7">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">
                {alerts.length ? "Needs your attention" : "Status"}
              </p>
              {alerts.length === 0 ? (
                <div className="mt-3 rounded-2xl bg-emerald-400/[.07] p-4">
                  <p className="text-sm font-semibold text-emerald-300">You&apos;re all caught up.</p>
                  <p className="mt-1 text-xs leading-5 text-white/50">
                    No deadlines, reviews or classes waiting. Keep going with your next lesson.
                  </p>
                </div>
              ) : (
                <ul className="mt-3 space-y-2">
                  {alerts.slice(0, 4).map((alert) => {
                    const Icon = iconFor(alert.id);
                    return (
                      <li key={alert.id}>
                        <Link
                          href={alert.href}
                          className="group flex items-center gap-3.5 rounded-2xl bg-white/[.03] p-3 transition-colors hover:bg-white/[.07]"
                        >
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneClass[alert.tone].icon} ${
                              alert.tone === "urgent" ? "qd-pulse" : ""
                            }`}
                          >
                            <Icon size={17} aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-white">{alert.title}</span>
                            <span className="mt-0.5 block truncate text-xs text-white/45">{alert.detail}</span>
                          </span>
                          <span className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-blue-300 sm:flex">
                            {alert.action}
                            <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
              {alerts.length > 4 && (
                <p className="mt-3 text-xs text-white/40">+{alerts.length - 4} more below</p>
              )}
            </div>
          </Card>
        </Reveal>
      </div>
    </section>
  );
}

function StreakChip({ streak }: { streak: StreakStatus }) {
  if (streak.state === "active") {
    return (
      <Chip tone="success">
        <Flame size={12} aria-hidden /> {streak.current}-day streak
      </Chip>
    );
  }
  if (streak.state === "at-risk") {
    return (
      <Chip tone="urgent">
        <Flame size={12} aria-hidden /> {streak.current} days · learn today
      </Chip>
    );
  }
  if (streak.state === "broken") {
    return <Chip tone="info">Streak ended</Chip>;
  }
  return <Chip tone="info">No streak yet</Chip>;
}

function ResumePanel({ focus }: { focus: CourseSummary | null }) {
  if (!focus) {
    return (
      <div className="qd-spot relative h-full overflow-hidden rounded-[32px] bg-gradient-to-br from-blue-600/25 via-indigo-500/10 to-white/[.03] p-7 sm:p-10">
        <Orbit />
        <Eyebrow>Start here</Eyebrow>
        <h3 className="mt-5 max-w-lg text-4xl font-medium leading-[1.02] tracking-[-0.05em] text-white sm:text-5xl">
          Begin your first quantum course.
        </h3>
        <p className="mt-5 max-w-md text-base leading-7 text-white/55">
          Pick a course and your next lesson will wait for you right here.
        </p>
        <Link
          href="/courses"
          className="mt-9 inline-flex items-center gap-2 rounded-full bg-blue-600 px-7 py-3.5 text-sm font-semibold text-white shadow-[0_18px_40px_-14px_rgba(37,99,235,0.8)] transition hover:bg-blue-500"
        >
          Browse courses <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    );
  }

  const cta =
    focus.stage === "claim"
      ? { href: "/certificates", label: "Claim your certificate" }
      : focus.stage === "final-test" && focus.finalTest
        ? { href: `/practice/assessment/${focus.finalTest.id}`, label: "Take the final test" }
        : focus.stage === "certified"
          ? { href: "/courses", label: "Find your next course" }
          : focus.next
            ? {
                href: `/learn/${focus.next.slug}`,
                label: focus.next.progress > 0 ? "Resume lesson" : focus.done > 0 ? "Start next lesson" : "Start the course",
              }
            : { href: "/courses", label: "Browse courses" };

  const headline =
    focus.stage === "claim"
      ? "Your certificate is ready."
      : focus.stage === "final-test"
        ? "One final test to go."
        : focus.stage === "certified"
          ? "Course complete. Certified."
          : focus.next?.title ?? focus.title;

  const hours = Math.floor(focus.minutesLeft / 60);
  const minutes = focus.minutesLeft % 60;
  const left = focus.minutesLeft > 0 ? (hours ? `${hours} h ${minutes} min left` : `${minutes} min left`) : null;

  return (
    <div className="qd-spot relative flex h-full flex-col overflow-hidden rounded-[32px] bg-gradient-to-br from-blue-600/25 via-indigo-500/10 to-white/[.03] p-7 sm:p-10">
      <Orbit />

      <div className="relative flex flex-1 flex-col">
        <Eyebrow>
          {focus.stage === "learning" || focus.stage === "not-started" ? "Pick up where you left off" : "Course status"}
        </Eyebrow>
        <p className="mt-5 text-sm font-medium text-white/55">
          {focus.title}
          {focus.level && <span className="text-white/35"> · {focus.level}</span>}
        </p>
        <h3 className="mt-2 max-w-xl text-4xl font-medium leading-[1.02] tracking-[-0.05em] text-white sm:text-5xl">
          {headline}
        </h3>

        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/55">
          {focus.next && focus.stage !== "certified" && (
            <span>
              Lesson {focus.next.number} of {focus.total}
            </span>
          )}
          <span>
            {focus.done}/{focus.total} lessons done
          </span>
          {left && <span>{left}</span>}
          {focus.next && focus.next.progress > 0 && (
            <span className="text-blue-300">{focus.next.progress}% through this lesson</span>
          )}
        </div>

        {/* One segment per lesson: filled when done, half when started. */}
        <div className="mt-8">
          <p className="sr-only">
            {focus.done} of {focus.total} lessons complete.
          </p>
          <div className="flex gap-1">
            {focus.lessons.map((lesson, index) => (
              <Link
                key={lesson.id}
                href={`/learn/${lesson.slug}`}
                title={`Lesson ${lesson.number}: ${lesson.title}${lesson.done ? " (done)" : ""}`}
                aria-label={`Lesson ${lesson.number}: ${lesson.title}${lesson.done ? ", done" : ""}`}
                className="group relative h-2.5 flex-1 overflow-hidden rounded-full bg-white/[.09] transition-transform hover:scale-y-150"
              >
                <span
                  className={`qd-fill absolute inset-y-0 left-0 rounded-full ${
                    lesson.done
                      ? "bg-blue-400"
                      : lesson.slug === focus.next?.slug
                        ? "bg-gradient-to-r from-blue-400 to-cyan-300"
                        : "bg-blue-400/60"
                  }`}
                  style={
                    {
                      width: `${lesson.done ? 100 : lesson.progress}%`,
                      "--i": index,
                    } as CSSProperties
                  }
                />
              </Link>
            ))}
          </div>
          <div className="mt-3 flex justify-between text-[11px] font-semibold uppercase tracking-[0.16em] text-white/35">
            <span>Start</span>
            <span className="text-blue-300">{focus.percent}%</span>
            <span>{focus.finalTest ? "Final test" : "Finish"}</span>
          </div>
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-3 pt-9">
          <Link
            href={cta.href}
            className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-7 py-3.5 text-sm font-semibold text-white shadow-[0_18px_40px_-14px_rgba(37,99,235,0.8)] transition hover:bg-blue-500"
          >
            {cta.label} <ArrowRight size={16} aria-hidden />
          </Link>
          <a
            href="#courses"
            className="inline-flex items-center gap-2 rounded-full bg-white/[.07] px-6 py-3.5 text-sm font-semibold text-white/80 transition hover:bg-white/[.12] hover:text-white"
          >
            All courses
          </a>
        </div>
      </div>
    </div>
  );
}

// A slowly turning Bloch-sphere sketch behind the resume panel.
function Orbit() {
  return (
    <svg
      viewBox="0 0 400 400"
      aria-hidden
      className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] opacity-70 sm:-right-10"
    >
      <g className="qd-float">
        <circle cx="200" cy="200" r="150" fill="none" className="stroke-white/10" strokeWidth="1" />
        <g className="qd-orbit" style={{ transformOrigin: "200px 200px" }}>
          <ellipse cx="200" cy="200" rx="150" ry="48" fill="none" className="stroke-blue-300/30" strokeWidth="1" />
          <circle cx="350" cy="200" r="5" className="fill-cyan-300" />
        </g>
        <g className="qd-orbit-reverse" style={{ transformOrigin: "200px 200px" }}>
          <ellipse cx="200" cy="200" rx="48" ry="150" fill="none" className="stroke-violet-300/25" strokeWidth="1" />
          <circle cx="200" cy="50" r="3.5" className="fill-violet-300" />
        </g>
        <line x1="200" y1="200" x2="292" y2="110" className="stroke-blue-300/50" strokeWidth="1.5" />
        <circle cx="292" cy="110" r="6" className="fill-blue-400" />
        <circle cx="200" cy="200" r="2.5" className="fill-white/40" />
      </g>
    </svg>
  );
}

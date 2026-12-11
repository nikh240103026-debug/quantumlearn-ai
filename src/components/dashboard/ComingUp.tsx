import Link from "next/link";
import { ArrowRight, CalendarDays, Layers, Trophy } from "lucide-react";

import { daysBetween, type DueAssignment, type UpcomingSession } from "@/lib/dashboard/insights";

import { Reveal } from "./motion";
import { Card, Chip, SectionHeading } from "./ui";

export function ComingUp({
  sessions,
  assignments,
  flashcards,
  leaderboard,
  now,
  todayKey,
  timeZone,
}: {
  sessions: UpcomingSession[];
  assignments: DueAssignment[];
  flashcards: { due: number; total: number };
  leaderboard: { joined: boolean; rank: number | null; points: number };
  now: Date;
  todayKey: string;
  timeZone: string;
}) {
  const when = (iso: string) => {
    const start = Date.parse(iso);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(start);
    const gap = daysBetween(todayKey, day);
    const clock = new Date(start).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone });
    const label =
      gap === 0
        ? "Today"
        : gap === 1
          ? "Tomorrow"
          : new Date(start).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone });
    return `${label}, ${clock}`;
  };

  return (
    <section id="schedule" aria-labelledby="schedule-title" className="scroll-mt-44">
      <Reveal>
        <SectionHeading index="04" eyebrow="Coming up" title="What's next on your calendar." />
      </Reveal>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Reveal>
          <Card className="flex h-full flex-col">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-400/15 text-blue-300">
                <CalendarDays size={18} aria-hidden />
              </span>
              <p className="text-sm font-semibold text-white">Classes &amp; deadlines</p>
            </div>

            {sessions.length === 0 && assignments.length === 0 ? (
              <p className="mt-5 text-sm leading-6 text-white/50">
                Nothing scheduled this week. Join a class with a code from your teacher to see sessions here.
              </p>
            ) : (
              <ul className="mt-5 space-y-2">
                {sessions.map((session) => {
                  const live = Date.parse(session.startsAt) <= now.getTime();
                  return (
                    <li key={session.id}>
                      <Link
                        href={`/classes/${session.classId}`}
                        className="block rounded-2xl bg-white/[.03] p-3.5 transition-colors hover:bg-white/[.07]"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="truncate text-sm font-semibold text-white">{session.title}</span>
                          {live ? (
                            <Chip tone="urgent">
                              <span className="qd-live h-1.5 w-1.5 rounded-full bg-amber-400" /> Live
                            </Chip>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-white/45">
                          {session.className} · {when(session.startsAt)} · {session.minutes} min
                        </p>
                      </Link>
                    </li>
                  );
                })}
                {assignments.slice(0, 4).map((task) => {
                  const days = daysBetween(todayKey, task.dueOn);
                  return (
                    <li key={task.id}>
                      <Link href={task.href} className="block rounded-2xl bg-white/[.03] p-3.5 transition-colors hover:bg-white/[.07]">
                        <div className="flex items-center justify-between gap-3">
                          <span className="truncate text-sm font-semibold text-white">{task.title}</span>
                          <Chip tone={days < 0 ? "urgent" : days <= 2 ? "attention" : "info"}>
                            {days < 0 ? "Overdue" : days === 0 ? "Due today" : `Due in ${days}d`}
                          </Chip>
                        </div>
                        <p className="mt-1 text-xs text-white/45">Assignment · {task.className}</p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}

            <Link href="/classes" className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-semibold text-blue-300">
              All classes <ArrowRight size={14} aria-hidden />
            </Link>
          </Card>
        </Reveal>

        <Reveal delay={80}>
          <Card className="flex h-full flex-col">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-400/15 text-violet-300">
                <Layers size={18} aria-hidden />
              </span>
              <p className="text-sm font-semibold text-white">Flashcard review</p>
            </div>
            <p className="mt-6 text-5xl font-medium tracking-[-0.06em] text-white">
              {flashcards.due}
              <span className="ml-2 text-base tracking-normal text-white/40">due now</span>
            </p>
            <p className="mt-2 text-sm leading-6 text-white/50">
              {flashcards.total === 0
                ? "Make cards from any lesson and they come back right before you'd forget them."
                : flashcards.due === 0
                  ? `All ${flashcards.total} cards are fresh. Come back when some are due.`
                  : `Out of ${flashcards.total} cards. Spaced review takes a few minutes.`}
            </p>
            <Link
              href="/flashcards"
              className={`mt-auto inline-flex items-center justify-center gap-2 self-start rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                flashcards.due > 0 ? "bg-violet-600 text-white hover:bg-violet-500" : "bg-white/[.07] text-white/80 hover:bg-white/[.12]"
              }`}
            >
              {flashcards.due > 0 ? "Review now" : flashcards.total ? "Open flashcards" : "Create cards"}
              <ArrowRight size={14} aria-hidden />
            </Link>
          </Card>
        </Reveal>

        <Reveal delay={160}>
          <Card className="flex h-full flex-col">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                <Trophy size={18} aria-hidden />
              </span>
              <p className="text-sm font-semibold text-white">Weekly leaderboard</p>
            </div>
            {leaderboard.joined ? (
              <>
                <p className="mt-6 text-5xl font-medium tracking-[-0.06em] text-white">
                  {leaderboard.rank ? `#${leaderboard.rank}` : "—"}
                  <span className="ml-2 text-base tracking-normal text-white/40">
                    {leaderboard.rank ? `${leaderboard.points} pts` : "no points yet"}
                  </span>
                </p>
                <p className="mt-2 text-sm leading-6 text-white/50">
                  Lessons give 10 points, correct quiz answers 5, a passed test 30. Resets every Monday.
                </p>
              </>
            ) : (
              <p className="mt-6 text-sm leading-6 text-white/50">
                Join with a nickname to see your weekly place. Your real name is never shown.
              </p>
            )}
            <Link href="/leaderboard" className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-semibold text-blue-300">
              {leaderboard.joined ? "See the board" : "Join the leaderboard"} <ArrowRight size={14} aria-hidden />
            </Link>
          </Card>
        </Reveal>
      </div>
    </section>
  );
}

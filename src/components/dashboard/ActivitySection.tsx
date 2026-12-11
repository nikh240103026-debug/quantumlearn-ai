import type { CSSProperties } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  Bot,
  Code2,
  Compass,
  FlaskConical,
  Flame,
  Medal,
  Puzzle,
  Rocket,
  Sparkles,
  Target,
  type LucideIcon,
} from "lucide-react";

import type { Achievement, EventKind, FeedItem } from "@/lib/dashboard/insights";
import { localDateKey } from "@/lib/local-date";

import { Reveal } from "./motion";
import { Card, Empty, Ring, SectionHeading, timeAgo } from "./ui";

const KIND: Record<EventKind, { icon: LucideIcon; className: string; label: string }> = {
  lesson: { icon: BookOpen, className: "bg-blue-400/15 text-blue-300", label: "Lesson" },
  practice: { icon: Target, className: "bg-emerald-400/15 text-emerald-300", label: "Practice" },
  quiz: { icon: Target, className: "bg-emerald-400/15 text-emerald-300", label: "Quiz" },
  lab: { icon: FlaskConical, className: "bg-cyan-400/15 text-cyan-300", label: "Lab" },
  coding: { icon: Code2, className: "bg-violet-400/15 text-violet-300", label: "Coding" },
  tutor: { icon: Bot, className: "bg-indigo-400/15 text-indigo-300", label: "AI tutor" },
};

const BADGE: Record<Achievement["icon"], LucideIcon> = {
  book: BookOpen,
  compass: Compass,
  rocket: Rocket,
  target: Target,
  award: Award,
  flask: FlaskConical,
  puzzle: Puzzle,
  sparkles: Sparkles,
  flame: Flame,
  code: Code2,
  medal: Medal,
};

export function ActivitySection({
  feed,
  achievements,
  next,
  now,
  timeZone,
}: {
  feed: FeedItem[];
  achievements: Achievement[];
  next: Achievement | null;
  now: Date;
  timeZone: string;
}) {
  const todayKey = localDateKey(now.toISOString(), timeZone) ?? "";
  const groups: { label: string; items: FeedItem[] }[] = [];
  for (const item of feed) {
    const key = localDateKey(item.at, timeZone) ?? "";
    const label =
      key === todayKey
        ? "Today"
        : timeAgo(item.at, now, timeZone) === "Yesterday"
          ? "Yesterday"
          : new Date(item.at).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone });
    const group = groups.find((g) => g.label === label);
    if (group) group.items.push(item);
    else groups.push({ label, items: [item] });
  }

  const earned = achievements.filter((item) => item.earned).length;

  return (
    <section id="activity" aria-labelledby="activity-title" className="scroll-mt-44">
      <Reveal>
        <SectionHeading index="06" eyebrow="Activity" title="Your recent work and milestones." />
      </Reveal>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_1fr]">
        <Reveal>
          <Card className="h-full">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">Timeline</p>
            {feed.length === 0 ? (
              <div className="mt-5">
                <Empty title="No activity yet.">
                  Finish a lesson, practise, run a circuit or ask the AI tutor, and it shows up here.
                </Empty>
              </div>
            ) : (
              <div className="mt-5 space-y-6">
                {groups.map((group) => (
                  <div key={group.label}>
                    <p className="mb-2 text-xs font-semibold text-white/50">{group.label}</p>
                    <ol className="relative space-y-1 before:absolute before:bottom-3 before:left-[19px] before:top-3 before:w-px before:bg-white/[.08]">
                      {group.items.map((item) => {
                        const kind = KIND[item.kind];
                        const Icon = kind.icon;
                        return (
                          <li key={item.id}>
                            <Link
                              href={item.href}
                              className="group relative flex items-center gap-4 rounded-2xl p-2 transition-colors hover:bg-white/[.05]"
                            >
                              <span className={`relative z-10 flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl ${kind.className}`}>
                                <Icon size={16} aria-hidden />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-white/90 group-hover:text-white">{item.title}</span>
                                <span className="block truncate text-xs text-white/45">
                                  {kind.label} · {item.detail}
                                </span>
                              </span>
                              <span className="shrink-0 text-xs text-white/35">{timeAgo(item.at, now, timeZone)}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </Reveal>

        <Reveal delay={100}>
          <Card className="h-full">
            <div className="flex items-end justify-between gap-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">Achievements</p>
              <p className="text-sm text-white/50">
                <span className="font-semibold text-white">{earned}</span> of {achievements.length} earned
              </p>
            </div>

            {next && (
              <div className="mt-5 flex items-center gap-5 rounded-3xl bg-gradient-to-r from-amber-400/15 to-white/[.03] p-5">
                <Ring
                  value={(next.progress / next.target) * 100}
                  size={72}
                  stroke={6}
                  barClass="stroke-amber-400"
                  label={`${next.progress} of ${next.target} toward ${next.title}`}
                >
                  {(() => {
                    const Icon = BADGE[next.icon];
                    return <Icon size={20} className="text-amber-300" aria-hidden />;
                  })()}
                </Ring>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-300">Closest badge</p>
                  <p className="mt-1 text-lg font-medium tracking-tight text-white">{next.title}</p>
                  <p className="text-xs leading-5 text-white/55">
                    {next.description} {next.progress}/{next.target}
                  </p>
                </div>
              </div>
            )}

            <ul className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">
              {achievements.map((item, index) => {
                const Icon = BADGE[item.icon];
                return (
                  <li
                    key={item.id}
                    title={`${item.title}: ${item.description}${item.earned ? " (earned)" : ` ${item.progress}/${item.target}`}`}
                    className={`group flex flex-col items-center rounded-2xl p-3 text-center transition-transform hover:-translate-y-0.5 ${
                      item.earned ? "bg-blue-400/[.1]" : "bg-white/[.03]"
                    }`}
                    style={{ "--i": index } as CSSProperties}
                  >
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        item.earned
                          ? "bg-gradient-to-br from-blue-500 to-cyan-400 text-white shadow-[0_10px_24px_-10px_rgba(59,130,246,0.9)]"
                          : "bg-white/[.05] text-white/30"
                      }`}
                    >
                      <Icon size={17} aria-hidden />
                    </span>
                    <span className={`mt-2 text-[11px] font-semibold leading-tight ${item.earned ? "text-white" : "text-white/45"}`}>
                      {item.title}
                    </span>
                    <span className="sr-only">
                      {item.earned ? "Earned" : `${item.progress} of ${item.target}`}. {item.description}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </Reveal>
      </div>
    </section>
  );
}

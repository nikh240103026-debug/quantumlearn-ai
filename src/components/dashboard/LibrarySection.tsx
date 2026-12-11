import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  Bot,
  Code2,
  Cpu,
  FlaskConical,
  Layers,
  NotebookPen,
  PlayCircle,
  Target,
  type LucideIcon,
} from "lucide-react";

import type { DashboardLabCircuit, DashboardNotification, DashboardSavedContent } from "@/types/personal-dashboard";

import { Reveal } from "./motion";
import { NotificationsCard } from "./NotificationsCard";
import { Card, SectionHeading, timeAgo } from "./ui";

const TOOLS: { title: string; text: string; href: string; icon: LucideIcon; tint: string }[] = [
  { title: "Quantum Lab", text: "Build and run circuits", href: "/quantum-lab", icon: FlaskConical, tint: "bg-cyan-400/15 text-cyan-300" },
  { title: "AI Tutor", text: "Ask anything, any time", href: "/ai-tutor", icon: Bot, tint: "bg-indigo-400/15 text-indigo-300" },
  { title: "Practice", text: "Adaptive questions", href: "/practice", icon: Target, tint: "bg-emerald-400/15 text-emerald-300" },
  { title: "Coding", text: "Qiskit challenges", href: "/coding", icon: Code2, tint: "bg-violet-400/15 text-violet-300" },
  { title: "Flashcards", text: "Spaced review", href: "/flashcards", icon: Layers, tint: "bg-amber-400/15 text-amber-300" },
  { title: "My notes", text: "Everything you wrote", href: "/notes", icon: NotebookPen, tint: "bg-blue-400/15 text-blue-300" },
  { title: "Video lectures", text: "Watch each chapter", href: "/roadmap#videos", icon: PlayCircle, tint: "bg-rose-400/15 text-rose-300" },
];

export function LibrarySection({
  notifications,
  unreadCount,
  saved,
  circuits,
  now,
  timeZone,
}: {
  notifications: DashboardNotification[];
  unreadCount: number;
  saved: DashboardSavedContent[];
  circuits: DashboardLabCircuit[];
  now: Date;
  timeZone: string;
}) {
  return (
    <section id="library" aria-labelledby="library-title" className="scroll-mt-44">
      <Reveal>
        <SectionHeading index="07" eyebrow="Your space" title="Inbox, saved work and tools." />
      </Reveal>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Reveal>
          <NotificationsCard notifications={notifications} unreadCount={unreadCount} />
        </Reveal>

        <Reveal delay={80}>
          <Card className="flex h-full flex-col">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-300">
                <Cpu size={18} aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">Saved circuits</p>
                <p className="text-xs text-white/45">From Quantum Lab</p>
              </div>
            </div>
            {circuits.length === 0 ? (
              <p className="mt-6 text-sm leading-6 text-white/50">
                Save a circuit in Quantum Lab and it shows up here, ready to reopen.
              </p>
            ) : (
              <ul className="mt-5 space-y-1.5">
                {circuits.map((circuit) => (
                  <li key={circuit.id}>
                    <Link href="/quantum-lab" className="group flex items-center gap-3 rounded-2xl p-3 transition-colors hover:bg-white/[.05]">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[.05] text-xs font-bold text-cyan-300">
                        {circuit.qubits}q
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-white/85 group-hover:text-white">{circuit.name}</span>
                        <span className="block truncate text-xs text-white/40">
                          {circuit.qubits} qubits · edited {timeAgo(circuit.updatedAt, now, timeZone).toLowerCase()}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-auto pt-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-400/15 text-blue-300">
                  <Bookmark size={18} aria-hidden />
                </span>
                <p className="text-sm font-semibold text-white">Saved resources</p>
              </div>
              {saved.length === 0 ? (
                <p className="mt-4 text-sm leading-6 text-white/50">
                  Bookmark papers and guides in{" "}
                  <Link href="/resources" className="font-semibold text-blue-300">
                    Resources
                  </Link>
                  .
                </p>
              ) : (
                <ul className="mt-4 space-y-1">
                  {saved.map((item) => (
                    <li key={item.id}>
                      <Link href={item.href} className="group flex items-center justify-between gap-3 rounded-xl p-2 transition-colors hover:bg-white/[.05]">
                        <span className="truncate text-sm text-white/75 group-hover:text-white">{item.title}</span>
                        <ArrowUpRight size={14} className="shrink-0 text-white/30 group-hover:text-blue-300" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </Reveal>

        <Reveal delay={160}>
          <Card className="h-full">
            <p className="text-sm font-semibold text-white">Quick launch</p>
            <ul className="mt-5 grid grid-cols-2 gap-2.5">
              {TOOLS.map((tool) => {
                const Icon = tool.icon;
                return (
                  <li key={tool.href}>
                    <Link
                      href={tool.href}
                      className="group flex h-full flex-col rounded-2xl bg-white/[.03] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/[.07]"
                    >
                      <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tool.tint} transition-transform duration-300 group-hover:scale-110`}>
                        <Icon size={17} aria-hidden />
                      </span>
                      <span className="mt-3 text-sm font-semibold text-white">{tool.title}</span>
                      <span className="mt-0.5 text-xs text-white/45">{tool.text}</span>
                    </Link>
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

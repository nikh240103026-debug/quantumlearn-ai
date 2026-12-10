import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { BookOpenCheck, Cpu, KeyRound, ShieldCheck, Sparkles } from "lucide-react";

/*
 * Layout shared by every sign-in page: a brand panel on the left (large
 * screens only) and the form on the right. Borderless: surfaces are
 * separated by fill and spacing. The site header is sticky and 73px tall.
 */

type Variant = "signin" | "signup" | "account";

const COPY: Record<Variant, { eyebrow: string; title: string; text: string }> = {
  signin: {
    eyebrow: "Welcome back",
    title: "Pick up right where you left off.",
    text: "Your lessons, circuits, notes and progress are saved to your account and waiting for you.",
  },
  signup: {
    eyebrow: "Free to start",
    title: "Learn quantum computing by building it.",
    text: "One account for structured courses, a real circuit lab, practice tests and an AI tutor that knows the lesson you're on.",
  },
  account: {
    eyebrow: "Account security",
    title: "Keeping your account safe.",
    text: "Sign-in links work once and expire quickly. Two-factor sign-in adds a code from your phone on top of your password.",
  },
};

const POINTS = [
  { icon: BookOpenCheck, title: "Structured courses", text: "From qubits to algorithms, with quizzes and certificates." },
  { icon: Cpu, title: "Quantum Lab", text: "Build circuits and run them on real simulators." },
  { icon: Sparkles, title: "AI tutor", text: "Ask about any step and get an answer in context." },
];

export function AuthShell({ variant = "signin", children }: { variant?: Variant; children: ReactNode }) {
  const copy = COPY[variant];

  return (
    <main className="relative min-h-[calc(100dvh-73px)] bg-[#05070d] text-white">
      <div className="mx-auto grid min-h-[calc(100dvh-73px)] max-w-[1440px] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        {/* Brand panel */}
        {/* Sticky, so it stays in view next to the long sign-up form. */}
        <aside className="ql-always-dark relative hidden overflow-hidden text-white lg:sticky lg:top-[89px] lg:m-4 lg:flex lg:h-[calc(100dvh-105px)] lg:min-h-[560px] lg:self-start lg:rounded-[28px]">
          <Image
            src="/images/quantum-computer.jpg"
            alt=""
            fill
            priority
            sizes="(min-width: 1024px) 52vw, 0px"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#05070d]/70 via-[#05070d]/55 to-[#05070d]/95" />
          <div className="absolute -left-24 top-1/4 h-80 w-80 rounded-full bg-blue-600/25 blur-[110px]" />
          <div className="absolute -right-16 bottom-10 h-72 w-72 rounded-full bg-violet-600/20 blur-[110px]" />

          <div className="relative z-10 flex w-full flex-col justify-between p-10 xl:p-14">
            <Link href="/" className="inline-flex w-fit items-center gap-3 rounded-full bg-white/[.08] py-1.5 pl-1.5 pr-4 text-sm font-semibold backdrop-blur-md transition hover:bg-white/[.14]">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold">Q</span>
              QuantumLearn AI
            </Link>

            <div className="ql-enter max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-blue-300">{copy.eyebrow}</p>
              <h1 className="mt-4 text-4xl font-semibold leading-[1.08] tracking-[-0.035em] xl:text-5xl">{copy.title}</h1>
              <p className="mt-5 max-w-lg text-base leading-7 text-white/70">{copy.text}</p>

              {variant === "account" ? (
                <ul className="mt-10 space-y-3 [@media(max-height:760px)]:hidden">
                  <Point icon={KeyRound} title="One-time links" text="Each email link works once, only the newest one counts." />
                  <Point icon={ShieldCheck} title="Two-factor sign-in" text="Turn it on any time in Settings → Security." />
                </ul>
              ) : (
                <ul className="mt-10 space-y-3 [@media(max-height:760px)]:hidden">
                  {POINTS.map((point) => (
                    <Point key={point.title} {...point} />
                  ))}
                </ul>
              )}
            </div>

            <p className="flex items-center gap-2 text-xs text-white/50">
              <ShieldCheck size={14} className="text-emerald-300" aria-hidden />
              Encrypted sessions · Optional two-factor sign-in · Download or delete your data any time
            </p>
          </div>
        </aside>

        {/* Form */}
        {/* Extra bottom room on phones so fixed banners (cookie notice) never cover the form. */}
        <section className="flex items-start justify-center px-5 pb-48 pt-10 sm:items-center sm:px-10 sm:pb-16 lg:py-12">
          <div className="ql-enter w-full max-w-[420px]" style={{ ["--ql-delay" as string]: "80ms" }}>
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}

function Point({ icon: Icon, title, text }: { icon: typeof Cpu; title: string; text: string }) {
  return (
    <li className="flex items-start gap-4 rounded-2xl bg-white/[.06] p-4 backdrop-blur-md">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 text-blue-200">
        <Icon size={18} aria-hidden />
      </span>
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block text-sm leading-6 text-white/60">{text}</span>
      </span>
    </li>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { DAILY_MINUTES, GOALS, LEVELS, startingPoint } from "@/lib/onboarding";

function Choice({
  name,
  value,
  checked,
  onSelect,
  label,
  hint,
}: {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  label: string;
  hint?: string;
}) {
  return (
    <label
      className={`cursor-pointer rounded-xl p-4 transition has-[:focus-visible]:bg-blue-500/40 ${
        checked ? "bg-blue-600/30" : "bg-white/[.05] hover:bg-white/[.09]"
      }`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      <span className={`block text-sm font-medium ${checked ? "text-white" : "text-white/80"}`}>{label}</span>
      {hint && <span className="mt-1 block text-xs text-white/50">{hint}</span>}
    </label>
  );
}

export function WelcomeForm({
  askAge,
  initialLevel,
  next = null,
}: {
  askAge: boolean;
  initialLevel: string;
  /** Where they were going before signing in. */
  next?: string | null;
}) {
  const router = useRouter();
  const [level, setLevel] = useState(initialLevel);
  const [goal, setGoal] = useState("");
  const [minutes, setMinutes] = useState<number>(30);
  const [age, setAge] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState("");

  async function send(body: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setFailure("");

    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error);
      return true;
    } catch (error) {
      setFailure((error instanceof Error && error.message) || "Something went wrong. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (!level || !goal) {
      setFailure("Please choose a level and a goal.");
      return;
    }

    const ok = await send({ level, goal, minutes, ...(askAge && { age: Number(age) }) });
    if (ok) setDone(true);
  }

  async function skip() {
    if (await send({ skip: true })) router.push(next ?? "/dashboard");
  }

  if (done) {
    const start = startingPoint(level);

    return (
      <div className="pt-10">
        <h1 className="text-4xl font-semibold tracking-[-0.04em]">You&apos;re ready.</h1>
        <div className="mt-8 rounded-2xl bg-white/[.05] p-6 sm:p-8">
          <h2 className="text-xl font-semibold">{start.title}</h2>
          <p className="mt-2 text-sm leading-6 text-white/60">{start.text}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={start.href}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold transition hover:bg-blue-500"
            >
              Begin <ArrowRight size={15} />
            </Link>
            <Link
              href={next ?? "/dashboard"}
              className="rounded-lg bg-white/[.06] px-5 py-3 text-sm text-white/70 transition hover:bg-white/[.12]"
            >
              {next ? "Back to where you were" : "Go to dashboard"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-9">
      <div>
        <h1 className="text-4xl font-semibold tracking-[-0.04em]">Set your starting point</h1>
        <p className="mt-3 text-sm leading-6 text-white/55">You can change these later in Settings.</p>
      </div>

      <fieldset>
        <legend className="mb-3 text-sm font-semibold">How much quantum computing do you know?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {LEVELS.map((item) => (
            <Choice
              key={item.value}
              name="level"
              value={item.value}
              label={item.label}
              hint={item.hint}
              checked={level === item.value}
              onSelect={() => setLevel(item.value)}
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-semibold">What is your main goal?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {GOALS.map((item) => (
            <Choice
              key={item}
              name="goal"
              value={item}
              label={item}
              checked={goal === item}
              onSelect={() => setGoal(item)}
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-semibold">How long do you want to study each day?</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {DAILY_MINUTES.map((item) => (
            <Choice
              key={item}
              name="minutes"
              value={String(item)}
              label={`${item} min`}
              checked={minutes === item}
              onSelect={() => setMinutes(item)}
            />
          ))}
        </div>
      </fieldset>

      {askAge && (
        <label className="block text-sm font-semibold">
          How old are you?
          <input
            type="number"
            min={1}
            max={120}
            required
            value={age}
            onChange={(event) => setAge(event.target.value)}
            className="mt-3 block w-32 rounded-xl bg-white/[.06] px-4 py-3 text-sm font-normal text-white outline-none transition focus:bg-white/[.12]"
          />
        </label>
      )}


      {failure && (
        <p role="alert" className="rounded-xl bg-red-400/10 p-4 text-sm text-red-200">{failure}</p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold transition hover:bg-blue-500 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Continue"}
        </button>
        {!askAge && <button
          type="button"
          disabled={busy}
          onClick={() => void skip()}
          className="rounded-lg bg-white/[.06] px-6 py-3 text-sm text-white/65 transition hover:bg-white/[.12] disabled:opacity-50"
        >
          Skip for now
        </button>}
      </div>
    </form>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Minus, Plus, Sparkles, Trash2 } from "lucide-react";

import { callApi } from "@/components/ui/useApi";
import { DAILY_GOAL } from "@/lib/account/settings";
import type { NotificationPrefs } from "@/lib/account/types";
import { LANGUAGES } from "@/lib/languages";

import { useAccount } from "./context";
import { Card, Choice, dangerButton, Dialog, Field, inputClass, linkButton, quietButton, Row, ToggleRow, useToast } from "./ui";

/* -------------------------------------------------------- notifications */

const IN_APP: Array<[keyof NotificationPrefs, string, string]> = [
  ["question_replies", "Replies to your questions", "When someone answers a question you asked or replies to your post."],
  ["practice_results", "Practice results", "When a practice set has been marked."],
  ["achievements", "Achievements", "When you earn a certificate, keep a streak going or reach a milestone."],
  ["course_completion", "Course completion", "When you finish a course."],
  ["platform_announcements", "Announcements and payments", "News from the QuantumLearn team, and updates about your payments."],
];

const EMAIL: Array<[keyof NotificationPrefs, string, string]> = [
  ["study_reminders", "Study reminders", "A nudge if you've been away for a few days. At most one a week."],
  ["email_updates", "News and updates", "Occasional emails from the team about new courses and features."],
];

export function NotificationsSection() {
  const { account, saveSettings, go } = useAccount();
  const values = account.settings.notifications;
  const phones = account.security.pushDevices.length;
  const inAppKeys = IN_APP.map(([key]) => key);
  const allOn = inAppKeys.every((key) => values[key]);

  return (
    <>
      <Card
        title="In the app and on your phone"
        description={
          phones > 0
            ? `Shown under the bell, and sent to ${phones === 1 ? "your phone" : `your ${phones} phones`}.`
            : "Shown under the bell. Sign in to the QuantumLearn app to get them on your phone as well."
        }
        aside={
          <button type="button" className={linkButton} onClick={() => void saveSettings("notifications", Object.fromEntries(inAppKeys.map((key) => [key, !allOn])))}>
            {allOn ? "Turn all off" : "Turn all on"}
          </button>
        }
      >
        <div className="space-y-2">
          {IN_APP.map(([key, title, description]) => (
            <ToggleRow key={key} title={title} description={description} checked={values[key]} onChange={(checked) => void saveSettings("notifications", { [key]: checked })} />
          ))}
          <ToggleRow
            title="Security alerts"
            description="Password, email and two-factor changes, and devices signed out. These protect your account, so they can't be turned off."
            checked
            locked="Always on"
          />
        </div>
        {phones > 0 && (
          <p className="mt-4 text-xs text-white/45">
            To stop one phone getting them, <button type="button" className="font-semibold text-blue-300 hover:text-blue-200" onClick={() => go("devices")}>manage your devices</button>.
          </p>
        )}
      </Card>

      <Card title="Email" description={`Sent to ${account.user.email}. Emails you need to sign in, such as confirmation and password-reset links, are always sent.`}>
        <div className="space-y-2">
          {EMAIL.map(([key, title, description]) => (
            <ToggleRow key={key} title={title} description={description} checked={values[key]} onChange={(checked) => void saveSettings("notifications", { [key]: checked })} />
          ))}
        </div>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------- learning */

const GOAL_PRESETS = [10, 20, 30, 45, 60];

export function LearningSection() {
  const { account, saveSettings } = useAccount();
  const values = account.settings.learning;
  const [custom, setCustom] = useState("");

  const setGoal = (minutes: number) => {
    const goal = Math.max(DAILY_GOAL.min, Math.min(DAILY_GOAL.max, Math.round(minutes)));
    if (goal !== values.daily_goal_minutes) void saveSettings("learning", { daily_goal_minutes: goal });
  };

  return (
    <>
      <Card title="Daily goal" description="How long you want to study each day. Your dashboard tracks today's progress against it.">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Five minutes less" className={`${quietButton} h-11 w-11 px-0`} disabled={values.daily_goal_minutes <= DAILY_GOAL.min} onClick={() => setGoal(values.daily_goal_minutes - 5)}>
              <Minus size={16} />
            </button>
            <p className="w-28 text-center" aria-live="polite">
              <span className="block text-4xl font-semibold tracking-tight">{values.daily_goal_minutes}</span>
              <span className="text-xs text-white/50">minutes a day</span>
            </p>
            <button type="button" aria-label="Five minutes more" className={`${quietButton} h-11 w-11 px-0`} disabled={values.daily_goal_minutes >= DAILY_GOAL.max} onClick={() => setGoal(values.daily_goal_minutes + 5)}>
              <Plus size={16} />
            </button>
          </div>
          <div role="group" aria-label="Common goals" className="flex flex-wrap gap-2">
            {GOAL_PRESETS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                aria-pressed={values.daily_goal_minutes === minutes}
                onClick={() => setGoal(minutes)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${values.daily_goal_minutes === minutes ? "bg-blue-600 text-white" : "bg-white/[.06] text-white/60 hover:text-white"}`}
              >
                {minutes} min
              </button>
            ))}
          </div>
        </div>
        <form
          className="mt-5 flex max-w-xs items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const minutes = Number(custom);
            if (Number.isFinite(minutes) && custom) setGoal(minutes);
            setCustom("");
          }}
        >
          <div className="flex-1">
            <Field label="Or set your own" hint={`${DAILY_GOAL.min} to ${DAILY_GOAL.max} minutes.`}>
              {(props) => <input {...props} className={inputClass} type="number" inputMode="numeric" min={DAILY_GOAL.min} max={DAILY_GOAL.max} value={custom} onChange={(event) => setCustom(event.target.value)} placeholder="Minutes" />}
            </Field>
          </div>
          <button type="submit" className={`${quietButton} mb-[26px]`} disabled={!custom}>Set</button>
        </form>
      </Card>

      <Card title="Practice difficulty" description="The level the practice page starts on. You can still change it for any set.">
        <Choice
          label="Practice difficulty"
          value={values.preferred_difficulty}
          onChange={(value) => void saveSettings("learning", { preferred_difficulty: value })}
          options={[
            { value: "adaptive", title: "Adaptive", body: "Chosen from your last five scores: 80% or more gives hard, 50% or more gives medium, otherwise easy." },
            { value: "easy", title: "Easy", body: "Definitions and core ideas." },
            { value: "medium", title: "Medium", body: "Short problems that apply a concept." },
            { value: "hard", title: "Hard", body: "Problems that need several steps." },
          ]}
        />
      </Card>

      <Card title="Dashboard">
        <ToggleRow
          title="Show completed lessons"
          description="Keep lessons you've finished in your dashboard's lists."
          checked={values.show_completed_lessons}
          onChange={(checked) => void saveSettings("learning", { show_completed_lessons: checked })}
        />
      </Card>
    </>
  );
}

/* ------------------------------------------------------------- AI tutor */

const SAMPLES: Record<string, string> = {
  concise: "A qubit is the quantum version of a bit: it can be in a superposition α|0⟩ + β|1⟩ until it is measured.",
  balanced:
    "A qubit is the basic unit of quantum information. Unlike a bit, it can be in a superposition α|0⟩ + β|1⟩, where |α|² and |β|² are the chances of measuring 0 or 1. Measuring it leaves it in one of the two.",
  detailed:
    "A qubit is a two-level quantum system, the quantum counterpart of a bit. Its state is a unit vector α|0⟩ + β|1⟩ with complex amplitudes where |α|² + |β|² = 1, which you can picture as a point on the Bloch sphere. Gates rotate that point. Measuring in the computational basis gives 0 with probability |α|² and leaves the qubit in the state that was measured.",
};

export function AiSection() {
  const { account, saveSettings, update } = useAccount();
  const toast = useToast();
  const values = account.settings.ai;
  const conversations = account.data.find((item) => item.key === "conversations")?.count ?? 0;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function clearHistory() {
    setBusy(true);
    try {
      const { deleted } = await callApi<{ deleted: number }>("/api/account/ai-history", "DELETE");
      update((state) => ({ ...state, data: state.data.map((item) => (item.key === "conversations" ? { ...item, count: 0 } : item)) }));
      toast.success(deleted === 1 ? "1 conversation deleted." : `${deleted} conversations deleted.`);
      setConfirming(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card title="Language" description="The AI tutor replies in this language. Code, formulas and quantum notation stay as they are.">
        <div className="max-w-xs">
          <Field label="Tutor language">
            {(props) => (
              <select {...props} className={inputClass} value={values.language} onChange={(event) => void saveSettings("ai", { language: event.target.value })}>
                <option value="en">English</option>
                {LANGUAGES.map((language) => (
                  <option key={language.code} value={language.code}>{language.label} ({language.name})</option>
                ))}
              </select>
            )}
          </Field>
        </div>
      </Card>

      <Card title="Answer length" description="How much the tutor says by default. You can always ask it for more or less.">
        <div role="radiogroup" aria-label="Answer length" className="flex rounded-xl bg-white/[.05] p-1">
          {(["concise", "balanced", "detailed"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={values.response_style === option}
              onClick={() => values.response_style !== option && void saveSettings("ai", { response_style: option })}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold capitalize transition-colors ${values.response_style === option ? "bg-blue-600 text-white" : "text-white/55 hover:text-white"}`}
            >
              {option}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-xl bg-white/[.03] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">Example: &ldquo;What is a qubit?&rdquo;</p>
          <div className="mt-3 flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white"><Sparkles size={13} /></span>
            <p key={values.response_style} className="ql-enter text-[15px] leading-7 text-white/85" style={{ animationDuration: "0.3s" }}>{SAMPLES[values.response_style]}</p>
          </div>
          {values.show_follow_up_suggestions && (
            <div className="mt-3 flex flex-wrap gap-1.5 pl-10">
              {["Show it on the Bloch sphere", "How is it measured?"].map((chip) => (
                <span key={chip} className="rounded-full bg-white/[.07] px-2.5 py-1 text-xs text-white/70">{chip}</span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4">
          <ToggleRow
            title="Suggest what to ask next"
            description="End each answer with one or two follow-up ideas."
            checked={values.show_follow_up_suggestions}
            onChange={(checked) => void saveSettings("ai", { show_follow_up_suggestions: checked })}
          />
        </div>
      </Card>

      <Card title="Tutor history" description="Your conversations are kept so you can pick them up again. Only you can see them.">
        <Row>
          <div>
            <p className="text-sm font-semibold">{conversations === 0 ? "No saved conversations" : `${conversations.toLocaleString("en-US")} saved ${conversations === 1 ? "conversation" : "conversations"}`}</p>
            <p className="mt-0.5 text-xs text-white/50">
              <Link href="/ai-tutor" className="font-semibold text-blue-300 hover:text-blue-200">Open the AI tutor</Link> to delete them one at a time.
            </p>
          </div>
          <button type="button" className={quietButton} disabled={conversations === 0} onClick={() => setConfirming(true)}>
            <Trash2 size={15} />
            Delete all
          </button>
        </Row>
      </Card>

      {confirming && (
        <Dialog title="Delete all tutor conversations?" onClose={() => setConfirming(false)} busy={busy}>
          <p className="text-sm leading-6 text-white/60">
            This permanently deletes {conversations === 1 ? "your conversation" : `all ${conversations} conversations`} and every message in them. It can&apos;t be undone.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={quietButton} disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
            <button type="button" className={dangerButton} disabled={busy} onClick={() => void clearHistory()}>
              {busy && <Loader2 size={15} className="animate-spin" />}
              Delete all
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

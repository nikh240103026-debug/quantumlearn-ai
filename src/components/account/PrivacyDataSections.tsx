"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Globe, Loader2, Lock, Trash2, Trophy } from "lucide-react";

import { callApi } from "@/components/ui/useApi";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

import { initialsOf, useAccount } from "./context";
import { Card, Choice, dangerButton, Dialog, Field, fullDate, inputClass, linkButton, quietButton, Row, ToggleRow, useToast } from "./ui";

/* -------------------------------------------------------------- privacy */

export function PrivacySection() {
  const { account, saveSettings, update } = useAccount();
  const toast = useToast();
  const { profile, user } = account;
  const values = account.settings.privacy;
  const { leaderboardNickname, leaderboardBlocked } = account.privacy;
  const isPublic = values.profile_visibility === "public";
  const [leaving, setLeaving] = useState(false);

  async function leaveLeaderboard() {
    setLeaving(true);
    try {
      await callApi("/api/leaderboard", "DELETE");
      update((state) => ({ ...state, privacy: { ...state.privacy, leaderboardNickname: null } }));
      toast.success("You've left the leaderboard.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setLeaving(false);
    }
  }

  return (
    <>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          <Card title="Who can see your profile" description="Applies wherever your name appears: community questions, answers, class lists and comments.">
            <Choice
              label="Profile visibility"
              value={values.profile_visibility}
              onChange={(value) => void saveSettings("privacy", { profile_visibility: value })}
              options={[
                { value: "private", title: "Private", body: "Other learners see only your name, photo and role." },
                { value: "public", title: "Public", body: "They also see your bio, institution, field of study and level." },
              ]}
            />
            <div className="mt-3">
              <ToggleRow
                title="Show my username"
                description="Show your @username next to your name."
                checked={values.show_username}
                onChange={(checked) => void saveSettings("privacy", { show_username: checked })}
              />
            </div>
          </Card>

          <Card title="Leaderboard" description="The weekly leaderboard is opt-in and shows a nickname, never your real name.">
            <Row>
              <div className="flex min-w-0 items-center gap-3">
                <Trophy size={18} className="shrink-0 text-white/50" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    {leaderboardBlocked ? "Removed by a moderator" : leaderboardNickname ? `Taking part as “${leaderboardNickname}”` : "Not taking part"}
                  </p>
                  <p className="mt-0.5 text-xs text-white/50">
                    {leaderboardBlocked
                      ? "You can't rejoin. Contact support if you think this is a mistake."
                      : leaderboardNickname
                        ? "Your weekly points are visible to other learners under this nickname."
                        : "Your points aren't shown to anyone."}
                  </p>
                </div>
              </div>
              {leaderboardBlocked ? null : leaderboardNickname ? (
                <button type="button" className={quietButton} disabled={leaving} onClick={() => void leaveLeaderboard()}>
                  {leaving && <Loader2 size={15} className="animate-spin" />}
                  Leave
                </button>
              ) : (
                <Link href="/leaderboard" className={linkButton}>Join</Link>
              )}
            </Row>
          </Card>
        </div>

        {/* What others see */}
        <aside aria-label="Preview of your public profile">
          <p className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
            <Globe size={12} />
            What other learners see
          </p>
          <div className="rounded-2xl bg-white/[.04] p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-600 text-base font-semibold text-white">
                {profile.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  initialsOf(profile.full_name, user.email)
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{profile.full_name || "Your name"}</p>
                <p className="truncate text-xs text-white/50">
                  {values.show_username && profile.username ? `@${profile.username} · ` : ""}
                  <span className="capitalize">{profile.role}</span>
                </p>
              </div>
            </div>
            {isPublic ? (
              <div className="mt-4 space-y-2 text-xs">
                <p className="text-sm leading-6 text-white/75">{profile.bio || "You haven't written a bio yet."}</p>
                <p className="text-white/50">{[profile.institute, profile.branch].filter(Boolean).join(" · ") || "No institution added"}</p>
                <span className="inline-block rounded-full bg-blue-400/15 px-2.5 py-0.5 font-semibold capitalize text-blue-300">{profile.learning_level}</span>
              </div>
            ) : (
              <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-white/50">
                <Lock size={13} className="mt-0.5 shrink-0" />
                Your bio, institution, field of study and level are hidden.
              </p>
            )}
          </div>
          <p className="mt-2 px-1 text-[11px] leading-5 text-white/40">Your email, phone, age and city are never shown to other learners.</p>
        </aside>
      </div>
    </>
  );
}

/* ----------------------------------------------------------------- data */

const PHRASE = "DELETE MY ACCOUNT";

export function DataSection() {
  const { account } = useAccount();
  const { user, data, billing } = account;
  const total = data.reduce((sum, item) => sum + item.count, 0);
  const held = data.filter((item) => item.count > 0);
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <Card
        title="Download your data"
        description="One file with everything we hold about you: your profile, settings, progress, notes, posts, tutor conversations, payments and security activity."
        aside={
          <a href="/api/account/export" download className={quietButton}>
            <Download size={15} />
            Download (JSON)
          </a>
        }
      >
        {held.length === 0 ? (
          <p className="rounded-xl bg-white/[.03] px-4 py-6 text-sm text-white/55">Besides your profile and settings, there&apos;s nothing stored yet.</p>
        ) : (
          <>
            <ul className="grid gap-2 sm:grid-cols-2">
              {held.map((item) => (
                <li key={item.key} className="flex items-center justify-between gap-4 rounded-xl bg-white/[.03] px-4 py-3 text-sm">
                  <span className="text-white/70">{item.label}</span>
                  <span className="font-semibold tabular-nums">{item.count.toLocaleString("en-US")}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-white/45">{total.toLocaleString("en-US")} records in these categories, plus your profile, settings and activity log. You can download up to five times a day.</p>
          </>
        )}
      </Card>

      <Card title="Agreements" description="What you've agreed to, and where to read it.">
        <ul className="space-y-2">
          <li>
            <Row>
              <div>
                <p className="text-sm font-semibold">Terms and Privacy Policy</p>
                <p className="mt-0.5 text-xs text-white/50">
                  {user.termsAcceptedAt
                    ? `Accepted ${fullDate(user.termsAcceptedAt)}${user.termsVersion ? ` · version of ${user.termsVersion}` : ""}`
                    : `Accepted when you joined on ${fullDate(user.createdAt)}`}
                </p>
              </div>
              <span className="flex gap-4">
                <Link href="/terms" className={linkButton}>Terms</Link>
                <Link href="/privacy" className={linkButton}>Privacy</Link>
              </span>
            </Row>
          </li>
          <li>
            <Row>
              <div>
                <p className="text-sm font-semibold">Cookies</p>
                <p className="mt-0.5 text-xs text-white/50">Only the cookies needed to keep you signed in. No advertising or cross-site tracking.</p>
              </div>
              <Link href="/privacy#cookies" className={linkButton}>Details</Link>
            </Row>
          </li>
          <li>
            <Row>
              <div>
                <p className="text-sm font-semibold">A problem with your data?</p>
                <p className="mt-0.5 text-xs text-white/50">Ask for a correction or raise a complaint with our grievance officer.</p>
              </div>
              <Link href="/grievance" className={linkButton}>Grievances</Link>
            </Row>
          </li>
        </ul>
      </Card>

      <Card
        id="delete-account"
        tone="danger"
        title="Delete your account"
        description="Permanently removes your account and what's stored with it. This can't be undone."
        aside={
          <button type="button" className={dangerButton} onClick={() => setDeleting(true)}>
            <Trash2 size={15} />
            Delete account
          </button>
        }
      >
        <ul className="space-y-2 text-sm leading-6 text-white/70">
          <li>You&apos;re signed out everywhere and can&apos;t sign back in.</li>
          <li>Your profile, settings, progress, notes and tutor conversations are removed.</li>
          <li>Questions and answers you posted in the community may stay, without your name.</li>
          <li>We keep your name, email and sign-up date for 180 days, as Indian law requires, and then delete them.</li>
          {billing.orders.some((order) => order.status === "paid") && <li>Payment records are kept for tax and accounting, without your name attached.</li>}
          <li>Just need a break? Sign out instead. Your progress will be waiting.</li>
        </ul>
      </Card>

      {deleting && <DeleteDialog onClose={() => setDeleting(false)} />}
    </>
  );
}

function DeleteDialog({ onClose }: { onClose: () => void }) {
  const { account } = useAccount();
  const { user } = account;
  const [text, setText] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const ready = text === PHRASE && (!user.hasPassword || password.length > 0);

  async function remove() {
    setBusy(true);
    setProblem("");
    try {
      await callApi("/api/account/delete", "DELETE", { confirmation: text, password });
      await createSupabaseBrowserClient().auth.signOut({ scope: "local" }).catch(() => undefined);
      window.location.replace("/?account_deleted=1");
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Unable to delete your account.");
      setBusy(false);
    }
  }

  return (
    <Dialog title="Delete your account for good?" onClose={onClose} busy={busy}>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (ready) void remove(); }}>
        <p className="text-sm leading-6 text-white/60">
          This deletes <strong className="text-white">{user.email}</strong> and everything stored with it. You may want to{" "}
          <a href="/api/account/export" download className="font-semibold text-blue-300 hover:text-blue-200">download your data</a> first.
        </p>
        {user.hasPassword && (
          <Field label="Your password">
            {(props) => <input {...props} type="password" className={inputClass} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" maxLength={72} />}
          </Field>
        )}
        <Field label={`Type ${PHRASE} to confirm`}>
          {(props) => <input {...props} className={`${inputClass} font-mono`} value={text} onChange={(event) => setText(event.target.value)} autoComplete="off" spellCheck={false} placeholder={PHRASE} />}
        </Field>
        {problem && <p role="alert" className="rounded-xl bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{problem}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={quietButton} disabled={busy} onClick={onClose}>Keep my account</button>
          <button type="submit" className={dangerButton} disabled={busy || !ready}>
            {busy && <Loader2 size={15} className="animate-spin" />}
            {busy ? "Deleting…" : "Delete forever"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

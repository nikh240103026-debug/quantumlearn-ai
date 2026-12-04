"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { card, PlainPage, primary, Problem, secondary } from "@/components/ui/Plain";
import { callApi, useApi } from "@/components/ui/useApi";

type Session = { email: string; organization: string; connected: boolean; otherAccount: boolean; target: string; canSendScore: boolean };

export default function LtiPage() {
  const { id } = useParams<{ id: string }>();
  const { data, problem, busy, change } = useApi<Session>(`/api/lti/session?id=${id}`);
  const [agree, setAgree] = useState(false);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [sending, setSending] = useState(false);

  async function sendScore() {
    setSending(true);
    setNotice("");
    setFailure("");
    try {
      const { percent } = await callApi<{ percent: number }>("/api/lti/score", "POST", { id });
      setNotice(`Sent ${percent}% to your college.`);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Unable to send the score.");
    } finally {
      setSending(false);
    }
  }

  return (
    <PlainPage title={data?.organization ?? "From your college"}>
      <Problem>{failure || problem}</Problem>
      {notice && <p role="status" className="rounded-xl bg-blue-500/15 p-4 text-sm text-blue-100">{notice}</p>}
      {!data && !problem && <p className="text-sm text-white/65">Loading…</p>}
      {!data && problem && (
        <section className={card}>
          <p className="text-sm leading-6 text-white/75">If you aren&apos;t signed in, sign in or create an account in a new tab, then come back and reload this page.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a href="/login" target="_blank" rel="noopener" className={primary}>Sign in</a>
            <button type="button" className={secondary} onClick={() => window.location.reload()}>Reload</button>
          </div>
        </section>
      )}
      {data?.otherAccount && (
        <p className={`${card} text-sm leading-6`}>
          Your college account is connected to a different QuantumLearn account than {data.email}. Sign in with that one, or{" "}
          <Link href="/support" className="text-blue-300">ask support</Link>.
        </p>
      )}
      {data && !data.connected && !data.otherAccount && (
        <form
          className={card}
          onSubmit={(event) => {
            event.preventDefault();
            void change("/api/lti/session", "POST", { id, agree });
          }}
        >
          <h2 className="text-lg font-semibold">Connect {data.email}</h2>
          <label className="mt-4 flex items-start gap-3 text-sm leading-6 text-white/75">
            <input type="checkbox" className="mt-1.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} required />
            {data.organization} can see my name, email, when I last studied, and my lesson, quiz, assessment and certificate totals. I can leave at any time.
          </label>
          <button className={`${primary} mt-4`} disabled={busy}>Connect</button>
        </form>
      )}
      {data?.connected && (
        <section className={card}>
          <div className="flex flex-wrap gap-3">
            <Link href={data.target} className={primary}>Open</Link>
            {data.canSendScore && <button type="button" className={secondary} disabled={sending} onClick={() => void sendScore()}>Send my score</button>}
          </div>
          {data.canSendScore && <p className="mt-4 text-sm leading-6 text-white/70">Finish it first, then come back here to send your score.</p>}
        </section>
      )}
    </PlainPage>
  );
}

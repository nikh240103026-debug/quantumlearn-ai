"use client";

import { useState } from "react";
import Link from "next/link";

import { card, Empty, input, PlainPage, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";

type Data = { organizations: { id: string; name: string; role: string; licensed: boolean; license_until: string | null }[] };

export default function OrganizationPage() {
  const { data, problem, busy, change } = useApi<Data>("/api/organizations");
  const [code, setCode] = useState("");
  const [agree, setAgree] = useState(false);

  return (
    <PlainPage title="Your college" intro="Join your college or company if it uses QuantumLearn AI.">
      <Problem>{problem}</Problem>
      {data?.organizations.map((group) => (
        <section key={group.id} className={`${card} flex flex-wrap items-center justify-between gap-4`}>
          <div>
            <h2 className="text-lg font-semibold">{group.name}</h2>
            <p className="mt-1 text-sm text-white/70">
              {group.role === "manager" ? "You manage this" : "You're a member"}
              {group.licensed && ` · Plus until ${new Date(group.license_until!).toLocaleDateString()}`}
            </p>
          </div>
          <div className="flex gap-3">
            {group.role === "manager" && <Link href={`/organization/${group.id}`} className={primary}>Open dashboard</Link>}
            <button type="button" className={secondary} disabled={busy} onClick={() => window.confirm(`Leave ${group.name}?`) && void change(`/api/organizations/${group.id}`, "DELETE")}>Leave</button>
          </div>
        </section>
      ))}
      {data?.organizations.length === 0 && <Empty>You haven&apos;t joined one.</Empty>}
      <form
        className={card}
        onSubmit={async (event) => {
          event.preventDefault();
          if (await change("/api/organizations", "POST", { code, agree })) {
            setCode("");
            setAgree(false);
          }
        }}
      >
        <label htmlFor="org-code" className="text-sm font-semibold">Join with a code</label>
        <input id="org-code" className={`${input} mt-3`} value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} required />
        <label className="mt-4 flex items-start gap-3 text-sm leading-6 text-white/75">
          <input type="checkbox" className="mt-1.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} required />
          Its managers can see my name, email, when I last studied, and my lesson, quiz, assessment and certificate totals. I can leave at any time.
        </label>
        <button className={`${primary} mt-4`} disabled={busy}>Join</button>
      </form>
      <p className="text-sm text-white/65">
        No code? <Link href="/teachers#request" className="font-semibold text-blue-300 hover:text-blue-200">Teachers can ask for access for their college</Link>.
      </p>
    </PlainPage>
  );
}

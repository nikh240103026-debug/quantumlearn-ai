"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";

import { card, Empty, input, PlainPage, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";

type Member = {
  user_id: string;
  role: string;
  full_name: string;
  email: string;
  last_active: string | null;
  lessons: number;
  quiz_percent: number | null;
  tests_passed: number;
  certificates: number;
};
type Report = { name: string; join_code: string; seats: number; license_until: string | null; members: Member[] };

const WEEK = 7 * 24 * 3600 * 1000;

export default function OrganizationDashboard() {
  const { id } = useParams<{ id: string }>();
  const url = `/api/organizations/${id}`;
  const { data, problem, busy, change } = useApi<Report>(url);
  const [search, setSearch] = useState("");
  const [now] = useState(() => Date.now());

  const students = useMemo(() => data?.members.filter((m) => m.role === "student") ?? [], [data]);
  const shown = students.filter((m) => `${m.full_name} ${m.email}`.toLowerCase().includes(search.trim().toLowerCase()));
  const sum = (key: "lessons" | "tests_passed" | "certificates") => students.reduce((total, m) => total + Number(m[key]), 0);

  if (!data) {
    return <PlainPage title="Dashboard">{problem ? <Problem>{problem}</Problem> : <p className="text-sm text-white/65">Loading…</p>}</PlainPage>;
  }

  const stats = [
    ["Places used", `${students.length} of ${data.seats}`],
    ["Active this week", students.filter((m) => m.last_active && now - Date.parse(m.last_active) < WEEK).length],
    ["Lessons completed", sum("lessons")],
    ["Assessments passed", sum("tests_passed")],
    ["Certificates", sum("certificates")],
  ];

  return (
    <PlainPage
      title={data.name}
      intro={
        <>
          Students join with the code <strong className="font-mono text-white">{data.join_code}</strong> on the Your college page.
          {data.license_until && ` Plus until ${new Date(data.license_until).toLocaleDateString()}.`}
        </>
      }
    >
      <Problem>{problem}</Problem>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {stats.map(([name, value]) => (
          <div key={name} className="flex flex-col-reverse rounded-2xl bg-white/[.04] p-5">
            <dt className="text-sm text-white/65">{name}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input aria-label="Find a student" className={input} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a student" />
        <a href={`${url}?format=csv`} className={`${secondary} shrink-0`}>Download CSV</a>
      </div>
      {shown.length === 0 ? (
        <Empty>No students found.</Empty>
      ) : (
        <ul className="space-y-3">
          {shown.map((m) => (
            <li key={m.user_id} className={card}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{m.full_name}</p>
                  <p className="break-all text-sm text-white/65">{m.email}</p>
                </div>
                <button type="button" className={secondary} disabled={busy} onClick={() => window.confirm(`Remove ${m.full_name}?`) && void change(`${url}?user=${m.user_id}`, "DELETE")}>Remove</button>
              </div>
              <p className="mt-3 text-sm text-white/75">
                {m.lessons} lessons · quizzes {m.quiz_percent === null ? "not taken" : `${m.quiz_percent}%`} · {m.tests_passed} assessments passed · {m.certificates} certificates · last active {m.last_active ?? "never"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </PlainPage>
  );
}

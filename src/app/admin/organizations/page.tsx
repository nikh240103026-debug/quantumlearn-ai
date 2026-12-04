"use client";

import { useState, type FormEvent } from "react";

import { AdminPage } from "@/components/admin/AdminUI";
import { card, Empty, input, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";

type Data = {
  organizations: { id: string; name: string; join_code: string; seats: number; license_until: string | null; members: number }[];
  platforms: { id: string; organization_id: string; name: string; issuer: string; client_id: string; deployment_id: string }[];
};

const URL = "/api/admin/organizations";

export default function AdminOrganizationsPage() {
  const { data, problem, busy, change } = useApi<Data>(URL);
  const [creating, setCreating] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>, url: string, method: string, extra: Record<string, string> = {}) {
    event.preventDefault();
    const form = event.currentTarget;
    if (await change(url, method, { ...Object.fromEntries(new FormData(form)), ...extra })) {
      form.reset();
      setCreating((value) => value + 1);
    }
  }

  return (
    <AdminPage title="Colleges" description="Organizations, their managers, places, and LMS connections.">
      <div className="space-y-6 text-white">
        <Problem>{problem}</Problem>
        <form key={`new-${creating}`} className={`${card} grid gap-3 sm:grid-cols-4`} onSubmit={(e) => void submit(e, URL, "POST")}>
          <input name="name" aria-label="Organization name" className={input} placeholder="Name" maxLength={120} required />
          <input name="seats" aria-label="Places" type="number" min={1} className={input} placeholder="Places" required />
          <input name="licenseUntil" aria-label="Plus until (optional)" type="date" className={`${input} [color-scheme:dark]`} />
          <button className={primary} disabled={busy}>Add</button>
        </form>
        {data?.organizations.length === 0 && <Empty>No organizations yet.</Empty>}
        {data?.organizations.map((group) => (
          <section key={group.id} className={card}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{group.name}</h2>
                <p className="mt-1 text-sm text-white/70">Code <span className="font-mono">{group.join_code}</span> · {group.members} members</p>
              </div>
              <button type="button" className={secondary} disabled={busy} onClick={() => window.confirm(`Delete ${group.name}? Members lose its access. Their own progress is kept.`) && void change(`${URL}?id=${group.id}`, "DELETE")}>Delete</button>
            </div>
            <form className="mt-4 grid gap-3 sm:grid-cols-3" onSubmit={(e) => void submit(e, URL, "PATCH", { id: group.id })} key={`${group.seats}-${group.license_until}`}>
              <input name="seats" aria-label={`Places for ${group.name}`} type="number" min={1} defaultValue={group.seats} className={input} required />
              <input name="licenseUntil" aria-label={`Plus until for ${group.name}`} type="date" defaultValue={group.license_until?.slice(0, 10) ?? ""} className={`${input} [color-scheme:dark]`} />
              <button className={secondary} disabled={busy}>Save</button>
            </form>
            <form className="mt-3 grid gap-3 sm:grid-cols-[2fr_1fr]" onSubmit={(e) => void submit(e, URL, "PATCH", { id: group.id })}>
              <input name="managerEmail" aria-label={`Manager email for ${group.name}`} type="email" className={input} placeholder="Manager's account email" required />
              <button className={secondary} disabled={busy}>Make manager</button>
            </form>
          </section>
        ))}
      </div>
    </AdminPage>
  );
}

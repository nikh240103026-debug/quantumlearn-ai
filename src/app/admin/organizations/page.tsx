"use client";

import { useState, type FormEvent } from "react";

import { AdminPage, useAdminFeedback } from "@/components/admin/AdminUI";
import { card, Empty, input, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";
import { site } from "@/lib/site";

type Data = {
  organizations: { id: string; name: string; join_code: string; seats: number; license_until: string | null; members: number }[];
  platforms: { id: string; organization_id: string; name: string; issuer: string; client_id: string; deployment_id: string }[];
};

const URL = "/api/admin/organizations";
const LTI_FIELDS = [
  ["name", "Name, such as Moodle"],
  ["issuer", "Issuer (platform ID)"],
  ["clientId", "Client ID"],
  ["deploymentId", "Deployment ID"],
  ["authUrl", "Login (authentication request) URL"],
  ["tokenUrl", "Access token URL"],
  ["jwksUrl", "Public keyset URL"],
] as const;

export default function AdminOrganizationsPage() {
  const { data, problem, busy, change } = useApi<Data>(URL);
  const { confirm } = useAdminFeedback();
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
              <button type="button" className={secondary} disabled={busy} onClick={async () => { if (await confirm({ title: `Delete ${group.name}?`, message: "Members lose its access. Their own progress is kept.", confirmLabel: "Delete college", tone: "danger", requireText: group.name })) void change(`${URL}?id=${group.id}`, "DELETE"); }}>Delete</button>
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
            <ul className="mt-3 space-y-2">
              {data.platforms.filter((p) => p.organization_id === group.id).map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/[.04] px-4 py-3 text-sm">
                  <span className="break-all">{p.name} · {p.issuer} · {p.client_id}</span>
                  <button type="button" className={secondary} disabled={busy} onClick={async () => { if (await confirm({ title: `Disconnect ${p.name}?`, message: "Launches from this LMS stop working until it is connected again.", confirmLabel: "Disconnect", tone: "danger" })) void change(`/api/admin/lti?id=${p.id}`, "DELETE"); }}>Disconnect</button>
                </li>
              ))}
            </ul>
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-white/75">Connect an LMS (LTI 1.3)</summary>
              <dl className="mt-3 space-y-1 break-all text-white/75">
                {[
                  ["Login URL", `${site.url}/api/lti/login`],
                  ["Redirect URL", `${site.url}/api/lti/launch`],
                  ["Keyset URL", `${site.url}/api/lti/jwks`],
                  ["Tool URL", `${site.url}/learn/LESSON or ${site.url}/practice/assessment/ASSESSMENT`],
                ].map(([name, value]) => <div key={name}><dt className="inline text-white/65">{name}: </dt><dd className="inline">{value}</dd></div>)}
              </dl>
              <p className="mt-2 text-white/70">Set it to open in a new window. It doesn&apos;t work inside a frame.</p>
              <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => void submit(e, "/api/admin/lti", "POST", { organizationId: group.id })}>
                {LTI_FIELDS.map(([name, text]) => <input key={name} name={name} aria-label={text} className={input} placeholder={text} required />)}
                <button className={primary} disabled={busy}>Connect</button>
              </form>
            </details>
          </section>
        ))}
      </div>
    </AdminPage>
  );
}

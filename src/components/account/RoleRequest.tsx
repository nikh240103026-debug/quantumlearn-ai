"use client";

import { useState } from "react";

import { input, primary, Problem } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";
import { DESIGNATIONS, MAX_DESIGNATION, OTHER, ROLE_NAMES } from "@/lib/designations";

type Data = {
  role: string;
  request: { designation: string; status: "pending" | "approved" | "declined" } | null;
};

/** Tap what you are and ask for it. An admin approves it. */
export function RoleRequest() {
  const { data, problem, busy, change } = useApi<Data>("/api/account/role-request");
  const [choice, setChoice] = useState("");
  const [other, setOther] = useState("");
  const [organisation, setOrganisation] = useState("");

  if (!data) return problem ? <Problem>{problem}</Problem> : <p className="text-sm text-white/60">Loading…</p>;

  const { request, role } = data;
  return (
    <div className="space-y-4">
      <p className="text-sm text-white/70">
        Your account type is <strong className="text-white">{ROLE_NAMES[role] ?? "Student"}</strong>.
      </p>
      {request && (
        <p role="status" className={`rounded-xl p-4 text-sm ${request.status === "pending" ? "bg-blue-400/10 text-blue-100" : request.status === "approved" ? "bg-emerald-400/10 text-emerald-100" : "bg-amber-400/10 text-amber-100"}`}>
          {request.status === "pending" && `You asked to be: ${request.designation}. We'll tell you here when it's answered. To change it, choose again.`}
          {request.status === "approved" && `Approved: ${request.designation}.`}
          {request.status === "declined" && `Not approved: ${request.designation}. You can ask again, or write to us in Support.`}
        </p>
      )}
      {role !== "admin" && (
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await change("/api/account/role-request", "POST", { designation: choice, other, organisation })) setChoice("");
          }}
        >
          <fieldset>
            <legend className="text-sm font-semibold">I am a…</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {[...DESIGNATIONS, OTHER].map((name) => (
                <label
                  key={name}
                  className={`cursor-pointer rounded-full px-4 py-2 text-sm font-medium transition focus-within:ring-2 focus-within:ring-blue-400 ${choice === name ? "bg-blue-600 text-white" : "bg-white/[.07] text-white/80 hover:bg-white/[.13]"}`}
                >
                  <input type="radio" name="designation" value={name} checked={choice === name} onChange={() => setChoice(name)} className="sr-only" />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>
          {choice && (
            <>
              {choice === OTHER && (
                <input aria-label="What are you?" className={input} value={other} onChange={(e) => setOther(e.target.value)} placeholder="What are you? For example: lab instructor" maxLength={MAX_DESIGNATION} required />
              )}
              <input aria-label="College or company (optional)" className={input} value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder="College or company (optional, helps us approve it)" maxLength={160} />
              <button className={primary} disabled={busy}>{busy ? "Sending…" : "Send request"}</button>
            </>
          )}
        </form>
      )}
      <Problem>{problem}</Problem>
    </div>
  );
}

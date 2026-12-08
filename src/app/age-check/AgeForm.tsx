"use client";

import { useState } from "react";

import { card, input, primary, Problem } from "@/components/ui/Plain";
import { callApi } from "@/components/ui/useApi";
import { afterSignInPath } from "@/lib/return-to";

export function AgeForm({ next = null }: { next?: string | null }) {
  const [age, setAge] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  return (
    <form
      className={`${card} max-w-lg space-y-4`}
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setProblem("");
        try {
          await callApi("/api/age", "POST", { age: Number(age) });
          window.location.assign(afterSignInPath(next));
        } catch (error) {
          setProblem(error instanceof Error ? error.message : "Something went wrong.");
          setBusy(false);
        }
      }}
    >
      <label htmlFor="age" className="text-sm font-semibold">How old are you?</label>
      <input id="age" type="number" min={1} max={120} className={input} value={age} onChange={(e) => setAge(e.target.value)} required />
      <Problem>{problem}</Problem>
      <button className={primary} disabled={busy}>Continue</button>
    </form>
  );
}

"use client";

import { useState } from "react";

import { card, input, PlainPage, primary, Problem } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";

export default function InvitePage() {
  const { data, problem } = useApi<{ link: string; joined: number }>("/api/invite");
  const [copied, setCopied] = useState(false);

  return (
    <PlainPage title="Invite friends" intro="Share your link. There's no reward, just company.">
      <Problem>{problem}</Problem>
      {data && (
        <>
          <section className={`${card} flex flex-col gap-3 sm:flex-row`}>
            <input aria-label="Your invitation link" className={input} readOnly value={data.link} onFocus={(event) => event.target.select()} />
            <button
              type="button"
              className={primary}
              onClick={() =>
                navigator.clipboard.writeText(data.link).then(
                  () => setCopied(true),
                  () => setCopied(false),
                )
              }
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </section>
          <p className="text-sm text-white/75">{data.joined === 1 ? "1 person has" : `${data.joined} people have`} joined with your link.</p>
        </>
      )}
    </PlainPage>
  );
}

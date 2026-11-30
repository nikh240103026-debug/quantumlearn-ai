"use client";

import { useState } from "react";
import Link from "next/link";

import { callApi } from "@/components/ui/useApi";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

type Card = { front: string; back: string };

const button = "rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50";

export function SuggestFlashcards({ slug }: { slug: string }) {
  const [cards, setCards] = useState<Card[]>([]);
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [saved, setSaved] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem("");
    try {
      await work();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const chosen = cards.filter((_, index) => !skipped.has(index));

  return (
    <section className="mt-8 max-w-5xl rounded-2xl bg-white p-6 sm:p-8">
      <h2 className="text-lg font-bold text-[#111318]">Flashcards from this lesson</h2>
      {saved > 0 ? (
        <p role="status" className="mt-3 text-sm text-[#111318]/80">
          {saved} added. <Link href="/flashcards" className="font-semibold text-blue-700 underline">Review them</Link>
        </p>
      ) : cards.length === 0 ? (
        <>
          <p className="mt-2 text-sm leading-6 text-[#111318]/75">AI suggests cards and you choose which to keep.</p>
          <button type="button" className={`${button} mt-4`} disabled={busy} onClick={() => void run(async () => {
            setCards((await callApi<{ cards: Card[] }>("/api/flashcards/suggest", "POST", { slug })).cards);
            setSkipped(new Set());
          })}>{busy ? "Making cards…" : "Suggest cards"}</button>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-[#111318]/75">Written by AI. Untick anything wrong or not useful.</p>
          <ul className="mt-4 space-y-2">
            {cards.map((card, index) => (
              <li key={index}>
                <label className="flex cursor-pointer gap-3 rounded-xl bg-[#f5f5f3] p-4 text-sm leading-6 text-[#111318]">
                  <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-blue-600" checked={!skipped.has(index)} onChange={() => setSkipped((current) => {
                    const next = new Set(current);
                    if (!next.delete(index)) next.add(index);
                    return next;
                  })} />
                  <span><strong className="block">{card.front}</strong>{card.back}</span>
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className={`${button} mt-4`} disabled={busy || !chosen.length} onClick={() => void run(async () => {
            const { error } = await createSupabaseBrowserClient().from("flashcards").insert(chosen);
            if (error) throw new Error("The flashcards couldn't be saved.");
            setSaved(chosen.length);
          })}>Add {chosen.length} {chosen.length === 1 ? "card" : "cards"}</button>
        </>
      )}
      {problem && <p role="alert" className="mt-3 text-sm text-red-700">{problem}</p>}
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

import { card, Empty, input, primary, Problem, secondary } from "@/components/ui/Plain";
import { nextReview, type Grade } from "@/lib/flashcards";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

type Card = { id: string; front: string; back: string; interval_days: number; due_at: string };

const MAX_CARDS = 1000;

export function FlashcardsClient() {
  const [cards, setCards] = useState<Card[] | null>(null);
  // When "due" was last worked out; refreshed after each answer.
  const [now, setNow] = useState(0);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");

  useEffect(() => {
    let active = true;
    createSupabaseBrowserClient()
      .from("flashcards")
      .select("id, front, back, interval_days, due_at")
      .order("due_at")
      .limit(MAX_CARDS)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setProblem("Your flashcards couldn't be loaded. Please try again later.");
        else {
          setCards(data);
          setNow(Date.now());
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function run(work: () => PromiseLike<{ error: unknown }>, after: () => void) {
    setBusy(true);
    setProblem("");
    const { error } = await work();
    setBusy(false);
    if (error) {
      console.error("[FLASHCARDS]", error);
      setProblem("That couldn't be saved. Please try again.");
      return;
    }
    setNow(Date.now());
    after();
  }

  if (!cards) return problem ? <Problem>{problem}</Problem> : <p className="text-sm text-white/60">Loading…</p>;

  const table = () => createSupabaseBrowserClient().from("flashcards");
  const due = cards.filter((item) => Date.parse(item.due_at) <= now);
  const current = due[0];

  function grade(item: Card, value: Grade) {
    const next = nextReview(item.interval_days, value);
    void run(
      () => table().update(next).eq("id", item.id),
      () => {
        setShown(false);
        setCards((list) => list!.map((c) => (c.id === item.id ? { ...c, ...next } : c)));
      },
    );
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    let created: Card | null = null;
    await run(
      async () => {
        const result = await table()
          .insert({ front: front.trim(), back: back.trim() })
          .select("id, front, back, interval_days, due_at")
          .single();
        created = result.data;
        return result;
      },
      () => {
        if (created) setCards((list) => [...list!, created!]);
        // The new card is due from the server's clock.
        setNow(Date.now() + 1000);
        setFront("");
        setBack("");
      },
    );
  }

  return (
    <>
      <Problem>{problem}</Problem>

      {current ? (
        <section className={card} aria-live="polite">
          <p className="text-xs text-white/60">{due.length} to review</p>
          <p className="mt-4 whitespace-pre-wrap break-words text-xl font-semibold">{current.front}</p>
          {shown ? (
            <>
              <p className="mt-5 whitespace-pre-wrap break-words rounded-xl bg-white/[.05] p-5 text-base leading-7 text-white/85">{current.back}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button type="button" className={secondary} disabled={busy} onClick={() => grade(current, "again")}>Forgot</button>
                <button type="button" className={primary} disabled={busy} onClick={() => grade(current, "good")}>Remembered</button>
                <button type="button" className={secondary} disabled={busy} onClick={() => grade(current, "easy")}>Easy</button>
              </div>
            </>
          ) : (
            <button type="button" className={`${primary} mt-5`} onClick={() => setShown(true)}>Show answer</button>
          )}
        </section>
      ) : (
        <Empty>{cards.length ? "Nothing to review right now." : "Add your first card below."}</Empty>
      )}

      <form onSubmit={(event) => void add(event)} className={`${card} space-y-3`}>
        <h2 className="text-sm font-semibold">New card</h2>
        <input aria-label="Question" className={input} value={front} onChange={(e) => setFront(e.target.value)} placeholder="Question" maxLength={500} required />
        <textarea aria-label="Answer" className={`${input} min-h-20`} value={back} onChange={(e) => setBack(e.target.value)} placeholder="Answer" maxLength={2000} required />
        <button className={primary} disabled={busy || !front.trim() || !back.trim() || cards.length >= MAX_CARDS}>Add card</button>
      </form>

      {cards.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold">All cards ({cards.length})</h2>
          <ul className="space-y-2">
            {cards.map((item) => (
              <li key={item.id} className="flex items-center gap-3 rounded-xl bg-white/[.04] px-4 py-3 text-sm">
                <span className="min-w-0 flex-1 truncate">{item.front}</span>
                <button
                  type="button"
                  aria-label={`Delete ${item.front}`}
                  disabled={busy}
                  className="rounded-md p-1.5 text-white/60 hover:bg-white/10"
                  onClick={() =>
                    window.confirm("Delete this card?") &&
                    void run(
                      () => table().delete().eq("id", item.id),
                      () => {
                        if (item.id === current?.id) setShown(false);
                        setCards((list) => list!.filter((c) => c.id !== item.id));
                      },
                    )
                  }
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

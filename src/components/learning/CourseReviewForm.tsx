"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";

export function CourseReviewForm({
  courseId,
  initial,
}: {
  courseId: string;
  initial: { rating: number; comment: string; hidden: boolean } | null;
}) {
  const router = useRouter();
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");

  async function send(method: "PUT" | "DELETE") {
    setBusy(true);
    setFailure("");
    setMessage("");

    try {
      const response = await fetch(`/api/courses/${courseId}/review`, {
        method,
        ...(method === "PUT" && {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rating, comment }),
        }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error);
      }

      if (method === "DELETE") {
        setRating(0);
        setComment("");
      }
      setMessage(method === "PUT" ? "Review saved." : "Review deleted.");
      router.refresh();
    } catch (error) {
      setFailure((error instanceof Error && error.message) || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!rating) {
      setFailure("Choose a rating from 1 to 5.");
      return;
    }
    void send("PUT");
  }

  return (
    <form onSubmit={submit} className="rounded-2xl bg-white/[.05] p-6">
      <fieldset>
        <legend className="text-sm font-semibold">{initial ? "Your review" : "Rate this course"}</legend>
        {initial?.hidden && (
          <p className="mt-2 text-xs text-amber-200">A moderator has hidden this review from other learners.</p>
        )}
        <div className="mt-3 flex gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className="cursor-pointer rounded-lg p-1.5 transition has-[:focus-visible]:bg-white/20">
              <input
                type="radio"
                name="rating"
                value={value}
                checked={rating === value}
                onChange={() => setRating(value)}
                className="sr-only"
              />
              <span className="sr-only">{value === 1 ? "1 star" : `${value} stars`}</span>
              <Star
                size={24}
                aria-hidden="true"
                strokeWidth={0}
                className={value <= rating ? "fill-amber-300" : "fill-white/20"}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <textarea
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        maxLength={1000}
        aria-label="Review comment"
        placeholder="What helped, and what could be better? (optional)"
        className="mt-4 min-h-24 w-full resize-y rounded-xl bg-white/[.06] p-4 text-sm leading-6 text-white outline-none transition placeholder:text-white/40 focus:bg-white/[.1]"
      />
      <p className="mt-1 text-xs text-white/45">Your name is shown with your review.</p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold transition hover:bg-blue-500 disabled:opacity-50"
        >
          {busy ? "Saving…" : initial ? "Update review" : "Post review"}
        </button>
        {initial && !initial.hidden && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Delete your review?")) void send("DELETE");
            }}
            className="rounded-lg bg-white/[.06] px-5 py-2.5 text-sm text-white/65 transition hover:bg-white/[.12] disabled:opacity-50"
          >
            Delete
          </button>
        )}
      </div>

      {failure && <p role="alert" className="mt-3 text-sm text-red-200">{failure}</p>}
      {message && <p role="status" className="mt-3 text-sm text-emerald-200">{message}</p>}
    </form>
  );
}

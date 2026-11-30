"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function EnrollButton({ courseId, enrolled }: { courseId: string; enrolled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function toggle() {
    if (enrolled && !window.confirm("Leave this course? Your progress is kept.")) return;

    setBusy(true);
    setFailure("");

    try {
      const response = await fetch(`/api/courses/${courseId}/enrollment`, {
        method: enrolled ? "DELETE" : "POST",
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error);
      }

      router.refresh();
    } catch (error) {
      setFailure((error instanceof Error && error.message) || "Unable to update your enrollment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        className={`rounded-lg px-5 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
          enrolled
            ? "bg-white/[.06] text-white/60 hover:bg-white/[.12] hover:text-white"
            : "bg-blue-600 text-white hover:bg-blue-500"
        }`}
      >
        {busy ? "Saving…" : enrolled ? "Leave course" : "Enroll for free"}
      </button>
      {failure && <p role="alert" className="mt-2 text-xs text-red-200">{failure}</p>}
    </div>
  );
}

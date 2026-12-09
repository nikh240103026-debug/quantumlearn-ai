"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";

import { apiRequest } from "@/components/admin/AdminUI";

export function ReviewVisibilityButton({ id, hidden }: { id: string; hidden: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function toggle() {
    setBusy(true);
    setFailure("");
    try {
      await apiRequest("/api/admin/reviews", {
        method: "PATCH",
        body: JSON.stringify({ id, hidden: !hidden }),
      });
      router.refresh();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Unable to update the review.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-lg bg-white/[.06] px-3 py-2 text-xs text-white/75 transition hover:bg-white/[.12] disabled:opacity-40"
      >
        {hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        {hidden ? "Show" : "Hide"}
      </button>
      {failure && <p role="alert" className="mt-2 text-xs text-red-200">{failure}</p>}
    </div>
  );
}

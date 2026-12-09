"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";

import { Button, apiRequest, useAdminFeedback } from "@/components/admin/AdminUI";

export function ReviewVisibilityButton({ id, hidden }: { id: string; hidden: boolean }) {
  const router = useRouter();
  const { toast } = useAdminFeedback();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    try {
      await apiRequest("/api/admin/reviews", {
        method: "PATCH",
        body: JSON.stringify({ id, hidden: !hidden }),
      });
      toast(hidden ? "Review is visible again." : "Review hidden from learners.");
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Unable to update the review.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shrink-0">
      <Button size="sm" variant={hidden ? "default" : "ghost"} loading={busy} onClick={() => void toggle()}>
        {!busy && (hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />)}
        {hidden ? "Show" : "Hide"}
      </Button>
    </div>
  );
}

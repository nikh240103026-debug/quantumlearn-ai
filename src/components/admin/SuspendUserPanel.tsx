"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, RotateCcw } from "lucide-react";

import { Badge, Button, Field, Section, apiRequest, textareaClass, useAdminFeedback } from "@/components/admin/AdminUI";

/*
 * Suspend or restore an account. Suspending bans sign-in and ends every
 * open session; data and posts are kept. The server refuses to suspend
 * yourself or an admin; `blockedReason` shows that rule up front.
 */
export function SuspendUserPanel({
  userId,
  userName,
  suspended,
  blockedReason,
}: {
  userId: string;
  userName: string;
  suspended: boolean;
  // Why this account can't be suspended (own account, admin), if so.
  blockedReason: string | null;
}) {
  const router = useRouter();
  const { toast, confirm } = useAdminFeedback();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    const ok = await confirm(
      suspended
        ? {
            title: `Restore ${userName}?`,
            message: "They will be able to sign in again straight away.",
            confirmLabel: "Restore access",
          }
        : {
            title: `Suspend ${userName}?`,
            message: "They are signed out on every device and can't sign in until you restore them. Their data and posts are kept.",
            confirmLabel: "Suspend",
            tone: "danger",
          },
    );
    if (!ok) return;

    setBusy(true);
    try {
      const result = await apiRequest<{ warning: string | null; changed?: boolean }>(
        `/api/admin/users/${userId}/suspension`,
        { method: "POST", body: JSON.stringify({ suspended: !suspended, reason: reason.trim() }) },
      );
      setReason("");
      if (result.warning) toast(result.warning, "info");
      else if (result.changed === false) toast(suspended ? "This account was already restored." : "This account was already suspended.", "info");
      else toast(suspended ? "Access restored." : "Account suspended.");
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Unable to update the account.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Account access"
      description={
        suspended
          ? "This account is suspended. They can't sign in. Their data and posts are kept."
          : "Suspending signs this user out everywhere and stops them signing in. Their data and posts are kept."
      }
      actions={suspended ? <Badge tone="danger">Suspended</Badge> : <Badge tone="success">Active</Badge>}
      className={suspended ? "!bg-red-500/[.07]" : ""}
    >
      {!suspended && blockedReason ? (
        <p className="rounded-xl bg-white/[.04] px-4 py-3 text-sm text-white/50">{blockedReason}</p>
      ) : suspended ? (
        <Button onClick={submit} loading={busy}>
          {!busy && <RotateCcw className="h-3.5 w-3.5" />}
          Restore access
        </Button>
      ) : (
        <div className="space-y-3">
          <Field label="Reason" required hint="Only admins see this. It is saved in the audit log.">
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              placeholder="For example: repeated spam in the community"
              className={`${textareaClass} !min-h-20`}
            />
          </Field>
          <Button variant="danger" onClick={submit} loading={busy} disabled={!reason.trim()}>
            {!busy && <Ban className="h-3.5 w-3.5" />}
            Suspend user
          </Button>
        </div>
      )}
    </Section>
  );
}

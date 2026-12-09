"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck } from "lucide-react";

import { Button, Field, Section, Select, apiRequest, humanize, useAdminFeedback } from "@/components/admin/AdminUI";
import { ROLE_HELP, USER_ROLES, isUserRole, type UserRole } from "@/components/admin/users/types";

function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-white/[.04] px-4 py-3 text-sm leading-6 text-white/50">{children}</p>;
}

export function RoleCard({
  userId,
  userName,
  role,
  isSelf,
  isOnlyAdmin,
  suspended,
}: {
  userId: string;
  userName: string;
  role: string;
  isSelf: boolean;
  isOnlyAdmin: boolean;
  suspended: boolean;
}) {
  const router = useRouter();
  const { toast, confirm } = useAdminFeedback();
  const [draft, setDraft] = useState<string>(role);
  const [busy, setBusy] = useState(false);

  // Same rules the API enforces, shown before the admin tries.
  const blocked = isSelf
    ? "You can't change your own role. Ask another admin to do it."
    : isOnlyAdmin
      ? "This is the only admin. Make someone else an admin first."
      : null;
  const promotingSuspended = draft === "admin" && suspended;

  async function save() {
    if (!isUserRole(draft) || draft === role) return;
    const next: UserRole = draft;
    const granting = next === "admin";
    const removing = role === "admin";

    const ok = await confirm({
      title: granting ? `Make ${userName} an admin?` : `Change ${userName}'s role to ${humanize(next)}?`,
      message: granting
        ? "Admins can see every user's data, change content, suspend accounts and give admin access to others."
        : removing
          ? "They lose access to the admin console straight away."
          : ROLE_HELP[next],
      confirmLabel: granting ? "Make admin" : "Change role",
      tone: granting || removing ? "danger" : "default",
      requireText: granting ? "admin" : undefined,
    });
    if (!ok) return;

    setBusy(true);
    try {
      const result = await apiRequest<{ changed: boolean }>("/api/admin/users", {
        method: "PATCH",
        body: JSON.stringify({ userId, role: next }),
      });
      toast(result.changed ? `Role changed to ${humanize(next)}.` : "Role was already set.");
      router.refresh();
    } catch (error) {
      setDraft(role);
      toast(error instanceof Error ? error.message : "Unable to change the role.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Role" description="What this person can do on the platform.">
      {blocked ? (
        <Note>{blocked}</Note>
      ) : (
        <div className="space-y-3">
          <Field label="Role" hint={isUserRole(draft) ? ROLE_HELP[draft] : undefined}>
            <Select
              label="Role"
              value={draft}
              onChange={setDraft}
              disabled={busy}
              options={USER_ROLES.map((r) => ({ value: r, label: humanize(r) }))}
            />
          </Field>
          {promotingSuspended && <Note>This account is suspended. Restore it before making them an admin.</Note>}
          <Button variant="primary" onClick={save} loading={busy} disabled={draft === role || promotingSuspended}>
            {!busy && <ShieldCheck className="h-3.5 w-3.5" />}
            Save role
          </Button>
        </div>
      )}
    </Section>
  );
}

export function SessionsCard({ userId, userName, isSelf }: { userId: string; userName: string; isSelf: boolean }) {
  const router = useRouter();
  const { toast, confirm } = useAdminFeedback();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    const ok = await confirm({
      title: `Sign ${userName} out everywhere?`,
      message: "Every open session on every device ends now. They can sign in again; suspend the account to stop that.",
      confirmLabel: "Sign out everywhere",
    });
    if (!ok) return;

    setBusy(true);
    try {
      await apiRequest(`/api/admin/users/${userId}/sessions`, { method: "POST" });
      toast("Signed out on every device.");
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Unable to sign this user out.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Sessions" description="Use this if an account may be in the wrong hands.">
      {isSelf ? (
        <Note>To sign out your own devices, use Settings.</Note>
      ) : (
        <Button onClick={signOut} loading={busy}>
          {!busy && <LogOut className="h-3.5 w-3.5" />}
          Sign out everywhere
        </Button>
      )}
    </Section>
  );
}

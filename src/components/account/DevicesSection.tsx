"use client";

import { useState } from "react";
import { Laptop, Loader2, LogOut, Monitor, Smartphone, Tablet, type LucideIcon } from "lucide-react";

import { callApi } from "@/components/ui/useApi";
import { describeDevice, type DeviceKind } from "@/lib/account/insight";
import type { AccountSession } from "@/lib/account/types";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

import { useAccount } from "./context";
import { Badge, Card, Dialog, fullDate, linkButton, primaryButton, quietButton, Row, useToast, When } from "./ui";

const DEVICE_ICON: Record<DeviceKind, LucideIcon> = { desktop: Laptop, phone: Smartphone, tablet: Tablet, app: Smartphone, unknown: Monitor };

type Confirm = { kind: "one"; session: AccountSession } | { kind: "others" } | { kind: "everywhere" };

export function DevicesSection() {
  const { account, update, refresh } = useAccount();
  const toast = useToast();
  const { sessions, pushDevices } = account.security;
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState("");

  const others = sessions?.filter((session) => !session.current) ?? [];

  async function run() {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === "everywhere") {
        await callApi("/api/account/security", "POST", { event_type: "global_logout_requested" }).catch(() => undefined);
        const { error } = await createSupabaseBrowserClient().auth.signOut({ scope: "global" });
        if (error) throw new Error("We couldn't sign you out everywhere. Please try again.");
        window.location.replace("/login?security=logout_all");
        return;
      }
      const result = await callApi<{ signedOut: number; sessions: AccountSession[] | null }>(
        "/api/account/sessions",
        "DELETE",
        confirm.kind === "one" ? { id: confirm.session.id } : { others: true },
      );
      update((state) => ({
        ...state,
        security: {
          ...state.security,
          sessions: result.sessions ?? state.security.sessions,
          ...(confirm.kind === "others" && { pushDevices: [] }),
        },
      }));
      toast.success(result.signedOut === 1 ? "That device was signed out." : `${result.signedOut} devices were signed out.`);
      setConfirm(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
      await refresh();
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  }

  async function removePhone(id: string) {
    setRemoving(id);
    try {
      await callApi("/api/account/devices", "DELETE", { id });
      update((state) => ({ ...state, security: { ...state.security, pushDevices: state.security.pushDevices.filter((device) => device.id !== id) } }));
      toast.success("That phone won't get notifications any more.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
      await refresh();
    } finally {
      setRemoving("");
    }
  }

  return (
    <>
      <Card
        title="Where you're signed in"
        description="Each browser or phone you've signed in on. Sign out any you don't recognise or no longer use."
        aside={
          others.length > 0 ? (
            <button type="button" className={quietButton} onClick={() => setConfirm({ kind: "others" })}>
              <LogOut size={15} />
              Sign out all others
            </button>
          ) : undefined
        }
      >
        {sessions === null ? (
          <p className="rounded-xl bg-white/[.03] px-4 py-6 text-sm leading-6 text-white/55">
            The device list isn&apos;t available right now. You can still sign out of every device below.
          </p>
        ) : (
          <ul className="space-y-2">
            {sessions.map((session) => {
              const device = describeDevice(session.userAgent);
              const Icon = DEVICE_ICON[device.kind];
              return (
                <li key={session.id}>
                  <Row>
                    <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
                      <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${session.current ? "bg-emerald-400/15 text-emerald-300" : "bg-white/[.07] text-white/60"}`}>
                        <Icon size={17} />
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                          {device.label}
                          {session.current && <Badge tone="good">This device</Badge>}
                          {session.twoFactor && <Badge tone="info">Two-factor</Badge>}
                        </p>
                        <p className="mt-0.5 text-xs leading-5 text-white/50">
                          {session.current ? "Active now" : <>Last active <When value={session.lastActiveAt} /></>}
                          {session.ip && ` · ${session.ip}`}
                          {` · signed in ${fullDate(session.createdAt)}`}
                        </p>
                      </div>
                    </div>
                    {!session.current && (
                      <button type="button" className={linkButton} onClick={() => setConfirm({ kind: "one", session })}>Sign out</button>
                    )}
                  </Row>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card
        title="Phones that get notifications"
        description="Phones where you signed in to the QuantumLearn app and allowed notifications."
      >
        {pushDevices.length === 0 ? (
          <p className="rounded-xl bg-white/[.03] px-4 py-6 text-sm leading-6 text-white/55">
            No phones yet. Sign in to the QuantumLearn app and allow notifications to get replies and reminders on your phone.
          </p>
        ) : (
          <ul className="space-y-2">
            {pushDevices.map((device) => (
              <li key={device.id}>
                <Row>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[.07] text-white/60"><Smartphone size={17} /></span>
                    <div>
                      <p className="text-sm font-semibold">{device.platform === "ios" ? "iPhone" : "Android phone"}</p>
                      <p className="mt-0.5 text-xs text-white/50">Last seen <When value={device.lastSeenAt} /></p>
                    </div>
                  </div>
                  <button type="button" className={linkButton} disabled={removing === device.id} onClick={() => void removePhone(device.id)}>
                    {removing === device.id ? "Removing…" : "Stop notifications"}
                  </button>
                </Row>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        tone="danger"
        title="Sign out everywhere"
        description="Signs out every device, including this one. Use it if you think someone else has got into your account, then change your password."
        aside={
          <button type="button" className={quietButton} onClick={() => setConfirm({ kind: "everywhere" })}>
            <LogOut size={15} />
            Sign out everywhere
          </button>
        }
      />

      {confirm && (
        <Dialog
          title={confirm.kind === "one" ? "Sign this device out?" : confirm.kind === "others" ? "Sign out all other devices?" : "Sign out everywhere?"}
          onClose={() => setConfirm(null)}
          busy={busy}
        >
          <p className="text-sm leading-6 text-white/60">
            {confirm.kind === "one"
              ? `${describeDevice(confirm.session.userAgent).label} will need to sign in again.`
              : confirm.kind === "others"
                ? `${others.length} other ${others.length === 1 ? "device" : "devices"} will need to sign in again. You stay signed in here.`
                : "Every device, including this one, will need to sign in again."}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={quietButton} disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
            <button type="button" className={primaryButton} disabled={busy} onClick={() => void run()}>
              {busy && <Loader2 size={15} className="animate-spin" />}
              Sign out
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

import "server-only";

import { after } from "next/server";

import { EXPO_TOKEN } from "@/lib/push";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/*
 * "Needs attention" pushes to admins' phones (QuantumLearn Admin app).
 *
 * Each admin phone registers in admin_devices with the kinds of alert it
 * wants (Alerts screen in the app). A kind is on unless the phone turned
 * it off. `url` is a screen path inside the admin app, e.g.
 * "/support/<id>".
 *
 * Never throws and never delays the learner's request: route handlers
 * use queueAdminAlert (runs after the response is sent).
 */

export const ADMIN_ALERT_KINDS = {
  support: "New support requests and replies",
  feedback: "New feedback and bug reports",
  reports: "Reports on questions, answers and comments",
  errors: "Error spikes (at most every 30 minutes)",
  payments: "Payments received",
} as const;

export type AdminAlertKind = keyof typeof ADMIN_ALERT_KINDS;

export async function alertAdmins(kind: AdminAlertKind, message: { title: string; body: string; url?: string }): Promise<number> {
  try {
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("admin_devices").select("token, alerts").limit(200);
    // Missing table: the admin app migration hasn't been run.
    if (error || !data?.length) return 0;
    const tokens = data
      .filter((row) => (row.alerts as Record<string, unknown> | null)?.[kind] !== false && EXPO_TOKEN.test(row.token))
      .map((row) => row.token as string);
    if (!tokens.length) return 0;

    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(
        tokens.map((to) => ({
          to,
          title: message.title.slice(0, 100),
          body: message.body.slice(0, 300),
          channelId: "alerts",
          priority: "high",
          data: { url: message.url ?? "/", kind },
        })),
      ),
    });
    if (!response.ok) return 0;
    const tickets = ((await response.json()) as { data?: { status: string; details?: { error?: string } }[] }).data ?? [];
    const gone = tokens.filter((_, i) => tickets[i]?.details?.error === "DeviceNotRegistered");
    if (gone.length) await db.from("admin_devices").delete().in("token", gone);
    return tickets.filter((t) => t.status === "ok").length;
  } catch (failure) {
    console.error("[ADMIN_ALERT]", kind, failure instanceof Error ? failure.message : failure);
    return 0;
  }
}

/** Sends after the response has gone out (route handlers only). */
export function queueAdminAlert(kind: AdminAlertKind, message: { title: string; body: string; url?: string }) {
  try {
    after(() => alertAdmins(kind, message).then(() => undefined));
  } catch {
    // Outside a request (tests, scripts): send now, without waiting.
    void alertAdmins(kind, message);
  }
}

let lastErrorAlert = 0;

/** Error alerts are throttled per server instance. */
export function alertAdminsOfError(message: string, path: string | null) {
  const now = Date.now();
  if (now - lastErrorAlert < 30 * 60 * 1000) return;
  lastErrorAlert = now;
  void alertAdmins("errors", {
    title: "Errors are being recorded",
    body: `${message.slice(0, 160)}${path ? ` (${path})` : ""}`,
    url: "/system/errors",
  });
}

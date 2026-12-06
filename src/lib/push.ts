import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const EXPO_TOKEN = /^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$/;

type Ticket = { status: "ok" | "error"; details?: { error?: string } };

/** Sends to a user's phones. Never throws; returns how many were accepted. */
export async function sendPush(userId: string, message: { title: string; body: string; url?: string | null }): Promise<number> {
  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.from("push_tokens").select("token").eq("user_id", userId).limit(10);
    // Missing table: the migration hasn't been run.
    if (error || !data?.length) return 0;

    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(
        data.map(({ token }) => ({
          to: token,
          title: message.title.slice(0, 100),
          body: message.body.slice(0, 300),
          channelId: "reminders",
          ...(message.url && { data: { url: message.url } }),
        })),
      ),
    });
    if (!response.ok) {
      console.error("[PUSH]", response.status);
      return 0;
    }

    const tickets = ((await response.json()) as { data?: Ticket[] }).data ?? [];
    const gone = data.filter((_, index) => tickets[index]?.details?.error === "DeviceNotRegistered").map((row) => row.token);
    if (gone.length) await admin.from("push_tokens").delete().in("token", gone);
    return tickets.filter((ticket) => ticket.status === "ok").length;
  } catch (failure) {
    console.error("[PUSH]", failure instanceof Error ? failure.message : failure);
    return 0;
  }
}

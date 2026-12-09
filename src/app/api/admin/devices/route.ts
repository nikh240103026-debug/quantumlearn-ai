import { ADMIN_ALERT_KINDS } from "@/lib/admin-alerts";
import { ApiFailure, readBody, withAdmin } from "@/lib/api-route";
import { EXPO_TOKEN } from "@/lib/push";

export const dynamic = "force-dynamic";

/*
 * Admin phones that get "needs attention" alerts (QuantumLearn Admin app).
 *   GET    ?token=          this phone's alert choices
 *   POST   { token, platform, alerts? }   register / refresh
 *   PATCH  { token, alerts }              change choices
 *   PUT    { token }                      send a test alert to this phone
 *   DELETE ?token=                        stop alerts (sign-out)
 */

const MISSING = "Phone alerts aren't set up yet. Run the admin app migration (20261210000000) in Supabase.";

function missingTable(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  return code === "42P01" || code === "PGRST205";
}

function cleanAlerts(value: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (value && typeof value === "object") {
    for (const key of Object.keys(ADMIN_ALERT_KINDS)) {
      const v = (value as Record<string, unknown>)[key];
      if (typeof v === "boolean") out[key] = v;
    }
  }
  return out;
}

function token(value: unknown): string {
  if (typeof value !== "string" || !EXPO_TOKEN.test(value)) throw new ApiFailure("Invalid device.", 400);
  return value;
}

export async function GET(request: Request) {
  return withAdmin("ADMIN_DEVICES", async ({ adminSupabase, admin }) => {
    const t = token(new URL(request.url).searchParams.get("token"));
    const { data, error } = await adminSupabase.from("admin_devices").select("alerts").eq("token", t).eq("admin_id", admin.id).maybeSingle();
    if (error) {
      if (missingTable(error)) throw new ApiFailure(MISSING, 503);
      throw error;
    }
    return { registered: Boolean(data), alerts: (data?.alerts as Record<string, boolean> | undefined) ?? {}, kinds: ADMIN_ALERT_KINDS };
  });
}

export async function POST(request: Request) {
  return withAdmin("ADMIN_DEVICES", async ({ adminSupabase, admin }) => {
    const body = await readBody(request);
    const t = token(body.token);
    const platform = body.platform === "ios" ? "ios" : body.platform === "android" ? "android" : null;
    if (!platform) throw new ApiFailure("Invalid device.", 400);
    const { data: existing } = await adminSupabase.from("admin_devices").select("alerts").eq("token", t).maybeSingle();
    const { error } = await adminSupabase.from("admin_devices").upsert({
      token: t,
      admin_id: admin.id,
      platform,
      alerts: body.alerts !== undefined ? cleanAlerts(body.alerts) : (existing?.alerts ?? {}),
      updated_at: new Date().toISOString(),
    });
    if (error) {
      if (missingTable(error)) throw new ApiFailure(MISSING, 503);
      throw error;
    }
    return { ok: true };
  });
}

export async function PATCH(request: Request) {
  return withAdmin("ADMIN_DEVICES", async ({ adminSupabase, admin }) => {
    const body = await readBody(request);
    const t = token(body.token);
    const { data, error } = await adminSupabase
      .from("admin_devices")
      .update({ alerts: cleanAlerts(body.alerts), updated_at: new Date().toISOString() })
      .eq("token", t)
      .eq("admin_id", admin.id)
      .select("token")
      .maybeSingle();
    if (error) {
      if (missingTable(error)) throw new ApiFailure(MISSING, 503);
      throw error;
    }
    if (!data) throw new ApiFailure("This phone isn't registered for alerts yet. Turn alerts on first.", 404);
    return { ok: true };
  });
}

export async function PUT(request: Request) {
  return withAdmin("ADMIN_DEVICES", async ({ adminSupabase, admin }) => {
    const body = await readBody(request);
    const t = token(body.token);
    const { data } = await adminSupabase.from("admin_devices").select("token").eq("token", t).eq("admin_id", admin.id).maybeSingle();
    if (!data) throw new ApiFailure("This phone isn't registered for alerts yet.", 404);
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify([{ to: t, title: "Test alert", body: "Alerts reach this phone.", channelId: "alerts", data: { url: "/alerts" } }]),
    }).catch(() => null);
    const ticket = response?.ok ? (((await response.json()) as { data?: { status: string; message?: string }[] }).data ?? [])[0] : null;
    if (ticket?.status !== "ok") throw new ApiFailure(ticket?.message ?? "The push service didn't accept the test alert.", 502);
    return { ok: true };
  });
}

export async function DELETE(request: Request) {
  return withAdmin("ADMIN_DEVICES", async ({ adminSupabase, admin }) => {
    const t = token(new URL(request.url).searchParams.get("token"));
    await adminSupabase.from("admin_devices").delete().eq("token", t).eq("admin_id", admin.id);
    return { ok: true };
  });
}


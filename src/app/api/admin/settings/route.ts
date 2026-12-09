import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, readBody, withAdmin } from "@/lib/api-route";
import {
  clearPlatformSettingsCache,
  isSettingKey,
  SETTING_DEFAULTS,
  SETTING_INFO,
  SETTING_KEYS,
  type SettingKey,
} from "@/lib/platform-settings";
import type { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

/*
 * Platform switches (lib/platform-settings.ts).
 *
 * GET   every known switch with its value, label, description and who last
 *       changed it. Rows for unknown or retired keys are not shown.
 * PATCH { key, value }: a known key and a true/false value only.
 *
 * Other server instances pick up a change within ~15 seconds (their cache).
 */

type Row = { key: string; value: unknown; updated_at: string | null; updated_by: string | null };

async function describe(db: ReturnType<typeof createSupabaseAdminClient>, rows: Row[], keys: SettingKey[]) {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const editorIds = [...new Set(rows.map((row) => row.updated_by).filter((id): id is string => Boolean(id)))];

  const names = new Map<string, string | null>();
  if (editorIds.length) {
    const { data, error } = await db.from("profiles").select("id, full_name, username").in("id", editorIds);
    if (error) throw error;
    for (const profile of data ?? []) names.set(profile.id, profile.full_name || profile.username || null);
  }

  return keys.map((key) => {
    const row = byKey.get(key);
    return {
      key,
      value: typeof row?.value === "boolean" ? row.value : SETTING_DEFAULTS[key],
      ...SETTING_INFO[key],
      updatedAt: row?.updated_at ?? null,
      updatedBy: row?.updated_by ? { id: row.updated_by, name: names.get(row.updated_by) ?? null } : null,
    };
  });
}

export async function GET() {
  return withAdmin("ADMIN_SETTINGS", async ({ adminSupabase }) => {
    const { data, error } = await adminSupabase
      .from("platform_settings")
      .select("key, value, updated_at, updated_by")
      .in("key", SETTING_KEYS);
    if (error) throw error;

    return { settings: await describe(adminSupabase, (data ?? []) as Row[], SETTING_KEYS) };
  });
}

export async function PATCH(request: Request) {
  return withAdmin("ADMIN_SETTINGS", async ({ supabase, adminSupabase, admin }) => {
    const body = await readBody(request);
    const { key, value } = body;

    if (!isSettingKey(key)) throw new ApiFailure("Unknown setting.", 400);
    if (typeof value !== "boolean") throw new ApiFailure("The value must be on or off.", 400);

    const { data: previous, error: readError } = await adminSupabase
      .from("platform_settings")
      .select("key, value, updated_at, updated_by")
      .eq("key", key)
      .maybeSingle();
    if (readError) throw readError;

    const { data: saved, error } = await adminSupabase
      .from("platform_settings")
      .upsert({ key, value, updated_by: admin.id, updated_at: new Date().toISOString() }, { onConflict: "key" })
      .select("key, value, updated_at, updated_by")
      .single();
    if (error) throw error;

    clearPlatformSettingsCache();

    await writeAdminAuditLog({
      supabase,
      action: "platform_setting.updated",
      resourceType: "platform_setting",
      resourceId: key,
      previousData: previous ? { value: previous.value } : null,
      newData: { value: saved.value },
      metadata: { label: SETTING_INFO[key].label },
      userAgent: request.headers.get("user-agent"),
    });

    const [setting] = await describe(adminSupabase, [saved as Row], [key]);
    return { setting };
  });
}

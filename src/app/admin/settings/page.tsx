"use client";

import { useCallback, useEffect, useState } from "react";

import {
  AdminPage,
  apiRequest,
  Badge,
  ErrorState,
  LoadingState,
  Section,
  timeAgo,
  Toggle,
  useAdminFeedback,
} from "@/components/admin/AdminUI";

/*
 * Platform switches. Each one is enforced in the app (see
 * lib/platform-settings.ts); the API only accepts those keys.
 */

type Setting = {
  key: string;
  value: boolean;
  label: string;
  description: string;
  group: "Availability" | "Features";
  /** The value that needs a confirmation before switching to it. */
  dangerWhen: boolean;
  updatedAt: string | null;
  updatedBy: { id: string; name: string | null } | null;
};

const GROUPS: { name: Setting["group"]; description: string }[] = [
  { name: "Availability", description: "Who can use the site and save work." },
  { name: "Features", description: "Turn single features off without a deploy." },
];

export default function SettingsPage() {
  const { toast, confirm } = useAdminFeedback();
  const [settings, setSettings] = useState<Setting[] | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<{ settings: Setting[] }>("/api/admin/settings");
      setSettings(data.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load settings.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function change(setting: Setting, value: boolean) {
    if (value === setting.dangerWhen) {
      const ok = await confirm({
        title: value ? `Turn on ${setting.label.toLowerCase()}?` : `Turn off ${setting.label}?`,
        message: setting.description,
        confirmLabel: value ? "Turn on" : "Turn off",
        tone: "danger",
      });
      if (!ok) return;
    }

    const before = setting;
    setSaving(setting.key);
    // Show the new position straight away; put it back if saving fails.
    setSettings((list) => list?.map((item) => (item.key === setting.key ? { ...item, value } : item)) ?? list);

    try {
      const data = await apiRequest<{ setting: Setting }>("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({ key: setting.key, value }),
      });
      setSettings((list) => list?.map((item) => (item.key === setting.key ? data.setting : item)) ?? list);
      toast(`${setting.label} is ${value ? "on" : "off"}. It applies everywhere within about 15 seconds.`);
    } catch (err) {
      setSettings((list) => list?.map((item) => (item.key === setting.key ? before : item)) ?? list);
      toast(err instanceof Error ? err.message : "Unable to save the setting.", "error");
    } finally {
      setSaving(null);
    }
  }

  const maintenanceOn = settings?.some((setting) => setting.key === "maintenanceMode" && setting.value);

  return (
    <AdminPage
      title="Platform settings"
      description="Switches that change the site for everyone. A change applies within about 15 seconds and is recorded in the audit log."
    >
      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {!settings && !error && <LoadingState rows={5} />}

      {settings && (
        <>
          {maintenanceOn && (
            <p role="status" className="rounded-2xl bg-amber-400/10 px-5 py-4 text-sm leading-6 text-amber-100">
              Maintenance mode is on. Learners can read, but saving is paused for everyone except admins.
            </p>
          )}

          {GROUPS.map((group) => {
            const items = settings.filter((setting) => setting.group === group.name);
            if (!items.length) return null;
            return (
              <Section key={group.name} title={group.name} description={group.description}>
                <div className="space-y-2">
                  {items.map((setting) => (
                    <div key={setting.key} className="rounded-xl bg-white/[.03] p-4">
                      <Toggle
                        checked={setting.value}
                        disabled={saving === setting.key}
                        onChange={(value) => void change(setting, value)}
                        label={
                          <span className="inline-flex items-center gap-2">
                            {setting.label}
                            {setting.value === setting.dangerWhen && <Badge tone="warning">{setting.value ? "On" : "Off"}</Badge>}
                          </span>
                        }
                        description={setting.description}
                      />
                      <p className="mt-3 text-[11px] text-white/35">
                        {setting.updatedAt
                          ? `Changed ${timeAgo(setting.updatedAt)}${setting.updatedBy ? ` by ${setting.updatedBy.name ?? "an admin"}` : ""}`
                          : "Never changed"}
                      </p>
                    </div>
                  ))}
                </div>
              </Section>
            );
          })}

          <p className="px-1 text-xs leading-5 text-white/40">
            Email confirmation for new accounts is set in Supabase (Authentication, Sign In / Providers, Confirm email), not here.
          </p>
        </>
      )}
    </AdminPage>
  );
}

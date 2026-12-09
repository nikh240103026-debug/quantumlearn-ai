"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, MinusCircle, RefreshCw, XCircle } from "lucide-react";

import {
  AdminPage,
  apiRequest,
  Badge,
  Button,
  DataTable,
  ErrorState,
  formatDateTime,
  formatNumber,
  LoadingState,
  Section,
  StatCard,
  StatGrid,
} from "@/components/admin/AdminUI";

type State = "ok" | "warn" | "fail" | "off";
type Check = { id: string; name: string; state: State; summary: string; detail?: string; latencyMs?: number; critical?: boolean };
type TableCheck = { table: string; ok: boolean; rows: number | null; problem: string | null };

type Health = {
  checkedAt: string;
  durationMs: number;
  overall: "ok" | "degraded" | "down";
  services: Check[];
  config: Check[];
  schema: TableCheck[];
  errors: { last24h: number | null; unresolved: number | null };
  environment: { nodeEnv: string | null; deployment: string | null; region: string | null; commit: string | null };
};

const STATE: Record<State, { label: string; tone: "success" | "warning" | "danger" | "neutral"; icon: typeof CheckCircle2; color: string }> = {
  ok: { label: "Working", tone: "success", icon: CheckCircle2, color: "text-emerald-300" },
  warn: { label: "Needs a look", tone: "warning", icon: AlertTriangle, color: "text-amber-300" },
  fail: { label: "Failing", tone: "danger", icon: XCircle, color: "text-red-300" },
  off: { label: "Not set up", tone: "neutral", icon: MinusCircle, color: "text-white/35" },
};

const OVERALL = {
  ok: { title: "All systems working", text: "Every check passed.", fill: "bg-emerald-500/[.1]", color: "text-emerald-300", icon: CheckCircle2 },
  degraded: { title: "Working, with problems", text: "The site is up, but something below needs a look.", fill: "bg-amber-500/[.1]", color: "text-amber-300", icon: AlertTriangle },
  down: { title: "Down", text: "A core service is failing. Learners are likely affected.", fill: "bg-red-500/[.12]", color: "text-red-300", icon: XCircle },
} as const;

function CheckRow({ check }: { check: Check }) {
  const s = STATE[check.state];
  const Icon = s.icon;
  return (
    <li className="flex items-start gap-3 rounded-xl bg-white/[.025] p-4">
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${s.color}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-white">{check.name}</span>
          <Badge tone={s.tone}>{s.label}</Badge>
          {check.latencyMs !== undefined && <span className="text-xs tabular-nums text-white/35">{formatNumber(check.latencyMs)} ms</span>}
        </div>
        <p className="mt-1 text-sm text-white/60">{check.summary}</p>
        {check.detail && <p className="mt-1 text-xs leading-5 text-white/40">{check.detail}</p>}
      </div>
    </li>
  );
}

export default function SystemHealthPage() {
  const [data, setData] = useState<Health | null>(null);
  const [failure, setFailure] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiRequest<Health>("/api/admin/system-health"));
      setFailure("");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Unable to run the health checks.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const overall = data ? OVERALL[data.overall] : null;
  const missing = data?.schema.filter((t) => !t.ok) ?? [];
  const tables = data ? [...data.schema].sort((a, b) => Number(a.ok) - Number(b.ok) || a.table.localeCompare(b.table)) : [];

  return (
    <AdminPage
      title="System health"
      description="Live checks of the database, accounts, storage, simulators, AI and configuration. Secret values are never shown, only whether they are set."
      actions={
        <Button variant="primary" onClick={load} loading={loading}>
          {!loading && <RefreshCw className="h-3.5 w-3.5" />}Check again
        </Button>
      }
    >
      {failure && <ErrorState message={failure} onRetry={load} />}
      {!data && !failure && <LoadingState rows={6} />}

      {data && overall && (
        <>
          <div role="status" className={`flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between ${overall.fill}`}>
            <div className="flex items-start gap-3">
              <overall.icon className={`mt-0.5 h-5 w-5 shrink-0 ${overall.color}`} aria-hidden="true" />
              <div>
                <p className="text-base font-semibold text-white">{overall.title}</p>
                <p className="mt-0.5 text-sm text-white/60">{overall.text}</p>
              </div>
            </div>
            <p className="text-xs text-white/45">
              Checked {formatDateTime(data.checkedAt)} · took {formatNumber(data.durationMs)} ms
            </p>
          </div>

          <StatGrid cols={4}>
            <StatCard
              label="Errors seen · 24 hours"
              value={data.errors.last24h ?? "—"}
              tone={data.errors.last24h ? "danger" : "neutral"}
              sub="Distinct errors recorded"
              href="/admin/errors"
            />
            <StatCard label="Unresolved errors" value={data.errors.unresolved ?? "—"} sub="Not yet marked fixed" href="/admin/errors" />
            <StatCard label="Tables found" value={`${data.schema.length - missing.length} / ${data.schema.length}`} sub={missing.length ? `${missing.length} missing` : "None missing"} />
            <StatCard
              label="Environment"
              value={data.environment.deployment ?? data.environment.nodeEnv ?? "—"}
              sub={[data.environment.region, data.environment.commit && `commit ${data.environment.commit}`].filter(Boolean).join(" · ") || undefined}
            />
          </StatGrid>

          <div className="grid gap-6 xl:grid-cols-2">
            <Section title="Services" description="Checked live just now.">
              <ul className="space-y-2">
                {data.services.map((c) => (
                  <CheckRow key={c.id} check={c} />
                ))}
              </ul>
            </Section>
            <Section
              title="Optional features"
              description="Read from the server's environment. Features that aren't set up switch themselves off."
            >
              <ul className="space-y-2">
                {data.config.map((c) => (
                  <CheckRow key={c.id} check={c} />
                ))}
              </ul>
            </Section>
          </div>

          <Section
            title="Database tables"
            description={
              missing.length
                ? `${missing.length} table${missing.length === 1 ? "" : "s"} the app needs can't be read. Run the matching migration in the Supabase SQL editor.`
                : "Every table the app depends on is reachable. Row counts for big tables are estimates."
            }
            padded={false}
          >
            <div className="px-2 pb-2">
              <DataTable
                rows={tables}
                keyField="table"
                columns={[
                  { key: "table", label: "Table", render: (t) => <span className="font-mono text-xs text-white/80">{t.table}</span> },
                  {
                    key: "ok",
                    label: "Status",
                    render: (t) => <Badge tone={t.ok ? "success" : "danger"}>{t.ok ? "Found" : "Failing"}</Badge>,
                  },
                  { key: "rows", label: "Rows", align: "right", render: (t) => formatNumber(t.rows) },
                  { key: "problem", label: "Problem", render: (t) => <span className="text-xs text-red-200/80">{t.problem ?? ""}</span> },
                ]}
              />
            </div>
          </Section>

          <p className="text-xs text-white/35">
            Platform switches such as maintenance mode live in <Link href="/admin/settings" className="text-blue-300 hover:text-blue-200">Settings</Link>.
          </p>
        </>
      )}
    </AdminPage>
  );
}

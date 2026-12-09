"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { History, RefreshCw, X } from "lucide-react";

import {
  AdminPage,
  apiRequest,
  Badge,
  Button,
  CopyText,
  DataTable,
  downloadCsv,
  Drawer,
  EmptyState,
  ErrorState,
  ExportButton,
  Field,
  formatDateTime,
  humanize,
  inputClass,
  JsonDetails,
  KeyValue,
  Pagination,
  SearchBox,
  Select,
  timeAgo,
  UserCell,
} from "@/components/admin/AdminUI";

type Person = { id: string; name: string | null; email: string | null };

type Entry = {
  id: string;
  admin_user_id: string | null;
  admin: Person | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  previous_data: unknown;
  new_data: unknown;
  metadata: unknown;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

type AuditList = {
  entries: Entry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  truncated?: boolean;
  admins: Person[];
  resourceTypes: string[];
};

type Filters = { admin: string; resource: string; action: string; from: string; to: string };
const EMPTY: Filters = { admin: "", resource: "", action: "", from: "", to: "" };

function query(filters: Filters, extra: Record<string, string>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...filters, ...extra })) if (v) p.set(k, v);
  return p.toString();
}

function personLabel(p: Person | null | undefined) {
  return p ? p.name || p.email || "Unknown admin" : "Unknown admin";
}

/* ---------------- diff ---------------- */

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function show(value: unknown): string {
  if (value === undefined) return "";
  if (value === null) return "empty";
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}

type Change = { field: string; before: unknown; after: unknown; kind: "added" | "removed" | "changed" };

/** Only the fields whose values differ. Nested values are compared as JSON. */
function diff(before: unknown, after: unknown): Change[] | null {
  const a = isPlainObject(before) ? before : before == null ? {} : null;
  const b = isPlainObject(after) ? after : after == null ? {} : null;
  if (!a || !b) return null;
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const changes: Change[] = [];
  for (const field of keys) {
    const inA = field in a;
    const inB = field in b;
    if (inA && inB && JSON.stringify(a[field]) === JSON.stringify(b[field])) continue;
    changes.push({ field, before: a[field], after: b[field], kind: !inA ? "added" : !inB ? "removed" : "changed" });
  }
  return changes;
}

function ValueBox({ value, tone }: { value: unknown; tone: "before" | "after" }) {
  if (value === undefined) return <span className="text-xs text-white/25">not set</span>;
  const text = show(value);
  return (
    <pre
      className={`max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg px-2.5 py-1.5 font-mono text-[11px] leading-5 ${
        tone === "before" ? "bg-red-500/[.08] text-red-100/80" : "bg-emerald-500/[.08] text-emerald-100/85"
      }`}
    >
      {text.length > 2000 ? `${text.slice(0, 2000)}…` : text}
    </pre>
  );
}

function EntryDrawer({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const changes = diff(entry.previous_data, entry.new_data);
  const hasData = entry.previous_data != null || entry.new_data != null;
  const metadata = isPlainObject(entry.metadata) && Object.keys(entry.metadata).length ? entry.metadata : null;

  return (
    <Drawer title={`${humanize(entry.action)} · ${humanize(entry.resource_type)}`} subtitle={formatDateTime(entry.created_at)} onClose={onClose} width="max-w-2xl">
      <div className="space-y-8">
        <KeyValue
          items={[
            ["Admin", entry.admin_user_id ? <UserCell user={entry.admin} id={entry.admin_user_id} /> : "Unknown"],
            ["Action", <code key="a" className="font-mono text-xs">{entry.action}</code>],
            ["Resource type", humanize(entry.resource_type)],
            ["Resource ID", entry.resource_id ? <CopyText key="r" value={entry.resource_id} /> : null],
            ["When", `${formatDateTime(entry.created_at)} (${timeAgo(entry.created_at)})`],
            ["IP address", entry.ip_address],
            ["Browser", entry.user_agent ? <span key="u" className="text-xs text-white/60">{entry.user_agent}</span> : null],
            ["Entry ID", <CopyText key="i" value={entry.id} />],
          ]}
        />

        <section>
          <h3 className="mb-3 text-sm font-semibold text-white">What changed</h3>
          {!hasData ? (
            <p className="text-sm text-white/45">No before or after data was recorded for this action.</p>
          ) : changes === null ? (
            <p className="text-sm text-white/45">The recorded data isn&apos;t a list of fields. See the raw data below.</p>
          ) : changes.length === 0 ? (
            <p className="text-sm text-white/45">Saved with no field changes.</p>
          ) : (
            <ul className="space-y-3">
              {changes.map((c) => (
                <li key={c.field} className="rounded-xl bg-white/[.03] p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <code className="font-mono text-xs text-white/85">{c.field}</code>
                    <Badge tone={c.kind === "added" ? "success" : c.kind === "removed" ? "danger" : "info"}>{humanize(c.kind)}</Badge>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <p className="mb-1 text-[11px] text-white/35">Before</p>
                      <ValueBox value={c.before} tone="before" />
                    </div>
                    <div>
                      <p className="mb-1 text-[11px] text-white/35">After</p>
                      <ValueBox value={c.after} tone="after" />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {metadata && (
          <section>
            <h3 className="mb-3 text-sm font-semibold text-white">Details</h3>
            <KeyValue items={Object.entries(metadata).map(([k, v]) => [humanize(k), typeof v === "string" ? v : JSON.stringify(v)])} />
          </section>
        )}

        <section className="space-y-3">
          <JsonDetails value={entry.previous_data} label="Data before" />
          <JsonDetails value={entry.new_data} label="Data after" />
          <JsonDetails value={entry} label="Full entry" />
        </section>
      </div>
    </Drawer>
  );
}

/* ---------------- page ---------------- */

export default function AuditLogPage() {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AuditList | null>(null);
  const [failure, setFailure] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<Entry | null>(null);

  // Deep link from the dashboard: /admin/audit-log?id=<entry>.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) return;
    apiRequest<AuditList>(`/api/admin/audit-log?id=${encodeURIComponent(id)}`)
      .then((r) => r.entries[0] && setSelected(r.entries[0]))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<AuditList>(`/api/admin/audit-log?${query(filters, { page: String(page) })}`)
      .then((result) => {
        if (!active) return;
        setData(result);
        setFailure("");
      })
      .catch((error: unknown) => {
        if (active) setFailure(error instanceof Error ? error.message : "Unable to load the audit log.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, page, reload]);

  const update = useCallback((patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  }, []);

  const filtered = Object.values(filters).some(Boolean);

  const adminOptions = useMemo(
    () => [{ value: "", label: "All admins" }, ...(data?.admins ?? []).map((a) => ({ value: a.id, label: personLabel(a) }))],
    [data?.admins],
  );
  const resourceOptions = useMemo(() => {
    const types = new Set(data?.resourceTypes ?? []);
    if (filters.resource) types.add(filters.resource);
    return [{ value: "", label: "All resources" }, ...[...types].sort().map((t) => ({ value: t, label: humanize(t) }))];
  }, [data?.resourceTypes, filters.resource]);

  const exportCsv = async () => {
    const all = await apiRequest<AuditList>(`/api/admin/audit-log?${query(filters, { export: "1" })}`);
    downloadCsv(
      `audit-log-${new Date().toISOString().slice(0, 10)}`,
      ["When", "Admin", "Admin email", "Action", "Resource type", "Resource ID", "IP address", "Before", "After", "Details"],
      all.entries.map((e) => [
        e.created_at,
        e.admin?.name ?? "",
        e.admin?.email ?? "",
        e.action,
        e.resource_type,
        e.resource_id ?? "",
        e.ip_address ?? "",
        e.previous_data == null ? "" : JSON.stringify(e.previous_data),
        e.new_data == null ? "" : JSON.stringify(e.new_data),
        e.metadata == null ? "" : JSON.stringify(e.metadata),
      ]),
    );
  };

  return (
    <AdminPage
      title="Audit log"
      description="Every change made in the admin console: who did it, when, and what changed."
      actions={
        <>
          <Button variant="ghost" onClick={() => setReload((n) => n + 1)} loading={loading && !!data}>
            {!(loading && data) && <RefreshCw className="h-3.5 w-3.5" />}Refresh
          </Button>
          <ExportButton onExport={exportCsv} disabled={!data || data.total === 0} />
        </>
      }
    >
      <div className="grid gap-3 rounded-2xl bg-white/[.025] p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))_auto_auto_auto] xl:items-end">
        {/* Not a Field: SearchBox is already a label, and labels can't nest. */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-white/60">Action</span>
          <SearchBox value={filters.action} onChange={(action) => update({ action })} placeholder="Search actions, e.g. update" />
        </div>
        <Field label="Admin">
          <Select label="Admin" value={filters.admin} onChange={(admin) => update({ admin })} options={adminOptions} />
        </Field>
        <Field label="Resource">
          <Select label="Resource" value={filters.resource} onChange={(resource) => update({ resource })} options={resourceOptions} />
        </Field>
        <Field label="From">
          <input type="date" className={inputClass} value={filters.from} max={filters.to || undefined} onChange={(e) => update({ from: e.target.value })} />
        </Field>
        <Field label="To">
          <input type="date" className={inputClass} value={filters.to} min={filters.from || undefined} onChange={(e) => update({ to: e.target.value })} />
        </Field>
        <div className="flex items-end">
          <Button variant="ghost" disabled={!filtered} onClick={() => update(EMPTY)}>
            <X className="h-3.5 w-3.5" />Clear
          </Button>
        </div>
      </div>

      {failure && <ErrorState message={failure} onRetry={() => setReload((n) => n + 1)} />}

      {!failure && data && data.total === 0 && !filtered ? (
        <EmptyState
          icon={<History className="h-8 w-8" />}
          title="No admin changes yet"
          message="When an admin creates, edits or deletes something in this console (courses, lessons, users, settings and more), it is recorded here with who did it and what changed."
        />
      ) : (
        !failure && (
          <>
            <DataTable
              rows={data?.entries ?? []}
              loading={loading}
              onSelect={setSelected}
              selectedKey={selected?.id ?? null}
              emptyTitle="No matching entries"
              emptyMessage="Nothing matches these filters. Try a wider date range or clear the filters."
              columns={[
                {
                  key: "created_at",
                  label: "When",
                  render: (e) => (
                    <span title={formatDateTime(e.created_at)} className="whitespace-nowrap text-white/70">
                      {timeAgo(e.created_at)}
                    </span>
                  ),
                },
                { key: "admin", label: "Admin", render: (e) => <UserCell user={e.admin} id={e.admin_user_id} /> },
                { key: "action", label: "Action", render: (e) => <span className="text-white/85">{humanize(e.action)}</span> },
                { key: "resource_type", label: "Resource", render: (e) => <Badge>{humanize(e.resource_type)}</Badge> },
                {
                  key: "resource_id",
                  label: "Resource ID",
                  render: (e) => (e.resource_id ? <span className="font-mono text-xs text-white/45">{e.resource_id.length > 14 ? `${e.resource_id.slice(0, 8)}…` : e.resource_id}</span> : <span className="text-white/25">—</span>),
                },
                {
                  key: "changes",
                  label: "Changed fields",
                  render: (e) => {
                    const c = diff(e.previous_data, e.new_data);
                    if (!c || (e.previous_data == null && e.new_data == null)) return <span className="text-white/25">—</span>;
                    return <span className="line-clamp-1 text-xs text-white/50">{c.length ? c.map((x) => x.field).join(", ") : "none"}</span>;
                  },
                },
              ]}
            />
            {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPage={setPage} />}
          </>
        )
      )}

      {selected && <EntryDrawer entry={selected} onClose={() => setSelected(null)} />}
    </AdminPage>
  );
}

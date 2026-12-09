"use client";

/*
 * One list-and-detail screen for every resource declared in
 * lib/admin-resources.ts. Filters live in the URL (shareable, survive a
 * refresh), the detail opens in a drawer (?id=… deep-links to it), and
 * edits are validated by the same field list the API enforces.
 */

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";

import {
  AdminPage, Button, DataTable, Drawer, ErrorState, ExportButton, Field, FilterTabs, JsonDetails, KeyValue,
  LoadingState, Pagination, SearchBox, Section, Select, StatusBadge, Toolbar, UserCell, apiRequest, downloadCsv,
  formatDateTime, humanize, inputClass, textareaClass, timeAgo, useAdminFeedback,
  type AdminColumn, type SortState, type UserRef,
} from "@/components/admin/AdminUI";
import { ADMIN_RESOURCES, type ResourceDef, type ResourceField, type ResourceKey } from "@/lib/admin-resources";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- database rows of any table
export type Row = Record<string, any> & { id: string };
export type RowContext = { users: Record<string, NonNullable<UserRef>>; refs: Record<string, Record<string, string>> };

export type ManagerColumn = {
  key: string;
  label: string;
  sortable?: boolean;
  align?: "left" | "right";
  className?: string;
  render?: (row: Row, ctx: RowContext) => ReactNode;
  /** Plain value for CSV export; defaults to the cell's text value. */
  csv?: (row: Row, ctx: RowContext) => unknown;
};

type ListResponse = {
  data: Row[];
  users: RowContext["users"];
  refs: RowContext["refs"];
  counts: Record<string, number> | null;
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

const PAGE_SIZE = 25;

export default function ResourceManager(props: ResourceManagerProps) {
  return (
    <Suspense fallback={<main className="flex-1 p-10"><LoadingState /></main>}>
      <Manager {...props} />
    </Suspense>
  );
}

type ResourceManagerProps = {
  resource: ResourceKey;
  columns: ManagerColumn[];
  /** Read-only facts at the top of the drawer. Defaults to every column of the record. */
  details?: (row: Row, ctx: RowContext) => [ReactNode, ReactNode][];
  /** Extra content under the facts (links, previews…). */
  extra?: (row: Row, ctx: RowContext, reload: () => void) => ReactNode;
  drawerTitle?: (row: Row) => string;
  searchPlaceholder?: string;
  createLabel?: string;
  headerExtra?: ReactNode;
};

/* ------------------------------------------------------------ helpers */

export function cellUser(row: Row, ctx: RowContext, column: string) {
  const id = row[column];
  return <UserCell user={id ? ctx.users[id] : null} id={id} />;
}

export function plainValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function defaultCell(key: string, row: Row, ctx: RowContext, def: ResourceDef): ReactNode {
  const v = row[key];
  if (def.userColumns?.includes(key)) return cellUser(row, ctx, key);
  const ref = def.refs?.find((r) => r.column === key);
  if (ref) return <span className="line-clamp-2">{(v && ctx.refs[key]?.[v]) || (v ? "Deleted record" : "—")}</span>;
  if (key === def.statusColumn) return <StatusBadge status={v} />;
  if (/_at$/.test(key) || key === "first_seen" || key === "last_seen") return <span title={formatDateTime(v)} className="whitespace-nowrap">{v ? timeAgo(v) : "—"}</span>;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return <span className="line-clamp-2">{plainValue(v) || "—"}</span>;
}

function csvValue(key: string, row: Row, ctx: RowContext, def: ResourceDef): unknown {
  const v = row[key];
  if (def.userColumns?.includes(key)) return v ? ctx.users[v]?.name || v : "";
  const ref = def.refs?.find((r) => r.column === key);
  if (ref) return v ? ctx.refs[key]?.[v] || v : "";
  return plainValue(v);
}

function draftFrom(fields: readonly ResourceField[], row?: Row): Record<string, string> {
  const d: Record<string, string> = {};
  for (const f of fields) {
    const v = row?.[f.key];
    if (f.type === "json") d[f.key] = v === undefined || v === null ? "" : JSON.stringify(v, null, 2);
    else if (v === undefined || v === null) d[f.key] = f.type === "enum" ? f.options?.[0] ?? "" : "";
    else d[f.key] = String(v);
  }
  return d;
}

function clientCheck(fields: readonly ResourceField[], draft: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = (draft[f.key] ?? "").trim();
    if (f.required && !v) errors[f.key] = "Required.";
    else if (f.max && v.length > f.max) errors[f.key] = `At most ${f.max} characters (now ${v.length}).`;
    else if (f.type === "number" && v && !Number.isFinite(Number(v))) errors[f.key] = "Must be a number.";
    else if (f.type === "json" && v) {
      try { JSON.parse(v); } catch { errors[f.key] = "Not valid JSON."; }
    }
  }
  return errors;
}

function payloadFrom(fields: readonly ResourceField[], draft: Record<string, string>, original?: Row) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const text = draft[f.key] ?? "";
    let value: unknown = text;
    if (f.type === "number") value = text.trim() === "" ? null : Number(text);
    if (f.type === "json") value = text.trim() === "" ? null : JSON.parse(text);
    if (original) {
      const before = original[f.key];
      const same = f.type === "json" ? JSON.stringify(before ?? null) === JSON.stringify(value) : String(before ?? "") === String(value ?? "");
      if (same) continue;
    }
    out[f.key] = value;
  }
  return out;
}

/* ------------------------------------------------------------ manager */

function Manager({ resource, columns, details, extra, drawerTitle, searchPlaceholder, createLabel, headerExtra }: ResourceManagerProps) {
  const def = ADMIN_RESOURCES[resource] as ResourceDef;
  const endpoint = `/api/admin/resource/${resource}`;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { toast, confirm } = useAdminFeedback();

  const status = params.get("status") || def.defaultStatus || "all";
  const search = params.get("q") || "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const sort: SortState = { key: params.get("sort") || def.defaultSort.key, dir: (params.get("dir") as "asc" | "desc") || def.defaultSort.dir };
  const openId = params.get("id");

  const setParams = useCallback(
    (next: Record<string, string | null>) => {
      const sp = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(next)) {
        if (v === null || v === "") sp.delete(k);
        else sp.set(k, v);
      }
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const [list, setList] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const requestId = useRef(0);

  const query = useMemo(() => {
    const q = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), sort: sort.key, dir: sort.dir });
    if (search) q.set("search", search);
    if (status !== "all") q.set("status", status);
    return q.toString();
  }, [page, search, status, sort.key, sort.dir]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest<ListResponse>(`${endpoint}?${query}`);
      if (id === requestId.current) setList(data);
    } catch (e) {
      if (id === requestId.current) setError(e instanceof Error ? e.message : "Unable to load records.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [endpoint, query]);

  useEffect(() => { void load(); }, [load]);

  const ctx: RowContext = useMemo(() => ({ users: list?.users ?? {}, refs: list?.refs ?? {} }), [list]);

  const tableColumns: AdminColumn<Row>[] = useMemo(
    () =>
      columns.map((c) => ({
        key: c.key,
        label: c.label,
        sortable: c.sortable ?? def.sortable.includes(c.key),
        align: c.align,
        className: c.className,
        render: (row: Row) => (c.render ? c.render(row, ctx) : defaultCell(c.key, row, ctx, def)),
      })),
    [columns, ctx, def],
  );

  const tabs = def.statuses
    ? [{ value: "all", label: "All", count: list?.counts?.all ?? null }, ...def.statuses.map((s) => ({ value: s, label: humanize(s), count: list?.counts?.[s] ?? null }))]
    : null;

  async function exportAll() {
    const rows: Row[] = [];
    const users: RowContext["users"] = {};
    const refs: RowContext["refs"] = {};
    for (let p = 1; p <= 50; p++) {
      const q = new URLSearchParams(query);
      q.set("page", String(p));
      q.set("pageSize", "100");
      const res = await apiRequest<ListResponse>(`${endpoint}?${q}`);
      rows.push(...res.data);
      Object.assign(users, res.users);
      for (const [k, v] of Object.entries(res.refs ?? {})) refs[k] = { ...(refs[k] ?? {}), ...v };
      if (p >= res.pagination.totalPages) break;
    }
    const all = { users, refs };
    downloadCsv(
      `${resource}-${status}-${new Date().toISOString().slice(0, 10)}`,
      ["id", ...columns.map((c) => c.label)],
      rows.map((r) => [r.id, ...columns.map((c) => (c.csv ? c.csv(r, all) : csvValue(c.key, r, all, def)))]),
    );
    toast(`Exported ${rows.length} ${rows.length === 1 ? def.singular : def.title.toLowerCase()}.`);
  }

  return (
    <AdminPage
      title={def.title}
      description={def.description}
      actions={
        <>
          <Button variant="ghost" onClick={() => void load()} title="Refresh"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />Refresh</Button>
          <ExportButton onExport={exportAll} disabled={!list?.pagination.total} />
          {def.create && <Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" />{createLabel ?? `New ${def.singular}`}</Button>}
        </>
      }
    >
      {headerExtra}
      <Toolbar>
        {tabs && <FilterTabs value={status} onChange={(v) => setParams({ status: v === (def.defaultStatus || "all") ? null : v, page: null })} options={tabs} label="Status" />}
        <SearchBox value={search} onChange={(v) => setParams({ q: v, page: null })} placeholder={searchPlaceholder ?? `Search ${def.title.toLowerCase()}…`} />
      </Toolbar>

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      <DataTable
        rows={list?.data ?? []}
        columns={tableColumns}
        loading={loading}
        sort={sort}
        onSort={(s) => setParams({ sort: s.key, dir: s.dir, page: null })}
        onSelect={(row) => setParams({ id: row.id })}
        selectedKey={openId}
        emptyTitle={search || status !== "all" ? "Nothing matches" : `No ${def.title.toLowerCase()} yet`}
        emptyMessage={search || status !== "all" ? "Try another filter or search." : "New records will show up here."}
      />

      {list && <Pagination page={list.pagination.page} totalPages={list.pagination.totalPages} total={list.pagination.total} pageSize={PAGE_SIZE} onPage={(p) => setParams({ page: p === 1 ? null : String(p) })} />}

      {openId && (
        <RecordDrawer
          key={openId}
          id={openId}
          def={def}
          resource={resource}
          endpoint={endpoint}
          initial={list?.data.find((r) => r.id === openId)}
          initialCtx={ctx}
          details={details}
          extra={extra}
          drawerTitle={drawerTitle}
          onClose={() => setParams({ id: null })}
          onChanged={() => void load()}
          toast={toast}
          confirm={confirm}
        />
      )}

      {creating && def.create && (
        <CreateDrawer
          def={def}
          endpoint={endpoint}
          label={createLabel ?? `New ${def.singular}`}
          onClose={() => setCreating(false)}
          onCreated={(row) => {
            setCreating(false);
            toast(`Saved as a draft.`);
            void load();
            setParams({ id: row.id, status: null, page: null });
          }}
          confirm={confirm}
        />
      )}
    </AdminPage>
  );
}

/* ------------------------------------------------------------- fields */

function FieldInput({ field, value, onChange, error, disabled }: { field: ResourceField; value: string; onChange: (v: string) => void; error?: string; disabled?: boolean }) {
  let control: ReactNode;
  if (field.type === "enum") control = <Select label={field.label} value={value} onChange={onChange} options={field.options ?? []} disabled={disabled} />;
  else if (field.type === "textarea") control = <textarea className={textareaClass} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} rows={5} />;
  else if (field.type === "json") control = <textarea className={`${textareaClass} font-mono text-xs`} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} rows={7} spellCheck={false} />;
  else control = <input className={inputClass} type={field.type === "number" ? "number" : "text"} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} />;
  const count = field.max && (field.type === "text" || field.type === "textarea") ? `${value.length}/${field.max}` : null;
  return (
    <Field label={field.label} required={field.required} hint={[field.hint, count].filter(Boolean).join(" · ") || undefined} error={error}>
      {control}
    </Field>
  );
}

/* ------------------------------------------------------------- drawers */

type Feedback = ReturnType<typeof useAdminFeedback>;

function RecordDrawer({
  id, def, resource, endpoint, initial, initialCtx, details, extra, drawerTitle, onClose, onChanged, toast, confirm,
}: {
  id: string; def: ResourceDef; resource: ResourceKey; endpoint: string; initial?: Row; initialCtx: RowContext;
  details?: ResourceManagerProps["details"]; extra?: ResourceManagerProps["extra"]; drawerTitle?: (row: Row) => string;
  onClose: () => void; onChanged: () => void; toast: Feedback["toast"]; confirm: Feedback["confirm"];
}) {
  const [row, setRow] = useState<Row | null>(null);
  const [ctx, setCtx] = useState<RowContext>(initialCtx);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string>("");

  // Always load the full record: list rows leave out large columns.
  const fetchRecord = useCallback(async () => {
    try {
      const res = await apiRequest<{ data: Row } & RowContext>(`${endpoint}?id=${encodeURIComponent(id)}`);
      setRow(res.data);
      setCtx((c) => ({ users: { ...c.users, ...res.users }, refs: { ...c.refs, ...(res.refs ?? {}) } }));
      setDraft(draftFrom(def.update ?? [], res.data));
      setFieldErrors({});
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load this record.");
    }
  }, [endpoint, id, def.update]);

  useEffect(() => {
    if (initial) setDraft(draftFrom(def.update ?? [], initial));
    void fetchRecord();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRecord]);

  const shown = row ?? initial ?? null;
  const editable = def.update && !((resource === "announcements" || resource === "notifications") && shown?.status === "sent");
  const changes = shown && def.update ? payloadFromSafe(def.update, draft, shown) : {};
  const dirty = Object.keys(changes).length > 0;

  async function close() {
    if (dirty && !(await confirm({ title: "Discard your changes?", message: "You have unsaved edits.", confirmLabel: "Discard", tone: "danger" }))) return;
    onClose();
  }

  async function save() {
    if (!shown || !def.update) return;
    const errs = clientCheck(def.update, draft);
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy("save");
    try {
      const res = await apiRequest<{ data: Row }>(endpoint, { method: "PATCH", body: JSON.stringify({ id: shown.id, ...payloadFrom(def.update, draft, shown) }) });
      setRow(res.data);
      setDraft(draftFrom(def.update, res.data));
      toast("Changes saved.");
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unable to save.", "error");
    } finally {
      setBusy("");
    }
  }

  async function act(key: string) {
    const spec = def.actions?.find((a) => a.key === key);
    if (!shown || !spec) return;
    if (dirty) {
      toast("Save or undo your edits first.", "info");
      return;
    }
    if (spec.confirm && !(await confirm({ title: `${spec.label}?`, message: spec.confirm, confirmLabel: spec.label, tone: spec.tone === "danger" ? "danger" : "default" }))) return;
    setBusy(key);
    try {
      const res = await apiRequest<{ data: Row; delivered?: number }>(`${endpoint}?action=${key}`, { method: "POST", body: JSON.stringify({ id: shown.id }) });
      setRow(res.data);
      setDraft(draftFrom(def.update ?? [], res.data));
      toast(typeof res.delivered === "number" ? `Sent to ${res.delivered} ${res.delivered === 1 ? "person" : "people"}.` : `${spec.label}: done.`);
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.", "error");
    } finally {
      setBusy("");
    }
  }

  async function remove() {
    if (!shown) return;
    if (!(await confirm({ title: `Delete this ${def.singular}?`, message: "It's removed for good. This can't be undone.", confirmLabel: "Delete", tone: "danger" }))) return;
    setBusy("delete");
    try {
      await apiRequest(`${endpoint}?id=${encodeURIComponent(shown.id)}`, { method: "DELETE" });
      toast(`Deleted.`);
      onChanged();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unable to delete.", "error");
      setBusy("");
    }
  }

  const facts: [ReactNode, ReactNode][] = shown
    ? details
      ? details(shown, ctx)
      : Object.keys(shown)
          .filter((k) => !def.update?.some((f) => f.key === k) && !def.omitFromList?.includes(k) && k !== "id")
          .map((k) => [humanize(k), defaultCell(k, shown, ctx, def)])
    : [];

  const actions = (def.actions ?? []).filter((a) => !a.when || (def.statusColumn && shown && a.when.includes(String(shown[def.statusColumn]))));

  return (
    <Drawer
      title={shown ? drawerTitle?.(shown) ?? humanize(def.singular) : "Loading…"}
      subtitle={shown && (
        <span className="flex flex-wrap items-center gap-2">
          {def.statusColumn && <StatusBadge status={shown[def.statusColumn]} />}
          {shown.created_at && <span>Created {formatDateTime(shown.created_at)}</span>}
        </span>
      )}
      onClose={() => void close()}
      footer={
        shown && (
          <>
            <div className="flex gap-2">
              {def.deletable && <Button variant="danger" onClick={remove} loading={busy === "delete"} disabled={!!busy}><Trash2 className="h-3.5 w-3.5" />Delete</Button>}
            </div>
            <div className="flex flex-wrap gap-2">
              {actions.map((a) => (
                <Button key={a.key} variant={a.tone === "danger" ? "danger" : a.tone === "primary" ? "primary" : "default"} onClick={() => void act(a.key)} loading={busy === a.key} disabled={!!busy}>
                  {a.label}
                </Button>
              ))}
              {editable && (
                <Button variant={actions.some((a) => a.tone === "primary") ? "default" : "primary"} onClick={save} loading={busy === "save"} disabled={!!busy || !dirty}>
                  Save changes
                </Button>
              )}
            </div>
          </>
        )
      }
    >
      {error && <ErrorState message={error} onRetry={() => void fetchRecord()} />}
      {!shown && !error && <LoadingState rows={4} />}
      {shown && (
        <div className="space-y-6">
          {facts.length > 0 && <KeyValue items={facts} />}
          {extra?.(shown, ctx, () => { void fetchRecord(); onChanged(); })}
          {def.update && (
            <Section title={editable ? "Edit" : "Details"} padded>
              <div className="space-y-4">
                {def.update.map((f) => (
                  <FieldInput
                    key={f.key}
                    field={f}
                    value={draft[f.key] ?? ""}
                    error={fieldErrors[f.key]}
                    disabled={!editable || !!busy}
                    onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))}
                  />
                ))}
                {!editable && <p className="text-xs text-white/40">{"Sent messages can't be edited."}</p>}
              </div>
            </Section>
          )}
          <JsonDetails value={shown} />
        </div>
      )}
    </Drawer>
  );
}

/** Like payloadFrom, but never throws on half-typed JSON (used for the dirty check). */
function payloadFromSafe(fields: readonly ResourceField[], draft: Record<string, string>, original: Row) {
  try {
    return payloadFrom(fields, draft, original);
  } catch {
    return { _invalid: true };
  }
}

function CreateDrawer({ def, endpoint, label, onClose, onCreated, confirm }: { def: ResourceDef; endpoint: string; label: string; onClose: () => void; onCreated: (row: Row) => void; confirm: Feedback["confirm"] }) {
  const fields = def.create ?? [];
  const [draft, setDraft] = useState<Record<string, string>>(() => draftFrom(fields));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const dirty = fields.some((f) => (draft[f.key] ?? "") !== (draftFrom(fields)[f.key] ?? ""));

  async function close() {
    if (dirty && !(await confirm({ title: "Discard this draft?", message: "What you typed will be lost.", confirmLabel: "Discard", tone: "danger" }))) return;
    onClose();
  }

  async function submit() {
    const errs = clientCheck(fields, draft);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setFailure("");
    try {
      const res = await apiRequest<{ data: Row }>(endpoint, { method: "POST", body: JSON.stringify(payloadFrom(fields, draft)) });
      onCreated(res.data);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Unable to save.");
      setBusy(false);
    }
  }

  return (
    <Drawer
      title={label}
      subtitle="Saved as a draft. Nothing is sent until you press Send now."
      onClose={() => void close()}
      footer={
        <>
          <span />
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => void close()}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={busy}>Save draft</Button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        {failure && <ErrorState message={failure} />}
        {fields.map((f) => (
          <FieldInput key={f.key} field={f} value={draft[f.key] ?? ""} error={errors[f.key]} disabled={busy} onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))} />
        ))}
      </div>
    </Drawer>
  );
}

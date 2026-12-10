"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";

import {
  AdminPage, Badge, Button, DataTable, Drawer, ErrorState, ExportButton, Field, FilterTabs, Section, Select, StatCard,
  StatGrid, StatusBadge, apiRequest, downloadCsv, formatDateTime, humanize, inputClass, textareaClass, useAdminFeedback,
} from "@/components/admin/AdminUI";

type Product = { id: string; kind: string; title: string; amount_paise: number; days: number | null; active: boolean };
type Order = { id: string; title: string; name: string; amount_paise: number; status: string; payment_id: string | null; created_at: string };
type Data = { enabled: boolean; products: Product[]; courses: { id: string; title: string }[]; orders: Order[] };

const API = "/api/admin/payments";
const EMPTY = { kind: "plus", courseId: "", title: "", description: "", rupees: "", days: "30" };
const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const KIND_LABEL: Record<string, string> = { plus: "Plus", course: "Course", masterclass: "Masterclass pass" };

const SALE_WARNING: Record<string, string> = {
  course: "Its lessons close to everyone except staff, buyers, licensed colleges and learners already enrolled. Publish your refund policy first.",
  masterclass: "Module 01 stays free; quizzes, lab exercises, progress and certificates of the other modules need the pass. Videos stay free. Publish your refund policy first.",
  plus: "Publish your refund policy first.",
};

export default function AdminPaymentsPage() {
  const { toast, confirm } = useAdminFeedback();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [filter, setFilter] = useState<"all" | "paid" | "refunded">("all");
  const [adding, setAdding] = useState(false);
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(async () => {
    try {
      setData(await apiRequest<Data>(API));
      setLoadedAt(Date.now());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load payments.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const orders = useMemo(() => data?.orders ?? [], [data]);
  const stats = useMemo(() => {
    const paid = orders.filter((o) => o.status === "paid");
    const refunded = orders.filter((o) => o.status === "refunded");
    const monthAgo = loadedAt - 30 * 86_400_000;
    return {
      revenue: paid.reduce((s, o) => s + o.amount_paise, 0),
      last30: paid.filter((o) => new Date(o.created_at).getTime() > monthAgo).reduce((s, o) => s + o.amount_paise, 0),
      paid: paid.length,
      refunded: refunded.length,
      refundedAmount: refunded.reduce((s, o) => s + o.amount_paise, 0),
    };
  }, [orders, loadedAt]);

  async function run(key: string, body: unknown, done: string) {
    setBusy(key);
    try {
      await apiRequest(API, { method: "PATCH", body: JSON.stringify(body) });
      toast(done);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.", "error");
    } finally {
      setBusy("");
    }
  }

  async function toggleProduct(p: Product) {
    if (!p.active && !(await confirm({ title: `Put “${p.title}” on sale?`, message: SALE_WARNING[p.kind] ?? SALE_WARNING.plus, confirmLabel: "Put on sale" }))) return;
    if (p.active && !(await confirm({ title: `Stop selling “${p.title}”?`, message: "People who already bought it keep their access.", confirmLabel: "Stop selling", tone: "danger" }))) return;
    await run(p.id, { id: p.id, active: !p.active }, p.active ? "Taken off sale." : "Now on sale.");
  }

  async function refund(o: Order) {
    if (!(await confirm({ title: `Refund ${money(o.amount_paise)} to ${o.name}?`, message: "The money goes back through Razorpay and their access ends now. This can't be undone.", confirmLabel: "Yes, refund", tone: "danger" }))) return;
    await run(o.id, { refund: o.id }, "Refund started.");
  }

  const shown = filter === "all" ? orders : orders.filter((o) => o.status === filter);

  return (
    <AdminPage
      title="Payments"
      description="Products for sale and the orders paid through Razorpay. Everything stays free until you put a product on sale."
      actions={
        <>
          <Button variant="ghost" onClick={() => void load()}><RefreshCw className="h-3.5 w-3.5" />Refresh</Button>
          <Button variant="primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />New product</Button>
        </>
      }
    >
      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {data && !data.enabled && (
        <div className="rounded-2xl bg-amber-500/10 p-4 text-sm leading-6 text-amber-100">
          Payments are off. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET to the server settings to turn them on.
        </div>
      )}

      <StatGrid cols={4}>
        <StatCard label="Revenue (all time)" value={data ? money(stats.revenue) : "—"} sub="Paid orders, before refunds" tone="success" />
        <StatCard label="Last 30 days" value={data ? money(stats.last30) : "—"} />
        <StatCard label="Paid orders" value={data ? stats.paid : "—"} />
        <StatCard label="Refunded" value={data ? stats.refunded : "—"} sub={data && stats.refunded ? money(stats.refundedAmount) : undefined} tone={stats.refunded ? "warning" : "neutral"} />
      </StatGrid>

      <Section title="Products" description="Only products on sale can be bought." padded={false}>
        <DataTable
          rows={data?.products ?? []}
          loading={!data && !error}
          emptyTitle="No products yet"
          emptyMessage="Add a product to start selling."
          columns={[
            { key: "title", label: "Product" },
            { key: "kind", label: "Kind", render: (p) => <Badge>{KIND_LABEL[p.kind] ?? humanize(p.kind)}</Badge> },
            { key: "amount_paise", label: "Price", align: "right", render: (p) => money(p.amount_paise) },
            { key: "days", label: "Access", render: (p) => (p.days ? `${p.days} days` : "No end") },
            { key: "active", label: "Status", render: (p) => (p.active ? <Badge tone="success">On sale</Badge> : <Badge>Not on sale</Badge>) },
            {
              key: "id",
              label: "",
              align: "right",
              render: (p) => (
                <Button size="sm" variant={p.active ? "ghost" : "default"} loading={busy === p.id} disabled={!!busy} onClick={() => void toggleProduct(p)}>
                  {p.active ? "Stop selling" : "Put on sale"}
                </Button>
              ),
            },
          ]}
        />
      </Section>

      <Section
        title="Orders"
        description="Newest first. Unfinished checkouts aren't listed."
        actions={
          <div className="flex flex-wrap gap-2">
            <FilterTabs value={filter} onChange={setFilter} options={[{ value: "all", label: "All", count: orders.length }, { value: "paid", label: "Paid", count: stats.paid }, { value: "refunded", label: "Refunded", count: stats.refunded }]} />
            <ExportButton
              disabled={!shown.length}
              onExport={() =>
                downloadCsv(`orders-${filter}-${new Date().toISOString().slice(0, 10)}`, ["Date", "Buyer", "Product", "Amount (INR)", "Status", "Payment id"], shown.map((o) => [formatDateTime(o.created_at), o.name, o.title, o.amount_paise / 100, o.status, o.payment_id ?? ""]))
              }
            />
          </div>
        }
        padded={false}
      >
        <DataTable
          rows={shown}
          loading={!data && !error}
          emptyTitle="No payments yet"
          emptyMessage="Paid orders show up here."
          columns={[
            { key: "created_at", label: "Date", render: (o) => <span className="whitespace-nowrap">{formatDateTime(o.created_at)}</span> },
            { key: "name", label: "Buyer" },
            { key: "title", label: "Product" },
            { key: "amount_paise", label: "Amount", align: "right", render: (o) => money(o.amount_paise) },
            { key: "status", label: "Status", render: (o) => <StatusBadge status={o.status} /> },
            { key: "payment_id", label: "Payment id", render: (o) => <span className="font-mono text-xs text-white/50">{o.payment_id ?? "—"}</span> },
            {
              key: "id",
              label: "",
              align: "right",
              render: (o) =>
                o.status === "paid" ? (
                  <Button size="sm" variant="danger" loading={busy === o.id} disabled={!!busy} onClick={() => void refund(o)}>Refund</Button>
                ) : null,
            },
          ]}
        />
      </Section>

      {adding && <NewProduct courses={data?.courses ?? []} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); toast("Product added. It isn't on sale yet."); void load(); }} />}
    </AdminPage>
  );
}

function NewProduct({ courses, onClose, onSaved }: { courses: { id: string; title: string }[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const set = (name: keyof typeof EMPTY) => (value: string) => setForm((old) => ({ ...old, [name]: value }));

  async function save() {
    setBusy(true);
    setFailure("");
    try {
      await apiRequest(API, { method: "POST", body: JSON.stringify(form) });
      onSaved();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Unable to add the product.");
      setBusy(false);
    }
  }

  return (
    <Drawer
      title="New product"
      subtitle="Added products aren't on sale until you put them on sale."
      onClose={onClose}
      footer={<><span /><div className="flex gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={() => void save()}>Add product</Button></div></>}
    >
      <div className="space-y-4">
        {failure && <ErrorState message={failure} />}
        <Field label="Kind" required>
          <Select label="Kind" value={form.kind} onChange={set("kind")} options={[{ value: "plus", label: "Plus: more AI each day" }, { value: "course", label: "A course" }, { value: "masterclass", label: "Quantum Lab Masterclass pass" }]} />
        </Field>
        {form.kind === "course" && (
          <Field label="Course" required>
            <Select label="Course" value={form.courseId} onChange={set("courseId")} options={[{ value: "", label: "Choose a course" }, ...courses.map((c) => ({ value: c.id, label: c.title }))]} />
          </Field>
        )}
        <Field label="Title" required hint={`${form.title.length}/100`}>
          <input className={inputClass} value={form.title} onChange={(e) => set("title")(e.target.value)} maxLength={100} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price in rupees" required>
            <input className={inputClass} type="number" min={1} value={form.rupees} onChange={(e) => set("rupees")(e.target.value)} />
          </Field>
          <Field label="Days of access" required={form.kind === "plus"} hint={form.kind === "plus" ? undefined : "Empty: no end"}>
            <input className={inputClass} type="number" min={1} value={form.days} onChange={(e) => set("days")(e.target.value)} />
          </Field>
        </div>
        <Field label="What the learner gets" hint={`${form.description.length}/500`}>
          <textarea className={textareaClass} value={form.description} onChange={(e) => set("description")(e.target.value)} maxLength={500} />
        </Field>
      </div>
    </Drawer>
  );
}

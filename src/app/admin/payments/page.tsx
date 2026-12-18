"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";

import {
  AdminPage, Badge, Button, DataTable, Drawer, ErrorState, ExportButton, Field, FilterTabs, Section, Select, StatCard,
  StatGrid, StatusBadge, apiRequest, downloadCsv, formatDateTime, humanize, inputClass, textareaClass, useAdminFeedback,
} from "@/components/admin/AdminUI";

type Product = { id: string; kind: string; title: string; amount_paise: number; days: number | null; active: boolean };
type Order = { id: string; title: string; name: string; amount_paise: number; discount_paise: number | null; coupon_code: string | null; status: string; payment_id: string | null; created_at: string };
type Coupon = { id: string; code: string; percent_off: number | null; amount_off_paise: number | null; product_id: string | null; max_uses: number | null; ends_at: string | null; active: boolean; note: string; uses: number; discount_given_paise: number };
type CouponData = { coupons: Coupon[]; products: { id: string; title: string }[] };
type Data = { enabled: boolean; products: Product[]; courses: { id: string; title: string }[]; orders: Order[] };

const API = "/api/admin/payments";
const EMPTY = { kind: "premium", courseId: "", title: "", description: "", rupees: "", days: "30" };
const NEW_COUPON = { code: "", kind: "percent", value: "", productId: "", maxUses: "", lastDay: "", note: "" };
const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const KIND_LABEL: Record<string, string> = { premium: "Premium", pro: "Premium Pro", plus: "Plus", course: "Course", masterclass: "Masterclass pass" };

const SALE_WARNING: Record<string, string> = {
  premium:
    "Selling a plan locks the Masterclass beyond module 01 (videos too) and every paid course for non-members, and AI drops to 10 messages a day for free learners (30 with Premium, 100 with Premium Pro). Publish your refund policy first.",
  pro: "Selling a plan locks the Masterclass beyond module 01 (videos too) and every paid course for non-members, and AI drops to 10 messages a day for free learners (30 with Premium, 100 with Premium Pro). Publish your refund policy first.",
  course: "Its lessons close to everyone except staff, buyers, licensed colleges and learners already enrolled. Publish your refund policy first.",
  masterclass: "Module 01 stays free; the other modules' videos, quizzes, lab exercises, progress and certificates need the pass. Publish your refund policy first.",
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
    if (!o.payment_id) {
      if (!(await confirm({ title: `End ${o.name}'s access?`, message: `${o.title} was free with coupon ${o.coupon_code ?? ""}. There is no money to send back; their access ends now. This can't be undone.`, confirmLabel: "End access", tone: "danger" }))) return;
      await run(o.id, { refund: o.id }, "Access ended.");
      return;
    }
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

      <Coupons />

      <Section
        title="Orders"
        description="Newest first. Unfinished checkouts aren't listed."
        actions={
          <div className="flex flex-wrap gap-2">
            <FilterTabs value={filter} onChange={setFilter} options={[{ value: "all", label: "All", count: orders.length }, { value: "paid", label: "Paid", count: stats.paid }, { value: "refunded", label: "Refunded", count: stats.refunded }]} />
            <ExportButton
              disabled={!shown.length}
              onExport={() =>
                downloadCsv(`orders-${filter}-${new Date().toISOString().slice(0, 10)}`, ["Date", "Buyer", "Product", "Amount (INR)", "Coupon", "Discount (INR)", "Status", "Payment id"], shown.map((o) => [formatDateTime(o.created_at), o.name, o.title, o.amount_paise / 100, o.coupon_code ?? "", (o.discount_paise ?? 0) / 100, o.status, o.payment_id ?? ""]))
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
            { key: "coupon_code", label: "Coupon", render: (o) => (o.coupon_code ? <span className="whitespace-nowrap font-mono text-xs">{o.coupon_code}{o.discount_paise ? ` −${money(o.discount_paise)}` : ""}</span> : <span className="text-white/35">—</span>) },
            { key: "status", label: "Status", render: (o) => <StatusBadge status={o.status} /> },
            { key: "payment_id", label: "Payment id", render: (o) => <span className="font-mono text-xs text-white/50">{o.payment_id ?? "—"}</span> },
            {
              key: "id",
              label: "",
              align: "right",
              render: (o) =>
                o.status === "paid" ? (
                  <Button size="sm" variant="danger" loading={busy === o.id} disabled={!!busy} onClick={() => void refund(o)}>{o.payment_id ? "Refund" : "End access"}</Button>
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
          <Select label="Kind" value={form.kind} onChange={set("kind")} options={[{ value: "premium", label: "Premium plan (Masterclass, courses, 30 AI a day)" }, { value: "pro", label: "Premium Pro plan (all that, 100 AI a day)" }, { value: "plus", label: "Plus: more AI each day" }, { value: "course", label: "A course" }, { value: "masterclass", label: "Quantum Lab Masterclass pass" }]} />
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
          <Field label="Days of access" required={["plus", "premium", "pro"].includes(form.kind)} hint={["plus", "premium", "pro"].includes(form.kind) ? undefined : "Empty: no end"}>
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

function couponText(c: Pick<Coupon, "percent_off" | "amount_off_paise">) {
  return c.percent_off ? `${c.percent_off}% off` : `${money(c.amount_off_paise ?? 0)} off`;
}

/* Coupon codes: buyers enter them at checkout. Each person can use a code once. */
function Coupons() {
  const { toast, confirm } = useAdminFeedback();
  const [data, setData] = useState<CouponData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await apiRequest<CouponData>("/api/admin/coupons"));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load coupons.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function toggle(c: Coupon) {
    if (c.active && !(await confirm({ title: `Switch off ${c.code}?`, message: "Nobody can use it after this. Past orders keep their discount.", confirmLabel: "Switch off", tone: "danger" }))) return;
    setBusy(c.id);
    try {
      await apiRequest("/api/admin/coupons", { method: "PATCH", body: JSON.stringify({ id: c.id, active: !c.active }) });
      toast(c.active ? "Coupon switched off." : "Coupon switched on.");
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.", "error");
    } finally {
      setBusy("");
    }
  }

  const productTitle = (id: string | null) => (id ? data?.products.find((p) => p.id === id)?.title ?? "A removed product" : "Every product");
  const ended = (c: Coupon) => Boolean(c.ends_at && new Date(c.ends_at).getTime() <= Date.now());

  return (
    <Section
      title="Coupons"
      description="Codes buyers enter at checkout. Each person can use a code once; a code that covers the whole price gives access without a payment."
      actions={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />New coupon</Button>}
      padded={false}
    >
      {error && <ErrorState message={error} onRetry={() => void load()} />}
      <DataTable
        rows={data?.coupons ?? []}
        loading={!data && !error}
        emptyTitle="No coupons yet"
        emptyMessage="Make a code to give people a discount."
        columns={[
          { key: "code", label: "Code", render: (c) => <span className="font-mono font-semibold">{c.code}</span> },
          { key: "percent_off", label: "Discount", render: (c) => couponText(c) },
          { key: "product_id", label: "For", render: (c) => productTitle(c.product_id) },
          { key: "uses", label: "Used", align: "right", render: (c) => `${c.uses}${c.max_uses ? ` / ${c.max_uses}` : ""}` },
          { key: "discount_given_paise", label: "Given away", align: "right", render: (c) => money(c.discount_given_paise) },
          { key: "ends_at", label: "Last day", render: (c) => (c.ends_at ? formatDateTime(c.ends_at) : "No end") },
          { key: "active", label: "Status", render: (c) => (!c.active ? <Badge>Off</Badge> : ended(c) ? <Badge tone="warning">Ended</Badge> : c.max_uses && c.uses >= c.max_uses ? <Badge tone="warning">Used up</Badge> : <Badge tone="success">Active</Badge>) },
          { key: "note", label: "Note", render: (c) => <span className="text-white/60">{c.note || "—"}</span> },
          {
            key: "id",
            label: "",
            align: "right",
            render: (c) => (
              <Button size="sm" variant={c.active ? "ghost" : "default"} loading={busy === c.id} disabled={!!busy} onClick={() => void toggle(c)}>
                {c.active ? "Switch off" : "Switch on"}
              </Button>
            ),
          },
        ]}
      />
      {adding && <NewCoupon products={data?.products ?? []} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); toast("Coupon made. It works now."); void load(); }} />}
    </Section>
  );
}

function NewCoupon({ products, onClose, onSaved }: { products: { id: string; title: string }[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(NEW_COUPON);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const set = (name: keyof typeof NEW_COUPON) => (value: string) => setForm((old) => ({ ...old, [name]: value }));

  async function save() {
    setBusy(true);
    setFailure("");
    try {
      await apiRequest("/api/admin/coupons", { method: "POST", body: JSON.stringify(form) });
      onSaved();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Unable to make the coupon.");
      setBusy(false);
    }
  }

  return (
    <Drawer
      title="New coupon"
      subtitle="It works as soon as you make it."
      onClose={onClose}
      footer={<><span /><div className="flex gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={() => void save()}>Make coupon</Button></div></>}
    >
      <div className="space-y-4">
        {failure && <ErrorState message={failure} />}
        <Field label="Code" required hint="Letters, numbers, - or _. Buyers can type it in any case.">
          <input aria-label="Code" className={`${inputClass} font-mono uppercase`} value={form.code} onChange={(e) => set("code")(e.target.value.toUpperCase())} maxLength={24} placeholder="WELCOME20" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Discount" required>
            <Select label="Discount" value={form.kind} onChange={set("kind")} options={[{ value: "percent", label: "Percent off" }, { value: "amount", label: "Rupees off" }]} />
          </Field>
          <Field label={form.kind === "percent" ? "Percent" : "Rupees"} required>
            <input aria-label="Discount value" className={inputClass} type="number" min={1} max={form.kind === "percent" ? 100 : undefined} value={form.value} onChange={(e) => set("value")(e.target.value)} />
          </Field>
        </div>
        <Field label="For">
          <Select label="For" value={form.productId} onChange={set("productId")} options={[{ value: "", label: "Every product" }, ...products.map((p) => ({ value: p.id, label: p.title }))]} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Most uses" hint="Empty: no limit">
            <input aria-label="Most uses" className={inputClass} type="number" min={1} value={form.maxUses} onChange={(e) => set("maxUses")(e.target.value)} />
          </Field>
          <Field label="Last day" hint="Empty: no end. Ends at midnight, India time.">
            <input aria-label="Last day" className={inputClass} type="date" value={form.lastDay} onChange={(e) => set("lastDay")(e.target.value)} />
          </Field>
        </div>
        <Field label="Note for admins" hint={`${form.note.length}/200`}>
          <input aria-label="Note" className={inputClass} value={form.note} onChange={(e) => set("note")(e.target.value)} maxLength={200} placeholder="Where you shared it" />
        </Field>
      </div>
    </Drawer>
  );
}

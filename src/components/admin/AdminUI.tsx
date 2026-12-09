"use client";

/*
 * Admin console design system.
 *
 * Surfaces are separated by fill and spacing, never border lines.
 * Every admin page builds from these pieces so the console reads as
 * one product: same header, same tables, same dialogs, same feedback.
 */

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Info,
  Loader2,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react";

import { toCsv } from "@/lib/safe-csv";

/* ================================================================
   STYLE TOKENS
================================================================ */

export const surface = "rounded-2xl bg-white/[.035]";
export const surfaceRaised = "rounded-2xl bg-white/[.055]";
export const inputClass =
  "h-10 w-full rounded-lg bg-white/[.06] px-3 text-sm text-white outline-none transition placeholder:text-white/30 hover:bg-white/[.08] focus:bg-white/[.1] focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50 [&>option]:bg-[#121722]";
export const textareaClass =
  "min-h-28 w-full resize-y rounded-lg bg-white/[.06] p-3 text-sm leading-6 text-white outline-none transition placeholder:text-white/30 hover:bg-white/[.08] focus:bg-white/[.1] focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50";
export const selectClass = inputClass + " cursor-pointer pr-8";

/* ================================================================
   FORMATTING
================================================================ */

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-IN").format(value);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return "—";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "—";
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 45) return "just now";
  const units: [number, string][] = [[60, "minute"], [3600, "hour"], [86400, "day"], [604800, "week"], [2629800, "month"], [31557600, "year"]];
  let unit = "second";
  let size = 1;
  for (const [s, name] of units) if (Math.abs(seconds) >= s) { unit = name; size = s; }
  const n = Math.round(seconds / size);
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

export function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  const text = value.replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

/* ================================================================
   API
================================================================ */

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      res.status === 401
        ? "Your session has ended. Sign in again."
        : res.status === 403 && !body.error
          ? "You don't have access to this."
          : body.error || `Request failed (${res.status}).`;
    throw new ApiError(message, res.status);
  }
  return body as T;
}

export function downloadCsv(filename: string, header: string[], rows: unknown[][]) {
  const blob = new Blob([toCsv([header, ...rows])], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ================================================================
   TOASTS + CONFIRM (provided once by the admin shell)
================================================================ */

type Toast = { id: number; tone: "success" | "error" | "info"; message: string };
type ConfirmOptions = { title: string; message?: ReactNode; confirmLabel?: string; tone?: "danger" | "default"; requireText?: string };
type AdminFeedback = {
  toast: (message: string, tone?: Toast["tone"]) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
};

const FeedbackContext = createContext<AdminFeedback | null>(null);

export function AdminFeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const nextId = useRef(1);

  const toast = useCallback((message: string, tone: Toast["tone"] = "success") => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-3), { id, tone, message }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), tone === "error" ? 7000 : 4000);
  }, []);

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(92vw,380px)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl px-4 py-3 text-sm shadow-2xl shadow-black/40 backdrop-blur ${
              t.tone === "error" ? "bg-red-950/95 text-red-100" : t.tone === "info" ? "bg-[#1a2030]/95 text-white/85" : "bg-emerald-950/95 text-emerald-100"
            }`}
          >
            {t.tone === "error" ? <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> : t.tone === "info" ? <Info className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
            <span className="flex-1 leading-5">{t.message}</span>
            <button type="button" aria-label="Dismiss" onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))} className="text-current/60 hover:text-current">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      {pending && (
        <ConfirmDialog
          options={pending}
          onDone={(ok) => {
            pending.resolve(ok);
            setPending(null);
          }}
        />
      )}
    </FeedbackContext.Provider>
  );
}

function ConfirmDialog({ options, onDone }: { options: ConfirmOptions; onDone: (ok: boolean) => void }) {
  const [typed, setTyped] = useState("");
  const blocked = !!options.requireText && typed.trim() !== options.requireText;
  return (
    <Modal title={options.title} onClose={() => onDone(false)} size="sm">
      <div className="space-y-4">
        {options.message && <div className="text-sm leading-6 text-white/65">{options.message}</div>}
        {options.requireText && (
          <Field label={`Type "${options.requireText}" to confirm`}>
            <input autoFocus className={inputClass} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </Field>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onDone(false)}>Cancel</Button>
          <Button variant={options.tone === "danger" ? "danger" : "primary"} disabled={blocked} onClick={() => onDone(true)}>
            {options.confirmLabel || "Confirm"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Toasts and confirm dialogs. Falls back to window.confirm outside the shell. */
export function useAdminFeedback(): AdminFeedback {
  const ctx = useContext(FeedbackContext);
  return (
    ctx ?? {
      toast: () => {},
      confirm: async (o) => window.confirm(o.title),
    }
  );
}

/* ================================================================
   PAGE LAYOUT
================================================================ */

export type Crumb = { label: string; href?: string };

export function AdminPage({
  title,
  description,
  actions,
  children,
  breadcrumbs,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  breadcrumbs?: Crumb[];
  eyebrow?: string;
}) {
  return (
    <main className="min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-8">
      <div className="mx-auto max-w-[1400px]">
        <header className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            {breadcrumbs && breadcrumbs.length > 0 ? (
              <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-xs text-white/40">
                {breadcrumbs.map((c, i) => (
                  <span key={i} className="flex items-center gap-1">
                    {i > 0 && <ChevronRight className="h-3 w-3 text-white/20" />}
                    {c.href ? <Link href={c.href} className="hover:text-white">{c.label}</Link> : <span className="text-white/60">{c.label}</span>}
                  </span>
                ))}
              </nav>
            ) : eyebrow ? (
              <p className="mb-2 text-xs font-medium text-blue-300/80">{eyebrow}</p>
            ) : null}
            <h1 className="truncate text-2xl font-semibold tracking-[-0.02em] text-white sm:text-[28px]">{title}</h1>
            {description && <p className="mt-2 max-w-3xl text-sm leading-6 text-white/50">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </header>
        <div className="space-y-6">{children}</div>
      </div>
    </main>
  );
}

export function Section({
  title,
  description,
  actions,
  children,
  className = "",
  padded = true,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={`${surface} ${padded ? "p-5 sm:p-6" : ""} ${className}`}>
      {(title || actions) && (
        <div className={`flex flex-wrap items-start justify-between gap-3 ${padded ? "mb-5" : "px-5 pb-4 pt-5 sm:px-6"}`}>
          <div>
            {title && <h2 className="text-sm font-semibold text-white">{title}</h2>}
            {description && <p className="mt-1 text-xs leading-5 text-white/45">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 lg:flex-row lg:items-center">{children}</div>;
}

/* ================================================================
   STATS
================================================================ */

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "violet";

const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-white/60",
  info: "text-blue-300",
  success: "text-emerald-300",
  warning: "text-amber-300",
  danger: "text-red-300",
  violet: "text-violet-300",
};
const TONE_FILL: Record<Tone, string> = {
  neutral: "bg-white/[.07] text-white/70",
  info: "bg-blue-500/15 text-blue-200",
  success: "bg-emerald-500/15 text-emerald-200",
  warning: "bg-amber-500/15 text-amber-200",
  danger: "bg-red-500/15 text-red-200",
  violet: "bg-violet-500/15 text-violet-200",
};

export function StatCard({
  label,
  value,
  sub,
  tone = "neutral",
  icon,
  href,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  icon?: ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-white/45">{label}</span>
        {icon && <span className={TONE_TEXT[tone]}>{icon}</span>}
      </div>
      <div className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-white">{typeof value === "number" ? formatNumber(value) : value}</div>
      {sub && <div className="mt-1 text-xs text-white/40">{sub}</div>}
    </>
  );
  return href ? (
    <Link href={href} className={`${surface} block p-4 transition hover:bg-white/[.06]`}>{body}</Link>
  ) : (
    <div className={`${surface} p-4`}>{body}</div>
  );
}

export function StatGrid({ children, cols = 4 }: { children: ReactNode; cols?: 2 | 3 | 4 | 5 | 6 }) {
  const map = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 xl:grid-cols-4", 5: "sm:grid-cols-3 xl:grid-cols-5", 6: "sm:grid-cols-3 xl:grid-cols-6" };
  return <div className={`grid grid-cols-2 gap-3 ${map[cols]}`}>{children}</div>;
}

/* ================================================================
   BADGES
================================================================ */

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium ${TONE_FILL[tone]}`}>{children}</span>;
}

const STATUS_TONES: Record<string, Tone> = {
  open: "warning", pending: "warning", new: "warning", unanswered: "warning", submitted: "warning", draft: "neutral", created: "neutral",
  in_progress: "info", reviewing: "info", reviewed: "info", answered: "success", scheduled: "info",
  resolved: "success", closed: "neutral", completed: "success", published: "success", sent: "success", issued: "success", paid: "success", approved: "success", active: "success", fixed: "success", healthy: "success", configured: "success",
  dismissed: "neutral", archived: "neutral", hidden: "danger", revoked: "danger", failed: "danger", refunded: "violet", declined: "danger", cancelled: "neutral", suspended: "danger", changes: "warning",
  admin: "violet", tutor: "info", researcher: "info", student: "neutral",
  degraded: "warning", unavailable: "danger", missing: "danger", not_configured: "neutral",
};

export function StatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="text-white/30">—</span>;
  return <Badge tone={STATUS_TONES[status] ?? "neutral"}>{humanize(status)}</Badge>;
}

/* ================================================================
   STATES
================================================================ */

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl bg-red-500/[.08] p-5 text-sm text-red-100 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-red-400/15 px-3 py-2 text-xs font-medium hover:bg-red-400/25">
          <RefreshCw className="h-3.5 w-3.5" />Try again
        </button>
      )}
    </div>
  );
}

export function LoadingState({ rows = 6 }: { rows?: number }) {
  return (
    <div className={`${surface} p-4`} aria-busy="true" aria-label="Loading">
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-9 animate-pulse rounded-lg bg-white/[.05]" style={{ animationDelay: `${i * 80}ms` }} />
        ))}
      </div>
    </div>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <Loader2 className={`${className} animate-spin`} />;
}

export function EmptyState({ title, message, action, icon }: { title?: string; message: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className={`${surface} flex flex-col items-center px-6 py-14 text-center`}>
      {icon && <div className="mb-3 text-white/25">{icon}</div>}
      {title && <p className="text-sm font-medium text-white/80">{title}</p>}
      <p className="mt-1 max-w-md text-sm text-white/45">{message}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ================================================================
   CONTROLS
================================================================ */

export function SearchBox({ value, onChange, placeholder = "Search…", delay = 300 }: { value: string; onChange: (v: string) => void; placeholder?: string; delay?: number }) {
  // Debounced: typing fires one request when the admin pauses, not one per key.
  const [text, setText] = useState(value);
  const latest = useRef(onChange);
  useEffect(() => { latest.current = onChange; });
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const t = setTimeout(() => latest.current(text), delay);
    return () => clearTimeout(t);
  }, [text, value, delay]);
  return (
    <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg bg-white/[.06] px-3 transition focus-within:bg-white/[.1] focus-within:ring-2 focus-within:ring-blue-500/40">
      <Search className="h-4 w-4 shrink-0 text-white/35" />
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/30"
      />
      {text && (
        <button type="button" aria-label="Clear search" onClick={() => { setText(""); onChange(""); }} className="text-white/35 hover:text-white">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </label>
  );
}

type ButtonVariant = "primary" | "default" | "ghost" | "danger" | "subtle";
const BUTTON: Record<ButtonVariant, string> = {
  primary: "bg-blue-600 text-white hover:bg-blue-500",
  default: "bg-white/[.08] text-white/85 hover:bg-white/[.13]",
  subtle: "bg-transparent text-white/60 hover:bg-white/[.07] hover:text-white",
  ghost: "bg-transparent text-white/60 hover:bg-white/[.07] hover:text-white",
  danger: "bg-red-500/15 text-red-200 hover:bg-red-500/25",
};

export function Button({
  children,
  onClick,
  type = "button",
  disabled,
  variant = "default",
  loading,
  href,
  size = "md",
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  variant?: ButtonVariant;
  loading?: boolean;
  href?: string;
  size?: "sm" | "md";
  title?: string;
}) {
  const cls = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 disabled:cursor-not-allowed disabled:opacity-40 ${size === "sm" ? "h-8 px-2.5 text-xs" : "h-10 px-3.5 text-[13px]"} ${BUTTON[variant]}`;
  if (href) return <Link href={href} className={cls} title={title}>{children}</Link>;
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading} className={cls} title={title}>
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function FilterTabs<V extends string>({
  value,
  onChange,
  options,
  label = "Filter",
}: {
  value: V;
  onChange: (v: V) => void;
  options: readonly { value: V; label: string; count?: number | null }[];
  label?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-white/[.04] p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${active ? "bg-white/[.12] text-white" : "text-white/50 hover:bg-white/[.06] hover:text-white/80"}`}
          >
            {o.label}
            {o.count != null && <span className={`tabular-nums ${active ? "text-white/60" : "text-white/30"}`}>{formatNumber(o.count)}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Select({
  value,
  onChange,
  options,
  label,
  disabled,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  options: readonly ({ value: string; label: string } | string)[];
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={`${selectClass} ${className}`}>
      {options.map((o) => {
        const opt = typeof o === "string" ? { value: o, label: humanize(o) } : o;
        return <option key={opt.value} value={opt.value}>{opt.label}</option>;
      })}
    </select>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium text-white/90">{label}</label>
        {description && <p className="mt-1 text-xs leading-5 text-white/45">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40 ${checked ? "bg-blue-600" : "bg-white/15"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
  );
}

export function Field({ label, children, required, hint, error }: { label: ReactNode; children: ReactNode; required?: boolean; hint?: ReactNode; error?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-white/60">
        {label}
        {required && <span className="text-red-300"> *</span>}
      </span>
      {children}
      {hint && !error && <span className="block text-xs text-white/35">{hint}</span>}
      {error && <span className="block text-xs text-red-300">{error}</span>}
    </label>
  );
}

/* ================================================================
   DATA TABLE
================================================================ */

export type AdminColumn<T> = {
  key: keyof T | string;
  label: string;
  render?: (row: T) => ReactNode;
  sortable?: boolean;
  align?: "left" | "right";
  className?: string;
};

export type SortState = { key: string; dir: "asc" | "desc" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows are arbitrary records
export function DataTable<T extends Record<string, any>>({
  rows,
  columns,
  keyField = "id",
  onSelect,
  loading,
  sort,
  onSort,
  emptyMessage = "Nothing matches these filters.",
  emptyTitle,
  selectedKey,
}: {
  rows: T[];
  columns: AdminColumn<T>[];
  keyField?: keyof T;
  onSelect?: (row: T) => void;
  loading?: boolean;
  sort?: SortState;
  onSort?: (s: SortState) => void;
  emptyMessage?: string;
  emptyTitle?: string;
  selectedKey?: string | null;
}) {
  if (loading && !rows.length) return <LoadingState />;
  if (!rows.length) return <EmptyState title={emptyTitle ?? "No records"} message={emptyMessage} />;
  return (
    <div className={`${surface} relative overflow-hidden`}>
      {loading && <div className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-blue-500/60" />}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left">
          <thead>
            <tr className="bg-white/[.025]">
              {columns.map((c) => {
                const key = String(c.key);
                const active = sort?.key === key;
                return (
                  <th key={key} scope="col" className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-[.08em] text-white/40 ${c.align === "right" ? "text-right" : ""}`}>
                    {c.sortable && onSort ? (
                      <button
                        type="button"
                        onClick={() => onSort({ key, dir: active && sort?.dir === "desc" ? "asc" : "desc" })}
                        className={`inline-flex items-center gap-1 uppercase hover:text-white ${active ? "text-white/80" : ""}`}
                      >
                        {c.label}
                        {active ? sort?.dir === "desc" ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" /> : null}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const k = String(r[keyField] ?? i);
              return (
                <tr
                  key={k}
                  onClick={onSelect ? () => onSelect(r) : undefined}
                  onKeyDown={onSelect ? (e) => { if (e.key === "Enter") onSelect(r); } : undefined}
                  tabIndex={onSelect ? 0 : undefined}
                  className={`${i % 2 ? "bg-white/[.012]" : ""} ${onSelect ? "cursor-pointer outline-none transition hover:bg-white/[.045] focus-visible:bg-white/[.06]" : ""} ${selectedKey === k ? "!bg-blue-500/10" : ""}`}
                >
                  {columns.map((c) => (
                    <td key={String(c.key)} className={`max-w-[380px] px-4 py-3 align-middle text-sm text-white/75 ${c.align === "right" ? "text-right tabular-nums" : ""} ${c.className ?? ""}`}>
                      {c.render ? c.render(r) : <span className="line-clamp-2">{r[c.key as string] === null || r[c.key as string] === undefined || r[c.key as string] === "" ? "—" : String(r[c.key as string])}</span>}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Pagination({ page, totalPages, onPage, total, pageSize }: { page: number; totalPages: number; onPage: (p: number) => void; total?: number; pageSize?: number }) {
  if (totalPages <= 1 && total === undefined) return null;
  const from = total !== undefined && pageSize ? Math.min(total, (page - 1) * pageSize + 1) : null;
  const to = total !== undefined && pageSize ? Math.min(total, page * pageSize) : null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-white/45">
      <span className="tabular-nums">
        {from !== null && total ? `${formatNumber(from)}–${formatNumber(to)} of ${formatNumber(total)}` : total === 0 ? "0 results" : `Page ${page} of ${Math.max(1, totalPages)}`}
      </span>
      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft className="h-3.5 w-3.5" />Previous</Button>
          <span className="px-2 tabular-nums">{page} / {totalPages}</span>
          <Button size="sm" variant="ghost" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next<ChevronRight className="h-3.5 w-3.5" /></Button>
        </div>
      )}
    </div>
  );
}

/* ================================================================
   OVERLAYS
================================================================ */

// Open overlays, newest last. Escape closes only the top one (a confirm
// dialog over a drawer must not close the drawer too).
const overlayStack: symbol[] = [];

function useEscape(onClose: () => void) {
  const latest = useRef(onClose);
  useEffect(() => { latest.current = onClose; });
  useEffect(() => {
    const me = Symbol("overlay");
    overlayStack.push(me);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || overlayStack[overlayStack.length - 1] !== me) return;
      e.stopImmediatePropagation();
      latest.current();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      const i = overlayStack.indexOf(me);
      if (i >= 0) overlayStack.splice(i, 1);
      document.body.style.overflow = overlayStack.length ? "hidden" : prev;
    };
  }, []);
}

export function Modal({ title, onClose, children, size = "md", footer }: { title: string; onClose: () => void; children: ReactNode; size?: "sm" | "md" | "lg"; footer?: ReactNode }) {
  useEscape(onClose);
  const width = size === "sm" ? "max-w-md" : size === "lg" ? "max-w-4xl" : "max-w-2xl";
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative flex max-h-[92vh] w-full ${width} flex-col overflow-hidden rounded-t-2xl bg-[#121722] shadow-2xl shadow-black/60 sm:rounded-2xl`}>
        <div className="flex items-center justify-between gap-4 bg-white/[.03] px-5 py-4">
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-white/45 hover:bg-white/10 hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 bg-white/[.03] px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ title, subtitle, onClose, children, footer, width = "max-w-xl" }: { title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: string }) {
  useEscape(onClose);
  return (
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true">
      <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <aside className={`relative flex h-full w-full ${width} flex-col bg-[#10141d] shadow-2xl shadow-black/60`}>
        <div className="flex items-start justify-between gap-4 bg-white/[.03] px-6 py-5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-white">{title}</h2>
            {subtitle && <div className="mt-1 text-xs text-white/45">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-white/45 hover:bg-white/10 hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-between gap-2 bg-white/[.03] px-6 py-4">{footer}</div>}
      </aside>
    </div>
  );
}

/* ================================================================
   DETAIL HELPERS
================================================================ */

export function KeyValue({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(110px,32%)_1fr] gap-x-4 gap-y-3 text-sm">
      {items.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-white/40">{k}</dt>
          <dd className="min-w-0 break-words text-white/80">{v === null || v === undefined || v === "" ? <span className="text-white/25">—</span> : v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CopyText({ value, display }: { value: string; display?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title="Copy"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1200); });
      }}
      className="group inline-flex max-w-full items-center gap-1.5 font-mono text-xs text-white/55 hover:text-white"
    >
      <span className="truncate">{display ?? value}</span>
      {copied ? <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-300" /> : <Copy className="h-3 w-3 shrink-0 opacity-0 transition group-hover:opacity-100" />}
    </button>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const initials = name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((p) => p.charAt(0)).join("").toUpperCase() || "?";
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const hues = ["bg-blue-500/25 text-blue-100", "bg-violet-500/25 text-violet-100", "bg-emerald-500/25 text-emerald-100", "bg-amber-500/25 text-amber-100", "bg-cyan-500/25 text-cyan-100", "bg-pink-500/25 text-pink-100"];
  const dim = size === "sm" ? "h-7 w-7 text-[10px]" : size === "lg" ? "h-14 w-14 text-lg" : "h-9 w-9 text-xs";
  return <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${dim} ${hues[hash % hues.length]}`}>{initials}</span>;
}

export type UserRef = { id: string; name: string | null; email: string | null } | null | undefined;

export function UserCell({ user, id }: { user?: UserRef; id?: string | null }) {
  if (!user && !id) return <span className="text-white/30">—</span>;
  const label = user?.name || user?.email || "Unknown user";
  const userId = user?.id || id || "";
  return (
    <Link href={`/admin/users/${userId}`} onClick={(e) => e.stopPropagation()} className="group flex min-w-0 items-center gap-2.5">
      <Avatar name={label} size="sm" />
      <span className="min-w-0">
        <span className="block truncate text-sm text-white/85 group-hover:text-blue-200">{label}</span>
        {user?.email && user.name && <span className="block truncate text-xs text-white/35">{user.email}</span>}
      </span>
    </Link>
  );
}

export function JsonDetails({ value, label = "Raw record" }: { value: unknown; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} className="text-xs font-medium text-blue-300/80 hover:text-blue-200">
        {open ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
      </button>
      {open && <pre className="mt-2 max-h-80 overflow-auto rounded-xl bg-black/30 p-4 font-mono text-[11px] leading-5 text-white/55">{JSON.stringify(value, null, 2)}</pre>}
    </div>
  );
}

export function ExportButton({ onExport, disabled }: { onExport: () => void | Promise<void>; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const { toast } = useAdminFeedback();
  return (
    <Button
      variant="default"
      disabled={disabled}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try { await onExport(); } catch (e) { toast(errorMessage(e, "Export failed."), "error"); } finally { setBusy(false); }
      }}
    >
      {!busy && <Download className="h-3.5 w-3.5" />}Export CSV
    </Button>
  );
}

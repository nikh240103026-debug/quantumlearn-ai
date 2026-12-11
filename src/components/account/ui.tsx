"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";

import { input as plainInput } from "@/components/ui/Plain";

/*
 * Building blocks for the account centre. Borderless: surfaces are separated
 * by fill and spacing. Written for the dark-drawn page; theme.css flips the
 * palette when the computer is set to light.
 */

export const inputClass = plainInput;
export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45";
export const quietButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-white/[.07] px-4 py-2.5 text-sm font-semibold text-white/85 transition hover:bg-white/[.13] disabled:cursor-not-allowed disabled:opacity-45";
export const dangerButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-45";
export const linkButton = "text-sm font-semibold text-blue-300 transition hover:text-blue-200 disabled:opacity-45";

export function Card({
  title,
  description,
  aside,
  children,
  id,
  tone = "default",
}: {
  title?: string;
  description?: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
  id?: string;
  tone?: "default" | "danger";
}) {
  return (
    <section id={id} className={`scroll-mt-28 rounded-2xl p-5 sm:p-6 ${tone === "danger" ? "bg-rose-500/[.08]" : "bg-white/[.04]"}`}>
      {(title || aside) && (
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 basis-64">
            {title && <h3 className={`text-base font-semibold ${tone === "danger" ? "text-rose-200" : "text-white"}`}>{title}</h3>}
            {description && <p className="mt-1 text-sm leading-6 text-white/55">{description}</p>}
          </div>
          {aside}
        </div>
      )}
      {children && <div className={title || aside ? "mt-5" : ""}>{children}</div>}
    </section>
  );
}

/** One line in a list: fill, not a rule, separates it from its neighbours. */
export function Row({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-xl bg-white/[.03] px-4 py-3.5 ${className}`}>{children}</div>;
}

export type Tone = "good" | "warn" | "bad" | "info" | "muted";

const BADGE: Record<Tone, string> = {
  good: "bg-emerald-400/15 text-emerald-300",
  warn: "bg-amber-400/15 text-amber-300",
  bad: "bg-rose-400/15 text-rose-300",
  info: "bg-blue-400/15 text-blue-300",
  muted: "bg-white/[.07] text-white/60",
};

export function Badge({ tone = "muted", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BADGE[tone]}`}>{children}</span>;
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-white/75">{label}</label>
      {children({ id, ...(hint || error ? { "aria-describedby": noteId } : {}), ...(error ? { "aria-invalid": true } : {}) })}
      {(error || hint) && (
        <p id={noteId} className={`mt-1.5 text-xs leading-5 ${error ? "text-rose-300" : "text-white/45"}`}>{error || hint}</p>
      )}
    </div>
  );
}

export function Switch({ checked, onChange, disabled, label }: { checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "bg-blue-600" : "bg-white/15"}`}
    >
      <span className={`absolute left-0 top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 ${checked ? "translate-x-[23px]" : "translate-x-[3px]"}`} />
    </button>
  );
}

export function ToggleRow({
  title,
  description,
  checked,
  onChange,
  locked,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange?: (checked: boolean) => void;
  /** Shown instead of a switch when the person can't change it. */
  locked?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl bg-white/[.03] px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white">{title}</p>
        <p className="mt-0.5 text-xs leading-5 text-white/50">{description}</p>
      </div>
      {locked ? <Badge tone="muted">{locked}</Badge> : <Switch checked={checked} onChange={(value) => onChange?.(value)} label={title} />}
    </div>
  );
}

export function Choice<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; title: string; body: string }>;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => !active && onChange(option.value)}
            className={`flex items-start gap-3 rounded-xl p-4 text-left transition-colors ${active ? "bg-blue-500/15" : "bg-white/[.03] hover:bg-white/[.07]"}`}
          >
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${active ? "bg-blue-500 text-white" : "bg-white/10"}`}>
              {active && <Check size={12} strokeWidth={3.5} />}
            </span>
            <span>
              <span className="block text-sm font-semibold text-white">{option.title}</span>
              <span className="mt-0.5 block text-xs leading-5 text-white/50">{option.body}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- dates */

export function timeAgo(value: string | null | undefined): string {
  const time = Date.parse(String(value));
  if (Number.isNaN(time)) return "";
  const seconds = (time - Date.now()) / 1000;
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

export function fullDate(value: string | null | undefined, withTime = false): string {
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  // Date-only text is the same on the server and in the browser (fixed
  // locale and zone), so it is safe to render before the page is live.
  return withTime
    ? date.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** Relative on first paint would differ between server and browser, so it fills in after mount. */
export function When({ value, className = "" }: { value: string | null | undefined; className?: string }) {
  const [label, setLabel] = useState("");
  useEffect(() => {
    const update = () => setLabel(timeAgo(value));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [value]);
  if (!value) return null;
  return (
    <time dateTime={value} title={label ? fullDate(value, true) : undefined} className={className} suppressHydrationWarning>
      {label || fullDate(value)}
    </time>
  );
}

/* --------------------------------------------------------------- toasts */

type ToastItem = { id: number; tone: "success" | "error"; text: string };
type Notify = { success: (text: string) => void; error: (text: string) => void };

const ToastContext = createContext<Notify>({ success: () => {}, error: () => {} });

export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((item) => item.id !== id)), []);
  const push = useCallback(
    (tone: ToastItem["tone"], text: string) => {
      const id = next.current++;
      setItems((list) => [...list.slice(-2), { id, tone, text }]);
      window.setTimeout(() => dismiss(id), tone === "error" ? 8000 : 4500);
    },
    [dismiss],
  );
  const api = useMemo<Notify>(() => ({ success: (text) => push("success", text), error: (text) => push("error", text) }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Phones: at the top, so a message never covers a dialog's buttons at the bottom. */}
      <div className="pointer-events-none fixed inset-x-4 top-20 z-[110] flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-5 sm:right-6 sm:top-auto sm:items-end">
        {items.map((item) => (
          <div
            key={item.id}
            role={item.tone === "error" ? "alert" : "status"}
            className="ql-palette-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-[#1a2030] px-4 py-3 text-sm text-white shadow-[0_18px_50px_-12px_rgba(0,0,0,0.7)]"
          >
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white ${item.tone === "success" ? "bg-emerald-500" : "bg-rose-600"}`}>
              {item.tone === "success" ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={3} />}
            </span>
            <span className="flex-1 leading-5">{item.text}</span>
            <button type="button" onClick={() => dismiss(item.id)} aria-label="Dismiss" className="text-white/45 hover:text-white">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/* --------------------------------------------------------------- dialog */

export function Dialog({
  title,
  children,
  onClose,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(panel.current?.querySelectorAll<HTMLElement>("button, [href], input, select, textarea") ?? []).filter(
        (element) => !element.hasAttribute("disabled"),
      );
    (focusable().find((element) => element.tagName === "INPUT") ?? focusable()[0])?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, [busy, onClose]);

  // Rendered on the body: inside the page, an animated parent would trap it
  // underneath fixed things like the cookie notice.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/65 p-4 backdrop-blur-sm sm:items-center" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} className="ql-palette-in max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-[#121722] p-6 text-white shadow-[0_30px_90px_-20px_rgba(0,0,0,0.9)]">
        <h3 id={titleId} className="text-lg font-semibold">{title}</h3>
        <div className="mt-3">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

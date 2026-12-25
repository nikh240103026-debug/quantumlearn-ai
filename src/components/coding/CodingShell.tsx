"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Bot, BookOpen, FolderCode, SquareTerminal, Trophy, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { syncCodingStorageOwner } from "@/lib/coding-storage";
import { ServerNotice } from "./ServerNotice";

/* ---------------------------------------------------------------- account */

export type AccountStatus = "loading" | "signed-in" | "signed-out";

const AccountContext = createContext<AccountStatus>("loading");

/**
 * Whether someone is signed in. Pages wait for this before reading
 * browser storage, because a different account's programs are cleared
 * first (see syncCodingStorageOwner).
 */
export function useCodingAccount() {
  return useContext(AccountContext);
}

/* ------------------------------------------------------------------- shell */

const SECTIONS = [
  { href: "/coding", label: "Playground", icon: SquareTerminal },
  { href: "/coding/tutorials", label: "Tutorials", icon: BookOpen },
  { href: "/coding/challenges", label: "Challenges", icon: Trophy },
  { href: "/coding/assistant", label: "Assistant", icon: Bot },
  { href: "/coding/history", label: "My code", icon: FolderCode },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/coding" ? pathname === "/coding" : pathname.startsWith(href);
}

export function CodingShell({
  children,
  actions,
  fill = false,
}: {
  children: ReactNode;
  actions?: ReactNode;
  /** On large screens, fit the page to the window like a desktop IDE. */
  fill?: boolean;
}) {
  const pathname = usePathname() ?? "/coding";
  const [account, setAccount] = useState<AccountStatus>("loading");

  useEffect(() => {
    let alive = true;

    createSupabaseBrowserClient()
      .auth.getSession()
      .then(({ data }) => {
        const userId = data.session?.user.id ?? null;
        syncCodingStorageOwner(userId);
        if (alive) setAccount(userId ? "signed-in" : "signed-out");
      })
      .catch(() => {
        if (alive) setAccount("signed-out");
      });

    return () => {
      alive = false;
    };
  }, []);

  return (
    <AccountContext.Provider value={account}>
      <div
        className={`flex flex-col bg-[#05070d] text-slate-100 ${
          fill ? "min-h-[calc(100dvh-73px)] lg:h-[calc(100dvh-73px)]" : "min-h-[calc(100dvh-73px)]"
        }`}
      >
        <div className="shrink-0 bg-[#080c16]">
          <div className="mx-auto flex max-w-[1680px] items-center gap-3 px-3 py-2 sm:px-5">
            <Link
              href="/coding"
              className="mr-1 hidden items-center gap-2.5 rounded-lg py-1 pr-2 md:flex"
              aria-label="Coding home"
            >
              <span className="qc-brand flex h-7 w-7 items-center justify-center rounded-lg font-mono text-[11px] font-bold text-white">
                {"</>"}
              </span>
              <span className="text-sm font-semibold tracking-tight text-white">Coding</span>
            </Link>

            <nav aria-label="Coding sections" className="-mx-1 flex min-w-0 flex-1 gap-1 overflow-x-auto px-1">
              {SECTIONS.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition ${
                      active ? "bg-white/[.08] text-white" : "text-slate-400 hover:bg-white/[.04] hover:text-slate-200"
                    }`}
                  >
                    <Icon size={15} className={active ? "text-indigo-300" : ""} />
                    {label}
                    {active && (
                      <span aria-hidden="true" className="qc-brand absolute inset-x-3 -bottom-2 h-[2px] rounded-full" />
                    )}
                  </Link>
                );
              })}
            </nav>

            {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
          </div>
          <ServerNotice />
        </div>

        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </AccountContext.Provider>
  );
}

/* ------------------------------------------------------------- small parts */

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded bg-white/[.08] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-slate-300">
      {children}
    </kbd>
  );
}

/** Shows ⌘ on Apple devices, Ctrl elsewhere. */
export function useModKey() {
  const [mod, setMod] = useState("Ctrl");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) setMod("⌘");
  }, []);
  return mod;
}

export function IconButton({
  label,
  onClick,
  children,
  disabled,
  active,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 ${
        active ? "bg-white/[.1] text-white" : "text-slate-400 hover:bg-white/[.07] hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

export function SignInNotice({ what = "run code" }: { what?: string }) {
  return (
    <div className="rounded-xl bg-indigo-400/[.08] p-4 text-sm leading-6 text-indigo-100">
      <p className="font-medium text-white">Sign in to {what}.</p>
      <p className="mt-1 text-indigo-100/75">
        Your code runs on our quantum simulator, which needs an account.{" "}
        <Link href="/login" className="font-medium text-indigo-200 underline underline-offset-4 hover:text-white">
          Sign in
        </Link>{" "}
        or{" "}
        <Link href="/signup" className="font-medium text-indigo-200 underline underline-offset-4 hover:text-white">
          create a free account
        </Link>
        .
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ toasts */

export interface ToastMessage {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const show = useCallback((text: string, action?: ToastMessage["action"]) => {
    window.clearTimeout(timer.current);
    setToast({ id: Date.now(), text, action });
    timer.current = window.setTimeout(() => setToast(null), action ? 6000 : 2600);
  }, []);

  const dismiss = useCallback(() => {
    window.clearTimeout(timer.current);
    setToast(null);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { toast, show, dismiss };
}

export function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[90] flex justify-center px-4">
      {toast && (
        <div
          key={toast.id}
          className="qc-toast pointer-events-auto flex items-center gap-3 rounded-xl bg-[#1a2033] py-2.5 pl-4 pr-2 text-sm text-slate-100 shadow-[0_18px_50px_-12px_rgba(0,0,0,.8)]"
        >
          <span>{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.run();
                onDismiss();
              }}
              className="rounded-lg px-2.5 py-1 text-sm font-semibold text-indigo-300 transition hover:bg-white/[.07] hover:text-indigo-200"
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[.07] hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ dialog */

export function Dialog({
  title,
  description,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // Runs once per opening: focus the first field, restore focus on close.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") closeRef.current();
    }
    window.addEventListener("keydown", onKey);
    const first = panelRef.current?.querySelector<HTMLElement>("input, textarea, button");
    first?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#020308]/80 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeRef.current();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`qc-toast flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-2xl bg-[#0d1220] shadow-[0_30px_80px_-20px_rgba(0,0,0,.9)] ${
          wide ? "max-w-4xl" : "max-w-md"
        }`}
      >
        <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
          <div>
            <h2 className="text-base font-semibold text-white">{title}</h2>
            {description && <p className="mt-1 text-sm text-slate-400">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 rounded-lg p-2 text-slate-400 transition hover:bg-white/[.07] hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-6 pb-6 pt-3">{children}</div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- helpers */

export function downloadPython(title: string, code: string) {
  const name =
    title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || "quantum_program";
  const url = URL.createObjectURL(new Blob([code], { type: "text/x-python" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.py`;
  link.click();
  URL.revokeObjectURL(url);
}

export function timeAgo(iso: string) {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (!Number.isFinite(seconds)) return "";
  if (seconds < 45) return "just now";
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "minute"],
    [24, "hour"],
    [7, "day"],
    [4.35, "week"],
    [12, "month"],
  ];
  let value = seconds / 60;
  for (const [size, unit] of steps) {
    if (Math.abs(value) < size) return format.format(-Math.round(value), unit);
    value /= size;
  }
  return format.format(-Math.round(value), "year");
}

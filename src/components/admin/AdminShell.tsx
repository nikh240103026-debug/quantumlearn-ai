"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity, Award, BarChart3, Bell, BookOpen, Bot, Bug, Building2, ChevronRight, CircleHelp, ClipboardList,
  CreditCard, ExternalLink, FileQuestion, FileText, Flag, FlaskConical, FolderOpen, GraduationCap, History,
  LayoutDashboard, LifeBuoy, LogOut, Megaphone, Menu, MessageSquare, Network, PlayCircle, Search, Settings,
  ShieldAlert, ShieldCheck, Star, Target, UserCheck, Users, X, type LucideIcon,
} from "lucide-react";

import { AdminFeedbackProvider, Avatar } from "@/components/admin/AdminUI";
import { ADMIN_NAV, findNavItem, type AdminIcon, type AdminNavItem, type AttentionKey } from "@/components/admin/nav";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

const ICONS: Record<AdminIcon, LucideIcon> = {
  Activity, Award, BarChart3, Bell, BookOpen, Bot, Bug, Building2, CircleHelp, ClipboardList, CreditCard,
  FileQuestion, FileText, Flag, FlaskConical, FolderOpen, GraduationCap, History, LayoutDashboard, LifeBuoy,
  Megaphone, MessageSquare, Network, PlayCircle, Settings, ShieldAlert, Star, Target, UserCheck, Users,
};

export type ShellAdmin = { name: string; email: string | null };
export type Attention = Partial<Record<AttentionKey, number>>;

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(href + "/");
}

export default function AdminShell({ admin, attention, maintenance, children }: { admin: ShellAdmin; attention: Attention; maintenance: boolean; children: ReactNode }) {
  const pathname = usePathname() || "/admin";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Close the phone menu whenever the page changes.
  useEffect(() => setMobileOpen(false), [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const current = findNavItem(pathname);

  return (
    <AdminFeedbackProvider>
      <div className="min-h-screen bg-[#07090f] text-white">
        <div className="flex min-h-screen">
          <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-[#0b0e16] lg:flex">
            <Brand />
            <NavList pathname={pathname} attention={attention} />
            <SidebarFooter admin={admin} />
          </aside>

          {mobileOpen && (
            <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation">
              <button type="button" aria-label="Close navigation" className="absolute inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
              <aside className="relative flex h-full w-[84vw] max-w-xs flex-col bg-[#0b0e16]">
                <div className="flex items-center justify-between pr-3">
                  <Brand />
                  <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation" className="rounded-md p-2 text-white/50 hover:bg-white/10"><X className="h-5 w-5" /></button>
                </div>
                <NavList pathname={pathname} attention={attention} />
                <SidebarFooter admin={admin} />
              </aside>
            </div>
          )}

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-40 flex h-14 items-center gap-3 bg-[#07090f]/90 px-4 backdrop-blur-xl sm:px-6 lg:px-10">
              <button type="button" onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-white/60 hover:bg-white/10 lg:hidden" aria-label="Open admin navigation">
                <Menu className="h-5 w-5" />
              </button>
              <nav aria-label="Location" className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex">
                <Link href="/admin" className="text-white/40 hover:text-white">Admin</Link>
                {current && current.item.href !== "/admin" && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5 text-white/20" />
                    <span className="text-white/40">{current.group.label}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-white/20" />
                    <Link href={current.item.href} className="truncate text-white/80 hover:text-white">{current.item.label}</Link>
                  </>
                )}
              </nav>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="flex h-9 items-center gap-2 rounded-lg bg-white/[.06] px-3 text-sm text-white/45 transition hover:bg-white/[.1] hover:text-white/70 sm:w-64"
                >
                  <Search className="h-4 w-4" />
                  <span className="hidden flex-1 text-left sm:inline">Jump to…</span>
                  <kbd className="hidden rounded bg-white/10 px-1.5 py-0.5 font-sans text-[10px] text-white/50 sm:inline">Ctrl K</kbd>
                </button>
                <Link href="/dashboard" className="hidden h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-white/50 transition hover:bg-white/[.07] hover:text-white md:flex">
                  <ExternalLink className="h-3.5 w-3.5" />View site
                </Link>
              </div>
            </header>

            {maintenance && (
              <div className="bg-amber-500/15 px-4 py-2 text-center text-xs font-medium text-amber-200 sm:px-6">
                {"Maintenance mode is on: learners can read the site but can't save anything. "}
                <Link href="/admin/settings" className="underline underline-offset-2 hover:text-amber-100">Change in Settings</Link>
              </div>
            )}

            {children}
          </div>
        </div>
        {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} attention={attention} />}
      </div>
    </AdminFeedbackProvider>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="flex h-16 items-center gap-3 px-5">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600">
        <ShieldCheck className="h-4 w-4 text-white" />
      </span>
      <span>
        <span className="block text-sm font-semibold tracking-tight">QuantumLearn</span>
        <span className="block text-[11px] text-white/40">Admin console</span>
      </span>
    </Link>
  );
}

function NavList({ pathname, attention }: { pathname: string; attention: Attention }) {
  return (
    <nav aria-label="Admin" className="flex-1 overflow-y-auto px-3 pb-6 pt-2">
      {ADMIN_NAV.map((group) => (
        <div key={group.label} className="mb-5">
          <p className="mb-1.5 px-3 text-[11px] font-medium text-white/30">{group.label}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.href}>
                <NavLink item={item} active={isActive(pathname, item.href)} count={item.attention ? attention[item.attention] : undefined} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function NavLink({ item, active, count }: { item: AdminNavItem; active: boolean; count?: number }) {
  const Icon = ICONS[item.icon] ?? LayoutDashboard;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition ${active ? "bg-blue-500/15 font-medium text-white" : "text-white/55 hover:bg-white/[.05] hover:text-white"}`}
    >
      <Icon className={`h-4 w-4 shrink-0 ${active ? "text-blue-300" : "text-white/35"}`} />
      <span className="flex-1 truncate">{item.label}</span>
      {!!count && count > 0 && (
        <span className="min-w-5 rounded-full bg-amber-500/20 px-1.5 text-center text-[11px] font-semibold tabular-nums text-amber-200" title={`${count} need attention`}>
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

function SidebarFooter({ admin }: { admin: ShellAdmin }) {
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    try {
      await createSupabaseBrowserClient().auth.signOut({ scope: "local" });
    } finally {
      window.location.assign("/login");
    }
  }
  return (
    <div className="bg-white/[.02] p-3">
      <div className="flex items-center gap-3 rounded-lg px-2 py-2">
        <Avatar name={admin.name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-white/85">{admin.name}</p>
          <p className="truncate text-[11px] text-white/35">{admin.email ?? "Administrator"}</p>
        </div>
        <button type="button" onClick={signOut} disabled={busy} title="Sign out" aria-label="Sign out" className="rounded-md p-1.5 text-white/40 transition hover:bg-white/10 hover:text-white disabled:opacity-40">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function CommandPalette({ onClose, attention }: { onClose: () => void; attention: Attention }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const items = useMemo(() => {
    const all = ADMIN_NAV.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label })));
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((i) => `${i.label} ${i.group} ${i.keywords ?? ""}`.toLowerCase().includes(q));
  }, [query]);

  useEffect(() => setIndex(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  function go(href: string) {
    onClose();
    router.push(href);
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Jump to a page">
      <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-[#121722] shadow-2xl shadow-black/60">
        <div className="flex items-center gap-3 bg-white/[.03] px-4">
          <Search className="h-4 w-4 text-white/40" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(items.length - 1, i + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(0, i - 1)); }
              else if (e.key === "Enter" && items[index]) go(items[index].href);
            }}
            placeholder="Jump to a page…"
            aria-label="Jump to a page"
            className="h-12 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/35"
          />
          <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/50">Esc</kbd>
        </div>
        <ul ref={listRef} className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-white/40">No page matches “{query}”.</li>}
          {items.map((item, i) => {
            const Icon = ICONS[item.icon] ?? LayoutDashboard;
            const count = item.attention ? attention[item.attention] : 0;
            return (
              <li key={item.href} data-index={i} role="option" aria-selected={i === index}>
                <button
                  type="button"
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => go(item.href)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${i === index ? "bg-blue-500/15 text-white" : "text-white/65"}`}
                >
                  <Icon className="h-4 w-4 text-white/40" />
                  <span className="flex-1">{item.label}</span>
                  {!!count && <span className="text-xs text-amber-200">{count} open</span>}
                  <span className="text-xs text-white/30">{item.group}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

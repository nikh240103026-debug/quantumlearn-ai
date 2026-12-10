"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Award, Bell, ChevronLeft, ChevronRight, LayoutDashboard, LogOut, Search, Settings } from "lucide-react";

import { PremiumBadge } from "@/components/masterclass/PremiumBadge";
import { NavFeature } from "./NavFeature";
import { NotificationList } from "./NotificationList";
import { isGroupActive, isRouteActive, navGroups, standaloneNavigation, type NavNotification } from "./navData";

type View = "main" | "notifications" | string;

/**
 * Full-screen phone menu. Tapping a section slides its pages in from the
 * right (with a Back button) instead of growing a long accordion.
 */
export function MobileNav({
  pathname,
  onClose,
  onSearch,
  onLogout,
  authLoading,
  userName,
  userEmail,
  notifications,
  notificationsLoading,
  unreadCount,
  onRead,
  onReadAll,
  startView = "main",
}: {
  pathname: string;
  onClose: () => void;
  onSearch: () => void;
  onLogout: () => void;
  authLoading: boolean;
  userName: string | null;
  userEmail: string | null;
  notifications: NavNotification[];
  notificationsLoading: boolean;
  unreadCount: number;
  onRead: (id: string) => void;
  onReadAll: () => void;
  startView?: View;
}) {
  const [view, setView] = useState<View>(startView);
  // The sub-view stays rendered while sliding back to the main list.
  const [subView, setSubView] = useState<View>(startView === "main" ? navGroups[0].name : startView);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sheetRef.current?.focus();
  }, []);

  function open(next: View) {
    setSubView(next);
    setView(next);
  }

  const group = navGroups.find((item) => item.name === subView);
  const displayName = userName || userEmail || "";

  return (
    <div
      ref={sheetRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Site menu"
      className="ql-nav-sheet fixed inset-x-0 bottom-0 top-[73px] z-40 overflow-hidden bg-[#05070d] outline-none xl:hidden"
    >
      <div
        className="flex h-full w-[200%] transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none"
        style={{ transform: view === "main" ? "translateX(0)" : "translateX(-50%)" }}
      >
        {/* ------------------------------------------------------ main list */}
        <div className="h-full w-1/2 overflow-y-auto px-4 pb-10 pt-4 sm:px-6" aria-hidden={view !== "main"} inert={view !== "main"}>
          {authLoading ? (
            <div className="h-[76px] animate-pulse rounded-2xl bg-white/[.04]" />
          ) : userEmail ? (
            <div className="ql-nav-rise flex items-center gap-3 rounded-2xl bg-white/[.04] p-3" style={{ "--i": 0 } as React.CSSProperties}>
              <Avatar name={displayName} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-white">{userName || "Your account"}</p>
                <p className="truncate text-[12px] text-white/45">{userEmail}</p>
              </div>
              <Link
                href="/dashboard"
                onClick={onClose}
                className="ql-nav-brand inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-white"
              >
                <LayoutDashboard size={15} />
                Dashboard
              </Link>
            </div>
          ) : null}

          <button
            type="button"
            onClick={onSearch}
            className="ql-nav-rise mt-3 flex w-full items-center gap-3 rounded-2xl bg-white/[.05] px-4 py-3.5 text-left text-[14px] text-white/50"
            style={{ "--i": 1 } as React.CSSProperties}
          >
            <Search size={17} />
            Search lessons, tools and pages
          </button>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {navGroups.map((item, index) => {
              const Icon = item.icon;
              const active = isGroupActive(pathname, item);
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => open(item.name)}
                  className={`ql-nav-rise group flex min-h-[112px] flex-col rounded-2xl p-4 text-left transition active:scale-[.98] ${
                    active ? "bg-indigo-400/[.14]" : "bg-white/[.04] hover:bg-white/[.07]"
                  }`}
                  style={{ "--i": index + 2 } as React.CSSProperties}
                >
                  <span className="flex w-full items-start justify-between">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${active ? "ql-nav-brand text-white" : "bg-white/[.06] text-white/80"}`}>
                      <Icon size={18} strokeWidth={1.8} />
                    </span>
                    <ChevronRight size={16} className="text-white/30 transition group-hover:translate-x-0.5 group-hover:text-white/60" />
                  </span>
                  <span className="mt-auto pt-3 text-[15px] font-semibold text-white">{item.name}</span>
                  <span className="mt-0.5 text-[12px] leading-4 text-white/45">{item.blurb}</span>
                </button>
              );
            })}
          </div>

          {userEmail && (
            <button
              type="button"
              onClick={() => open("notifications")}
              className="ql-nav-rise mt-2.5 flex w-full items-center gap-3 rounded-2xl bg-white/[.04] px-4 py-3.5 text-left"
              style={{ "--i": 6 } as React.CSSProperties}
            >
              <Bell size={18} className="text-white/70" />
              <span className="flex-1 text-[14px] font-medium text-white">Notifications</span>
              {unreadCount > 0 && (
                <span className="ql-nav-brand min-w-[22px] rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
              <ChevronRight size={16} className="text-white/30" />
            </button>
          )}

          <div className="ql-nav-rise mt-5 space-y-0.5" style={{ "--i": 7 } as React.CSSProperties}>
            {standaloneNavigation.map((item) => {
              const Icon = item.icon!;
              const active = isRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] transition ${
                    active ? "bg-white/[.07] text-white" : "text-white/70 hover:bg-white/[.04] hover:text-white"
                  }`}
                >
                  <Icon size={17} strokeWidth={1.8} />
                  {item.name}
                </Link>
              );
            })}
            {userEmail && (
              <>
                <Link
                  href="/certificates"
                  onClick={onClose}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] text-white/70 transition hover:bg-white/[.04] hover:text-white"
                >
                  <Award size={17} strokeWidth={1.8} />
                  Certificates
                </Link>
                <Link
                  href="/settings"
                  onClick={onClose}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] text-white/70 transition hover:bg-white/[.04] hover:text-white"
                >
                  <Settings size={17} strokeWidth={1.8} />
                  Settings
                </Link>
              </>
            )}
          </div>

          <div className="ql-nav-rise mt-6" style={{ "--i": 8 } as React.CSSProperties}>
            {authLoading ? null : userEmail ? (
              <button
                type="button"
                onClick={onLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/[.04] px-4 py-3 text-[14px] font-medium text-white/70 transition hover:bg-red-500/10 hover:text-red-300"
              >
                <LogOut size={16} />
                Log out
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={onClose}
                  className="flex items-center justify-center rounded-xl bg-white/[.06] px-4 py-3 text-[14px] font-semibold text-white/85 transition hover:bg-white/[.1]"
                >
                  Log In
                </Link>
                <Link
                  href="/signup"
                  onClick={onClose}
                  className="ql-nav-brand flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-[14px] font-semibold text-white"
                >
                  Get Started
                  <ArrowRight size={16} />
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* -------------------------------------------------- section pages */}
        <div className="flex h-full w-1/2 flex-col" aria-hidden={view === "main"} inert={view === "main"}>
          <div className="flex shrink-0 items-center gap-2 px-2 pt-3 sm:px-4">
            <button
              type="button"
              onClick={() => setView("main")}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-[14px] font-medium text-white/70 transition hover:bg-white/[.05] hover:text-white"
            >
              <ChevronLeft size={18} />
              Back
            </button>
          </div>

          {subView === "notifications" ? (
            <div className="min-h-0 flex-1 px-2 sm:px-4">
              <NotificationList
                notifications={notifications}
                loading={notificationsLoading}
                unreadCount={unreadCount}
                onRead={onRead}
                onReadAll={onReadAll}
                onNavigate={onClose}
              />
            </div>
          ) : group ? (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 sm:px-6">
              <h2 className="px-1 pt-2 text-2xl font-semibold tracking-tight text-white">{group.name}</h2>
              <p className="px-1 text-[13px] text-white/45">{group.blurb}</p>
              <div className="mt-4 space-y-1">
                {group.items.map((item, index) => {
                  const Icon = item.icon;
                  const active = isRouteActive(pathname, item.href);
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={onClose}
                      className={`${view === group.name ? "ql-nav-rise" : ""} flex items-center gap-3 rounded-xl p-3 transition ${
                        active ? "bg-indigo-400/[.13]" : "hover:bg-white/[.04]"
                      }`}
                      style={{ "--i": index } as React.CSSProperties}
                    >
                      {Icon && (
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${active ? "ql-nav-brand text-white" : "bg-white/[.05] text-white/70"}`}>
                          <Icon size={18} strokeWidth={1.8} />
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1.5 text-[14.5px] font-medium text-white">
                          {item.name}
                          {item.premium && <PremiumBadge size="xs" />}
                        </span>
                        {item.description && <span className="block text-[12.5px] leading-[18px] text-white/45">{item.description}</span>}
                      </span>
                    </Link>
                  );
                })}
              </div>
              <div className="mt-5 h-[260px]">
                <NavFeature group={group.name} onNavigate={onClose} />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const letter = (name || "?").charAt(0).toUpperCase();
  return (
    <span className={`ql-nav-avatar relative inline-flex shrink-0 rounded-full p-[2px] ${size === "lg" ? "h-11 w-11" : "h-8 w-8"}`}>
      <span
        className={`flex h-full w-full items-center justify-center rounded-full bg-[#0d1220] font-semibold text-white ${
          size === "lg" ? "text-[16px]" : "text-[13px]"
        }`}
      >
        {letter}
      </span>
    </span>
  );
}

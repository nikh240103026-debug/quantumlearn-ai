"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { ArrowRight, Award, Bell, ChevronDown, Crown, LayoutDashboard, LogOut, Search, Settings } from "lucide-react";

import { PremiumBadge } from "@/components/masterclass/PremiumBadge";
import { forgetMembership, useMembership } from "@/components/premium/premium-client";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { openCommandPalette } from "@/components/layout/CommandPalette";
import { Avatar, MobileNav } from "./nav/MobileNav";
import { NavFeature } from "./nav/NavFeature";
import { NotificationList } from "./nav/NotificationList";
import {
  isGroupActive,
  isRouteActive,
  navGroups,
  standaloneNavigation,
  type NavGroup,
  type NavNotification,
} from "./nav/navData";

function displayNameOf(user: User | null | undefined) {
  return (
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.user_metadata?.display_name ||
    user?.email?.split("@")[0] ||
    null
  );
}

type Pill = { x: number; width: number; visible: boolean };
type Panel = { left: number; width: number; fresh: boolean; dir: "left" | "right" };

const OPEN_DELAY = 70;
const CLOSE_DELAY = 170;

export function Navbar() {
  const pathname = usePathname() ?? "/";

  /* ------------------------------------------------------------ account */

  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [notifications, setNotifications] = useState<NavNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const unreadCount = notifications.filter((notification) => !notification.read).length;

  /* -------------------------------------------------------------- menus */

  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>({ left: 0, width: 640, fresh: true, dir: "right" });
  const [panelHeight, setPanelHeight] = useState<number | null>(null);
  const [pill, setPill] = useState<Pill>({ x: 0, width: 0, visible: false });
  const [accountOpen, setAccountOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileView, setMobileView] = useState("main");

  const headerRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLElement | null>>({});
  const panelRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const openGroupRef = useRef<string | null>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const resizeObserver = useRef<ResizeObserver | null>(null);
  const pointerInRow = useRef(false);
  const rowRef = useRef<HTMLUListElement>(null);

  // Close everything when the page changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpenGroup(null);
    setAccountOpen(false);
    setNotificationsOpen(false);
    setMobileOpen(false);
    setPill((current) => ({ ...current, visible: false }));
  }

  useEffect(() => {
    openGroupRef.current = openGroup;
  }, [openGroup]);

  /* -------------------------------------------------------- auth state */

  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!mounted) return;

      setUserEmail(user?.email ?? null);
      setUserName(displayNameOf(user));
      setAuthLoading(false);
    }

    void loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      // Someone else's plan must not stay on screen.
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") forgetMembership();

      const user = session?.user;
      setUserEmail(user?.email ?? null);
      setUserName(displayNameOf(user));
      setAuthLoading(false);

      if (!user) {
        setNotifications([]);
        setNotificationsOpen(false);
        setAccountOpen(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  /* ------------------------------------------------------ notifications */

  useEffect(() => {
    if (!userEmail) {
      setNotifications([]);
      return;
    }

    let mounted = true;

    async function loadNotifications(showLoading = false) {
      if (showLoading) setNotificationsLoading(true);

      try {
        const response = await fetch("/api/dashboard/notifications", {
          method: "GET",
          cache: "no-store",
        });

        if (!response.ok) throw new Error("Unable to load notifications.");

        const data = await response.json();
        if (!mounted) return;

        setNotifications(Array.isArray(data?.notifications) ? data.notifications : []);
      } catch (error) {
        console.error("Notification loading failed:", error);
      } finally {
        if (mounted && showLoading) setNotificationsLoading(false);
      }
    }

    void loadNotifications(true);

    // Poll every 30 s, but not while the tab is in the background.
    const interval = window.setInterval(() => {
      if (!document.hidden) void loadNotifications(false);
    }, 30_000);

    function onVisible() {
      if (!document.hidden) void loadNotifications(false);
    }
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      mounted = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userEmail]);

  async function markNotificationRead(id: string) {
    const notification = notifications.find((item) => item.id === id);
    if (!notification || notification.read) return;

    setNotifications((current) =>
      current.map((item) => (item.id === id ? { ...item, read: true, readAt: new Date().toISOString() } : item)),
    );

    try {
      const response = await fetch("/api/dashboard/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      if (!response.ok) throw new Error("Unable to mark notification as read.");
    } catch (error) {
      console.error("Mark notification read failed:", error);
      setNotifications((current) =>
        current.map((item) => (item.id === id ? { ...item, read: false, readAt: null } : item)),
      );
    }
  }

  async function markAllNotificationsRead() {
    if (unreadCount === 0) return;

    const previous = notifications;

    setNotifications((current) =>
      current.map((item) => ({ ...item, read: true, readAt: item.readAt ?? new Date().toISOString() })),
    );

    try {
      const response = await fetch("/api/dashboard/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });

      if (!response.ok) throw new Error("Unable to mark all notifications as read.");
    } catch (error) {
      console.error("Mark all notifications read failed:", error);
      setNotifications(previous);
    }
  }

  async function handleLogout() {
    closeAll();

    // This device only ("global" would end every session on every device;
    // Settings → Security has that as its own button).
    const { error } = await supabase.auth.signOut({ scope: "local" });

    if (error) {
      // The local session is cleared even when the server call fails.
      console.error("Logout failed:", error);
    }

    setUserEmail(null);
    setUserName(null);
    setNotifications([]);

    window.location.assign("/");
  }

  /* ----------------------------------------------- scroll: depth + progress */

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    let frame = 0;
    let idle: number | undefined;

    function update() {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      header!.style.setProperty("--nav-progress", progress.toFixed(4));
      header!.dataset.scrolled = String(window.scrollY > 4);
    }

    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
      header!.dataset.scrolling = "true";
      window.clearTimeout(idle);
      idle = window.setTimeout(() => {
        header!.dataset.scrolling = "false";
      }, 900);
    }

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      window.clearTimeout(idle);
    };
  }, []);

  /* --------------------------------------- Escape, outside click, resize */

  const closeAll = useCallback(() => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    setOpenGroup(null);
    setAccountOpen(false);
    setNotificationsOpen(false);
    setMobileOpen(false);
    setPill((current) => ({ ...current, visible: false }));
  }, []);

  const anythingOpen = Boolean(openGroup) || accountOpen || notificationsOpen || mobileOpen;

  useEffect(() => {
    if (!anythingOpen) return;

    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // Put focus back on the control that opened the menu.
      const returnTo = openGroupRef.current
        ? triggerRefs.current[openGroupRef.current]
        : accountOpen
          ? accountButtonRef.current
          : notificationsOpen
            ? bellRef.current
            : burgerRef.current;
      closeAll();
      returnTo?.focus();
    }

    function onPointerDown(event: globalThis.PointerEvent) {
      if (!(event.target as HTMLElement)?.closest?.("[data-site-nav]")) closeAll();
    }

    function onResize() {
      setOpenGroup(null);
    }

    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onResize);
    };
  }, [anythingOpen, accountOpen, notificationsOpen, closeAll]);

  // The page behind the phone menu shouldn't scroll.
  useEffect(() => {
    if (!mobileOpen) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [mobileOpen]);

  useEffect(
    () => () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
      resizeObserver.current?.disconnect();
    },
    [],
  );

  /* ------------------------------------------------- desktop mega panel */

  // Measured against the row (each item's own wrapper is positioned too).
  function movePill(element: HTMLElement | null) {
    const row = rowRef.current;
    if (!element || !row) return;
    const box = element.getBoundingClientRect();
    setPill({ x: box.left - row.getBoundingClientRect().left, width: box.width, visible: true });
  }

  function showGroup(name: string) {
    const trigger = triggerRefs.current[name];
    const header = headerRef.current;
    const group = navGroups.find((item) => item.name === name);
    if (!trigger || !header || !group) return;

    const headerBox = header.getBoundingClientRect();
    const triggerBox = trigger.getBoundingClientRect();
    const width = Math.min(group.width, headerBox.width - 32);
    const center = triggerBox.left + triggerBox.width / 2 - headerBox.left;
    const left = Math.round(Math.min(Math.max(center - width / 2, 16), headerBox.width - width - 16));

    const current = openGroupRef.current;
    const from = current ? navGroups.findIndex((item) => item.name === current) : -1;
    const to = navGroups.indexOf(group);

    if (!current) setPanelHeight(null);
    setPanel({ left, width, fresh: !current, dir: to >= from ? "right" : "left" });
    setOpenGroup(name);
    openGroupRef.current = name;
    setAccountOpen(false);
    setNotificationsOpen(false);
    movePill(trigger);
  }

  function hoverGroup(event: PointerEvent, name: string) {
    if (event.pointerType !== "mouse") return;
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(openTimer.current);
    if (openGroupRef.current) {
      if (openGroupRef.current !== name) showGroup(name);
      return;
    }
    openTimer.current = window.setTimeout(() => showGroup(name), OPEN_DELAY);
  }

  function leaveSoon(event?: PointerEvent) {
    if (event && event.pointerType !== "mouse") return;
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setOpenGroup(null);
      openGroupRef.current = null;
      if (!pointerInRow.current) setPill((current) => ({ ...current, visible: false }));
    }, CLOSE_DELAY);
  }

  function stayOpen() {
    window.clearTimeout(closeTimer.current);
  }

  function focusFirstPanelLink() {
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>("a")?.focus());
  }

  // Measure the panel's contents so its height can animate between sections.
  const measurePanel = useCallback((element: HTMLDivElement | null) => {
    resizeObserver.current?.disconnect();
    if (!element) return;
    const observer = new ResizeObserver(() => setPanelHeight(element.offsetHeight));
    observer.observe(element);
    resizeObserver.current = observer;
  }, []);

  const activeGroup = navGroups.find((group) => group.name === openGroup) ?? null;
  const displayName = userName || userEmail || "";
  // Members of a plan see the bar in its colours throughout the site.
  const membership = useMembership(Boolean(userEmail));
  const tier = membership?.tier ?? null;
  const membershipUntil = membership?.until ?? null;

  /* -------------------------------------------------------------- render */

  return (
    <>
      <header
        ref={headerRef}
        data-site-nav
        data-premium={tier ?? undefined}
        className="ql-nav-bar sticky top-0 z-50 h-[73px] text-white"
      >
        <nav className="flex h-full w-full items-center px-5 sm:px-8 lg:px-10 xl:px-12" aria-label="Main navigation">
          {/* LOGO */}
          <Link href="/" className="ql-nav-home flex shrink-0 items-center gap-3 rounded-xl pr-4 min-[1700px]:pr-8" aria-label="QuantumLearn AI home">
            <img src="/images/quantumlearn-logo.png" alt="" className="ql-nav-logo h-9 w-9 object-contain" />
            <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight text-white">
              QuantumLearn{" "}
              {tier ? (
                <span className="ql-nav-wordmark-premium">{tier === "pro" ? "Pro" : "Premium"}</span>
              ) : (
                <span className="ql-nav-wordmark">AI</span>
              )}
            </span>
          </Link>

          {/* CENTER: sections with a gliding hover pill */}
          <div className="hidden h-full min-w-0 flex-1 items-center justify-center px-2 xl:flex">
            <ul
              ref={rowRef}
              className="relative flex h-full items-center gap-0.5"
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") pointerInRow.current = true;
              }}
              onPointerLeave={(event) => {
                if (event.pointerType !== "mouse") return;
                pointerInRow.current = false;
                if (!openGroupRef.current) setPill((current) => ({ ...current, visible: false }));
              }}
            >
              <span
                aria-hidden="true"
                className="ql-nav-pill pointer-events-none absolute left-0 top-1/2 h-10 rounded-xl bg-white/[.07]"
                style={{
                  width: pill.width,
                  transform: `translate(${pill.x}px, -50%)`,
                  opacity: pill.visible ? 1 : 0,
                }}
              />

              {navGroups.map((group) => (
                <GroupTrigger
                  key={group.name}
                  group={group}
                  pathname={pathname}
                  open={openGroup === group.name}
                  setRef={(element) => {
                    triggerRefs.current[group.name] = element;
                  }}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") movePill(triggerRefs.current[group.name]);
                    hoverGroup(event, group.name);
                  }}
                  onPointerLeave={leaveSoon}
                  onToggle={(viaKeyboard) => {
                    if (openGroupRef.current === group.name) {
                      setOpenGroup(null);
                      openGroupRef.current = null;
                      return;
                    }
                    showGroup(group.name);
                    if (viaKeyboard) focusFirstPanelLink();
                  }}
                  onArrowDown={() => {
                    showGroup(group.name);
                    focusFirstPanelLink();
                  }}
                />
              ))}

              {standaloneNavigation.map((item) => {
                const active = isRouteActive(pathname, item.href);
                return (
                  <li key={item.href} className={`relative h-full items-center ${item.wideOnly ? "hidden min-[1600px]:flex" : "flex"}`}>
                    <Link
                      href={item.href}
                      ref={(element) => {
                        triggerRefs.current[item.href] = element;
                      }}
                      onPointerEnter={(event) => {
                        if (event.pointerType !== "mouse") return;
                        movePill(triggerRefs.current[item.href]);
                        leaveSoon(event);
                      }}
                      aria-current={active ? "page" : undefined}
                      className={`relative z-[1] whitespace-nowrap rounded-xl px-2.5 py-2.5 text-[14px] font-medium transition-colors min-[1360px]:px-3 min-[1700px]:px-3.5 ${
                        active ? "text-white" : "text-white/60 hover:text-white"
                      }`}
                    >
                      {item.name}
                    </Link>
                    {active && <ActiveMark />}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* RIGHT (desktop) */}
          <div className="hidden shrink-0 items-center gap-1.5 xl:flex">
            <button
              type="button"
              onClick={() => {
                closeAll();
                openCommandPalette();
              }}
              aria-label="Search pages (Ctrl+K)"
              className="flex h-10 items-center gap-2 rounded-xl bg-white/[.05] px-3 text-[13px] text-white/50 transition hover:bg-white/[.09] hover:text-white"
            >
              <Search size={15} />
              <span className="hidden min-[1700px]:inline">Search</span>
              <kbd className="hidden rounded-md bg-white/[.08] px-1.5 py-0.5 font-mono text-[10.5px] text-white/50 min-[1700px]:inline">
                Ctrl K
              </kbd>
            </button>

            {authLoading ? (
              <div className="h-10 w-40 animate-pulse rounded-xl bg-white/[.05]" />
            ) : userEmail ? (
              <>
                {/* Notifications */}
                <div className="relative">
                  <button
                    ref={bellRef}
                    type="button"
                    onClick={() => {
                      setNotificationsOpen((open) => !open);
                      setAccountOpen(false);
                      setOpenGroup(null);
                    }}
                    className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition ${
                      notificationsOpen ? "bg-white/[.1] text-white" : "text-white/65 hover:bg-white/[.06] hover:text-white"
                    }`}
                    aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
                    aria-expanded={notificationsOpen}
                    aria-haspopup="dialog"
                  >
                    <Bell size={18} strokeWidth={1.8} />
                    {unreadCount > 0 && (
                      <span
                        key={unreadCount}
                        className="ql-nav-brand ql-nav-ping absolute right-1 top-1 flex min-w-[17px] items-center justify-center rounded-full px-1 text-[9.5px] font-bold leading-[17px] text-white ring-2 ring-[#05070d]"
                      >
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </button>

                  {notificationsOpen && (
                    <div
                      role="dialog"
                      aria-label="Notifications"
                      className="ql-nav-pop absolute right-0 top-[calc(100%+14px)] z-50 flex max-h-[540px] w-[400px] flex-col overflow-hidden rounded-2xl bg-[#0c111e] shadow-[0_30px_80px_-20px_rgba(0,0,0,.95)]"
                    >
                      <NotificationList
                        notifications={notifications}
                        loading={notificationsLoading}
                        unreadCount={unreadCount}
                        onRead={(id) => void markNotificationRead(id)}
                        onReadAll={() => void markAllNotificationsRead()}
                        onNavigate={closeAll}
                      />
                    </div>
                  )}
                </div>

                <Link
                  href="/dashboard"
                  aria-current={isRouteActive(pathname, "/dashboard") ? "page" : undefined}
                  className={`inline-flex h-10 items-center gap-2 rounded-xl px-3 text-[14px] font-medium transition ${
                    isRouteActive(pathname, "/dashboard")
                      ? "bg-white/[.1] text-white"
                      : "text-white/65 hover:bg-white/[.06] hover:text-white"
                  }`}
                >
                  <LayoutDashboard size={16} strokeWidth={1.8} />
                  Dashboard
                </Link>

                {/* Account */}
                <div className="relative">
                  <button
                    ref={accountButtonRef}
                    type="button"
                    onClick={() => {
                      setAccountOpen((open) => !open);
                      setNotificationsOpen(false);
                      setOpenGroup(null);
                    }}
                    className={`flex h-10 max-w-[200px] items-center gap-2 rounded-xl pl-1.5 pr-2.5 transition ${
                      accountOpen ? "bg-white/[.1]" : "hover:bg-white/[.06]"
                    }`}
                    aria-label="Open account menu"
                    aria-expanded={accountOpen}
                    aria-haspopup="menu"
                  >
                    <span className="relative inline-flex">
                      <Avatar name={displayName} />
                      {tier && <MemberCrown tier={tier} />}
                    </span>
                    <span className="hidden max-w-[110px] truncate text-[14px] font-medium text-white min-[1440px]:inline">{displayName}</span>
                    <ChevronDown size={14} className={`shrink-0 text-white/40 transition-transform ${accountOpen ? "rotate-180" : ""}`} />
                  </button>

                  {accountOpen && (
                    <div
                      role="menu"
                      aria-label="Account"
                      className="ql-nav-pop absolute right-0 top-[calc(100%+14px)] z-50 w-64 overflow-hidden rounded-2xl bg-[#0c111e] p-2 shadow-[0_30px_80px_-20px_rgba(0,0,0,.95)]"
                    >
                      <div className="flex items-center gap-3 rounded-xl bg-white/[.04] p-3">
                        <Avatar name={displayName} size="lg" />
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-white">{userName || "Your account"}</p>
                          <p className="truncate text-[12px] text-white/45">{userEmail}</p>
                        </div>
                      </div>
                      {tier && (
                        <Link
                          href="/settings#billing"
                          role="menuitem"
                          onClick={closeAll}
                          className={`mt-1.5 flex items-center gap-3 rounded-xl px-3 py-2.5 transition ${
                            tier === "pro"
                              ? "bg-gradient-to-r from-fuchsia-500/20 via-violet-500/10 to-amber-500/15 hover:from-fuchsia-500/30"
                              : "bg-gradient-to-r from-amber-500/20 to-amber-400/[.06] hover:from-amber-500/30"
                          }`}
                        >
                          <Crown size={16} strokeWidth={2} className={tier === "pro" ? "text-fuchsia-200" : "text-amber-300"} />
                          <span className="min-w-0">
                            <span className="block text-[13.5px] font-semibold text-white">{tier === "pro" ? "Premium Pro" : "Premium"}</span>
                            {membershipUntil && <span className="block text-[11.5px] text-white/55">Active until {untilDay(membershipUntil)}</span>}
                          </span>
                        </Link>
                      )}
                      <div className="mt-1.5 space-y-0.5">
                        {[
                          { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
                          { href: "/certificates", label: "Certificates", Icon: Award },
                          { href: "/settings", label: "Settings", Icon: Settings },
                        ].map(({ href, label, Icon }) => (
                          <Link
                            key={href}
                            href={href}
                            role="menuitem"
                            onClick={closeAll}
                            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] text-white/75 transition hover:bg-white/[.06] hover:text-white"
                          >
                            <Icon size={16} strokeWidth={1.8} />
                            {label}
                          </Link>
                        ))}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleLogout()}
                          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] text-white/75 transition hover:bg-red-500/10 hover:text-red-300"
                        >
                          <LogOut size={16} strokeWidth={1.8} />
                          Log out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex h-10 items-center rounded-xl px-3.5 text-[14px] font-semibold text-white/75 transition hover:bg-white/[.06] hover:text-white"
                >
                  Log In
                </Link>
                <Link
                  href="/signup"
                  className="ql-nav-cta inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold text-white"
                >
                  Get Started
                  <ArrowRight size={16} />
                </Link>
              </>
            )}
          </div>

          {/* RIGHT (phones and tablets) */}
          <div className="ml-auto flex items-center gap-1 xl:hidden">
            <button
              type="button"
              onClick={() => {
                closeAll();
                openCommandPalette();
              }}
              aria-label="Search pages"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/[.07] hover:text-white"
            >
              <Search size={19} />
            </button>
            {userEmail && (
              <button
                type="button"
                onClick={() => {
                  setMobileView("notifications");
                  setMobileOpen(true);
                }}
                aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
                className="relative flex h-10 w-10 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/[.07] hover:text-white"
              >
                <Bell size={19} strokeWidth={1.8} />
                {unreadCount > 0 && (
                  <span className="ql-nav-brand absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#05070d]" />
                )}
              </button>
            )}
            <button
              ref={burgerRef}
              type="button"
              onClick={() => {
                setMobileView("main");
                setMobileOpen((open) => !open);
              }}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              className="ql-nav-burger flex h-10 w-10 flex-col items-center justify-center gap-[4px] rounded-xl bg-white/[.06] transition hover:bg-white/[.1]"
            >
              <span className="block h-[1.5px] w-[18px] rounded-full bg-white" />
              <span className="block h-[1.5px] w-[18px] rounded-full bg-white" />
              <span className="block h-[1.5px] w-[18px] rounded-full bg-white" />
            </button>
          </div>
        </nav>

        {/* The one panel that reshapes itself between sections */}
        {activeGroup && (
          <div
            ref={panelRef}
            data-fresh={panel.fresh}
            className="ql-nav-panel absolute left-0 top-full z-50 hidden pt-1.5 xl:block"
            style={
              {
                width: panel.width,
                transform: `translateX(${panel.left}px)`,
                "--panel-x": `translateX(${panel.left}px)`,
              } as CSSProperties
            }
            onPointerEnter={(event) => event.pointerType === "mouse" && stayOpen()}
            onPointerLeave={leaveSoon}
          >
            {/* Not "ql-nav-panel": its opening animation moves by --panel-x,
                which this box would inherit and be pushed right a second time. */}
            <div
              className="ql-nav-panel-body overflow-hidden rounded-2xl bg-[#0b101c] shadow-[0_40px_90px_-30px_rgba(0,0,0,.95)]"
              style={{ height: panelHeight ?? undefined }}
            >
              <div ref={measurePanel}>
                <PanelContent
                  key={activeGroup.name}
                  group={activeGroup}
                  pathname={pathname}
                  direction={panel.fresh ? null : panel.dir}
                  onNavigate={closeAll}
                />
              </div>
            </div>
          </div>
        )}

        {/* Reading progress while scrolling */}
        <span aria-hidden="true" className="ql-nav-progress pointer-events-none absolute inset-x-0 bottom-0 h-[2px]" />
      </header>

      {mobileOpen && (
        <div data-site-nav>
          <MobileNav
            key={mobileView}
            startView={mobileView}
            pathname={pathname}
            onClose={() => setMobileOpen(false)}
            onSearch={() => {
              closeAll();
              openCommandPalette();
            }}
            onLogout={() => void handleLogout()}
            authLoading={authLoading}
            userName={userName}
            userEmail={userEmail}
            notifications={notifications}
            notificationsLoading={notificationsLoading}
            unreadCount={unreadCount}
            onRead={(id) => void markNotificationRead(id)}
            onReadAll={() => void markAllNotificationsRead()}
          />
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------- pieces */

function ActiveMark() {
  return (
    <span
      aria-hidden="true"
      className="ql-nav-brand pointer-events-none absolute bottom-0 left-1/2 h-[3px] w-6 -translate-x-1/2 rounded-t-full"
    />
  );
}

function GroupTrigger({
  group,
  pathname,
  open,
  setRef,
  onPointerEnter,
  onPointerLeave,
  onToggle,
  onArrowDown,
}: {
  group: NavGroup;
  pathname: string;
  open: boolean;
  setRef: (element: HTMLButtonElement | null) => void;
  onPointerEnter: (event: PointerEvent) => void;
  onPointerLeave: (event: PointerEvent) => void;
  onToggle: (viaKeyboard: boolean) => void;
  onArrowDown: () => void;
}) {
  const Icon = group.icon;
  const active = isGroupActive(pathname, group);

  return (
    <li className="relative flex h-full items-center" onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <button
        ref={setRef}
        type="button"
        onClick={(event) => onToggle(event.detail === 0)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            onArrowDown();
          }
        }}
        aria-expanded={open}
        aria-haspopup="true"
        className={`relative z-[1] inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2.5 text-[14px] font-medium transition-colors min-[1360px]:px-3 min-[1700px]:px-3.5 ${
          active || open ? "text-white" : "text-white/60 hover:text-white"
        }`}
      >
        <Icon size={16} strokeWidth={1.8} className="hidden min-[1700px]:block" />
        {group.name}
        <ChevronDown
          size={14}
          className={`text-white/40 transition-transform duration-300 ${open ? "rotate-180 text-white/70" : ""}`}
        />
      </button>
      {active && <ActiveMark />}
    </li>
  );
}

function PanelContent({
  group,
  pathname,
  direction,
  onNavigate,
}: {
  group: NavGroup;
  pathname: string;
  direction: "left" | "right" | null;
  onNavigate: () => void;
}) {
  const twoColumns = group.items.length > 5;
  const animation = direction === "right" ? "ql-nav-from-right" : direction === "left" ? "ql-nav-from-left" : "";

  return (
    <div className={animation}>
      <div className="flex gap-2 p-2">
        <ul className={`grid min-w-0 flex-1 content-start gap-0.5 ${twoColumns ? "grid-cols-2" : "grid-cols-1"}`}>
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);
            return (
              <li key={item.name}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={`group/item flex items-start gap-3 rounded-xl p-3 outline-offset-[-2px] transition ${
                    active ? "bg-indigo-400/[.12]" : "hover:bg-white/[.05] focus-visible:bg-white/[.05]"
                  }`}
                >
                  {Icon && (
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] transition ${
                        active
                          ? "ql-nav-brand text-white"
                          : "bg-white/[.05] text-white/55 group-hover/item:bg-white/[.1] group-hover/item:text-white"
                      }`}
                    >
                      <Icon size={17} strokeWidth={1.8} />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-medium text-white">
                      {item.name}
                      {item.premium && <PremiumBadge size="xs" />}
                    </span>
                    {item.description && (
                      <span className="mt-0.5 block text-[12px] leading-[17px] text-white/45">{item.description}</span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="w-[232px] shrink-0">
          <NavFeature group={group.name} onNavigate={onNavigate} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 bg-white/[.025] px-5 py-2.5 text-[12px] text-white/40">
        <span>{group.blurb}</span>
        <button
          type="button"
          onClick={() => {
            onNavigate();
            openCommandPalette();
          }}
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1 transition hover:bg-white/[.06] hover:text-white"
        >
          Looking for something else?
          <kbd className="rounded-md bg-white/[.08] px-1.5 py-0.5 font-mono text-[10.5px] text-white/60">Ctrl K</kbd>
        </button>
      </div>
    </div>
  );
}

/** The small crown on a member's avatar: gold for Premium, violet and gold for Premium Pro. */
function MemberCrown({ tier }: { tier: "premium" | "pro" }) {
  return (
    <span
      title={tier === "pro" ? "Premium Pro" : "Premium"}
      className={`absolute -right-1.5 -top-1.5 grid h-[18px] w-[18px] place-items-center rounded-full text-stone-950 shadow-[0_2px_8px_rgba(0,0,0,.5)] ${
        tier === "pro" ? "bg-gradient-to-br from-fuchsia-200 via-violet-300 to-amber-300" : "bg-gradient-to-br from-amber-100 via-yellow-300 to-amber-500"
      }`}
    >
      <Crown size={10} strokeWidth={2.6} aria-hidden="true" />
      <span className="sr-only">{tier === "pro" ? "Premium Pro member" : "Premium member"}</span>
    </span>
  );
}

const untilDay = (value: string) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

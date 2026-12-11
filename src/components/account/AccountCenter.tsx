"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BookOpen,
  CreditCard,
  Database,
  Eye,
  LayoutGrid,
  MonitorSmartphone,
  Shield,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";

import { callApi } from "@/components/ui/useApi";
import { COLUMN } from "@/lib/account/settings";
import type { AccountSettings, AccountState, SettingsGroup } from "@/lib/account/types";

import { AccountProvider, type AccountContext, type TabId } from "./context";
import { BillingSection } from "./BillingSection";
import { DevicesSection } from "./DevicesSection";
import { OverviewSection } from "./OverviewSection";
import { AiSection, LearningSection, NotificationsSection } from "./PreferenceSections";
import { DataSection, PrivacySection } from "./PrivacyDataSections";
import { ProfileSection } from "./ProfileSection";
import { SecuritySection } from "./SecuritySection";
import { ToastProvider, useToast } from "./ui";

type NavItem = { id: TabId; label: string; description: string; icon: LucideIcon };

const NAV: Array<{ group: string; items: NavItem[] }> = [
  {
    group: "Account",
    items: [
      { id: "overview", label: "Overview", description: "Your account at a glance", icon: LayoutGrid },
      { id: "profile", label: "Profile", description: "Name, photo and learner details", icon: UserRound },
      { id: "security", label: "Sign-in & security", description: "Email, password and two-factor", icon: Shield },
      { id: "devices", label: "Your devices", description: "Where you're signed in", icon: MonitorSmartphone },
    ],
  },
  {
    group: "Preferences",
    items: [
      { id: "notifications", label: "Notifications", description: "What we tell you about", icon: Bell },
      { id: "learning", label: "Learning", description: "Daily goal and difficulty", icon: BookOpen },
      { id: "ai", label: "AI tutor", description: "Language, style and history", icon: Sparkles },
    ],
  },
  {
    group: "Plan & data",
    items: [
      { id: "billing", label: "Plan & payments", description: "Your plan and payments", icon: CreditCard },
      { id: "privacy", label: "Privacy", description: "What other learners see", icon: Eye },
      { id: "data", label: "Your data", description: "Download or delete it", icon: Database },
    ],
  },
];

const ITEMS = NAV.flatMap((group) => group.items);

// Old links (/settings#delete, the bell's ?tab=notifications) still land in the right place.
const ALIASES: Record<string, { tab: TabId; anchor?: string }> = {
  delete: { tab: "data", anchor: "delete-account" },
  export: { tab: "data" },
  sessions: { tab: "devices" },
  "two-factor": { tab: "security", anchor: "two-factor" },
  password: { tab: "security", anchor: "password" },
  payments: { tab: "billing" },
};

function resolve(name: string | null | undefined): { tab: TabId; anchor?: string } | null {
  if (!name) return null;
  if (ITEMS.some((item) => item.id === name)) return { tab: name as TabId };
  return ALIASES[name] ?? null;
}

export function AccountCenter({ initial }: { initial: AccountState }) {
  return (
    <ToastProvider>
      <Center initial={initial} />
    </ToastProvider>
  );
}

function Center({ initial }: { initial: AccountState }) {
  const toast = useToast();
  const [account, setAccount] = useState(initial);
  const [tab, setTab] = useState<TabId>("overview");
  const latest = useRef(account);
  const pendingAnchor = useRef<string | undefined>(undefined);

  useEffect(() => {
    latest.current = account;
  }, [account]);

  const go = useCallback((next: TabId, anchor?: string) => {
    pendingAnchor.current = anchor;
    setTab(next);
    try {
      window.history.replaceState(null, "", `${window.location.pathname}#${next}`);
    } catch {
      // The address bar is a nicety; the section still opens.
    }
    if (!anchor) window.scrollTo({ top: 0 });
  }, []);

  // Deep links (/settings#security, /settings?tab=notifications) and back/forward.
  useEffect(() => {
    const sync = () => {
      const target =
        resolve(window.location.hash.replace("#", "")) ?? resolve(new URLSearchParams(window.location.search).get("tab"));
      if (!target) return;
      pendingAnchor.current = target.anchor;
      setTab(target.tab);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  // After a section opens, bring the card that was asked for into view.
  useEffect(() => {
    const anchor = pendingAnchor.current;
    if (!anchor) return;
    pendingAnchor.current = undefined;
    const timer = window.setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ block: "start" }), 60);
    return () => window.clearTimeout(timer);
  }, [tab]);

  const refresh = useCallback(async () => {
    try {
      setAccount(await callApi<AccountState>("/api/account/overview"));
    } catch {
      // What is on screen stays; the next action will report a real problem.
    }
  }, []);

  // Coming back to the overview shows the result of whatever was just changed.
  const visited = useRef(false);
  useEffect(() => {
    if (tab !== "overview") visited.current = true;
    else if (visited.current) void refresh();
  }, [tab, refresh]);

  const update = useCallback<AccountContext["update"]>((change) => setAccount((current) => change(current)), []);

  const saveSettings = useCallback(
    async <G extends SettingsGroup>(group: G, patch: Partial<AccountSettings[G]>) => {
      const before = latest.current.settings[group];
      setAccount((current) => ({
        ...current,
        settings: { ...current.settings, [group]: { ...current.settings[group], ...patch } },
      }));
      try {
        await callApi("/api/account/profile", "PATCH", { [COLUMN[group]]: patch });
        toast.success("Saved.");
        return true;
      } catch (error) {
        setAccount((current) => ({ ...current, settings: { ...current.settings, [group]: before } }));
        toast.error(error instanceof Error ? error.message : "Unable to save. Please try again.");
        return false;
      }
    },
    [toast],
  );

  const context = useMemo<AccountContext>(
    () => ({ account, update, refresh, saveSettings, go }),
    [account, update, refresh, saveSettings, go],
  );

  const active = ITEMS.find((item) => item.id === tab) ?? ITEMS[0];

  return (
    <AccountProvider value={context}>
      <main className="min-h-screen bg-[#05070d] pb-24 text-white">
        <div className="mx-auto max-w-6xl px-4 pt-28 sm:px-6">
          <header>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-blue-300">Account</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">{active.id === "overview" ? "Your account" : active.label}</h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-white/55">
              {active.id === "overview"
                ? "Manage your details, how you sign in, what QuantumLearn tells you and what it keeps about you."
                : active.description + "."}
            </p>
          </header>

          <div className="mt-10 grid gap-8 lg:grid-cols-[232px_minmax(0,1fr)]">
            <nav aria-label="Account sections" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
              {/* Phones: one scrolling row */}
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 lg:hidden">
                {ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.id)}
                    aria-current={tab === item.id ? "page" : undefined}
                    className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                      tab === item.id ? "bg-blue-600 text-white" : "bg-white/[.06] text-white/70"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Larger screens: grouped list */}
              <div className="hidden space-y-6 lg:block">
                {NAV.map((group) => (
                  <div key={group.group}>
                    <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">{group.group}</p>
                    <ul className="space-y-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const current = tab === item.id;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => go(item.id)}
                              aria-current={current ? "page" : undefined}
                              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                                current ? "bg-white/[.09] text-white" : "text-white/60 hover:bg-white/[.04] hover:text-white"
                              }`}
                            >
                              <Icon size={16} className={current ? "text-blue-300" : "opacity-70"} />
                              {item.label}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </nav>

            <div key={tab} className="ql-enter min-w-0 space-y-5" style={{ animationDuration: "0.3s" }}>
              {tab === "overview" && <OverviewSection />}
              {tab === "profile" && <ProfileSection />}
              {tab === "security" && <SecuritySection />}
              {tab === "devices" && <DevicesSection />}
              {tab === "notifications" && <NotificationsSection />}
              {tab === "learning" && <LearningSection />}
              {tab === "ai" && <AiSection />}
              {tab === "billing" && <BillingSection />}
              {tab === "privacy" && <PrivacySection />}
              {tab === "data" && <DataSection />}
            </div>
          </div>
        </div>
      </main>
    </AccountProvider>
  );
}

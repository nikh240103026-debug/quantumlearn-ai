"use client";

import { createContext, useContext } from "react";

import type { AccountSettings, AccountState, SettingsGroup } from "@/lib/account/types";

export type TabId =
  | "overview"
  | "profile"
  | "security"
  | "devices"
  | "notifications"
  | "learning"
  | "ai"
  | "billing"
  | "privacy"
  | "data";

export type AccountContext = {
  account: AccountState;
  /** Change what the page shows straight away (after an action the server confirmed). */
  update: (change: (account: AccountState) => AccountState) => void;
  /** Read everything again from the server. */
  refresh: () => Promise<void>;
  /** Save part of one settings group. Shows the change at once and undoes it if saving fails. */
  saveSettings: <G extends SettingsGroup>(group: G, patch: Partial<AccountSettings[G]>) => Promise<boolean>;
  /** Open a section, optionally scrolling to one of its cards. */
  go: (tab: TabId, anchor?: string) => void;
};

const Context = createContext<AccountContext | null>(null);

export const AccountProvider = Context.Provider;

export function useAccount(): AccountContext {
  const value = useContext(Context);
  if (!value) throw new Error("useAccount must be used inside the account centre.");
  return value;
}

export function initialsOf(name: string, email: string): string {
  return (name || email || "Q")
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

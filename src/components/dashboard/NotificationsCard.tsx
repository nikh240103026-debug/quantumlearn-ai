"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell, CheckCheck } from "lucide-react";

import type { DashboardNotification } from "@/types/personal-dashboard";

import { Card } from "./ui";

async function markOnServer(body: { id: string } | { all: true }) {
  const response = await fetch("/api/dashboard/notifications", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("not saved");
}

export function NotificationsCard({
  notifications: initial,
  unreadCount: initialUnread,
}: {
  notifications: DashboardNotification[];
  unreadCount: number;
}) {
  const [notifications, setNotifications] = useState(initial);
  const [unread, setUnread] = useState(initialUnread);
  const [problem, setProblem] = useState<string | null>(null);

  async function markRead(id: string) {
    const item = notifications.find((n) => n.id === id);
    if (!item || item.read) return;
    setNotifications((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnread((count) => Math.max(0, count - 1));
    try {
      await markOnServer({ id });
    } catch {
      setNotifications((list) => list.map((n) => (n.id === id ? { ...n, read: false } : n)));
      setUnread((count) => count + 1);
    }
  }

  async function markAll() {
    const before = { notifications, unread };
    setNotifications((list) => list.map((n) => ({ ...n, read: true })));
    setUnread(0);
    setProblem(null);
    try {
      await markOnServer({ all: true });
    } catch {
      setNotifications(before.notifications);
      setUnread(before.unread);
      setProblem("Couldn't mark them as read. Please try again.");
    }
  }

  return (
    <Card id="inbox" className="h-full scroll-mt-44">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-blue-400/15 text-blue-300">
            <Bell size={18} aria-hidden />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-black">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </span>
          <div>
            <p className="text-sm font-semibold text-white">Inbox</p>
            <p className="text-xs text-white/45">{unread ? `${unread} unread` : "All read"}</p>
          </div>
        </div>
        {unread > 0 && (
          <button
            type="button"
            onClick={markAll}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/[.06] px-3 py-1.5 text-xs font-semibold text-white/70 transition hover:bg-white/[.12] hover:text-white"
          >
            <CheckCheck size={13} aria-hidden /> Mark all read
          </button>
        )}
      </div>

      {problem && (
        <p role="alert" className="mt-4 rounded-xl bg-red-400/10 p-3 text-xs text-red-300">
          {problem}
        </p>
      )}

      {notifications.length === 0 ? (
        <p className="mt-6 text-sm leading-6 text-white/50">
          You&apos;re all caught up. Replies, results and updates will appear here.
        </p>
      ) : (
        <ul className="mt-5 space-y-1.5">
          {notifications.map((notification) => {
            const content = (
              <span className="flex items-start gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-white/[.05]">
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.read ? "bg-white/15" : "bg-blue-400"}`}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-3">
                    <span className={`text-sm ${notification.read ? "text-white/60" : "font-semibold text-white"}`}>
                      {notification.title}
                    </span>
                    {/* Server and browser may be in different timezones;
                        the browser's day wins. */}
                    <span className="shrink-0 text-[10px] text-white/35" suppressHydrationWarning>
                      {formatDate(notification.createdAt)}
                    </span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-xs leading-5 text-white/45">{notification.message}</span>
                </span>
                {!notification.read && <span className="sr-only">Unread.</span>}
              </span>
            );

            // Only site paths: a notification never sends anyone off-site.
            const internal = notification.href?.startsWith("/") && !notification.href.startsWith("//");

            return (
              <li key={notification.id}>
                {internal ? (
                  <Link href={notification.href!} onClick={() => markRead(notification.id)} className="block">
                    {content}
                  </Link>
                ) : (
                  <button type="button" onClick={() => markRead(notification.id)} className="block w-full">
                    {content}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Link href="/settings" className="mt-4 inline-block text-xs font-semibold text-white/45 hover:text-white">
        Notification settings
      </Link>
    </Card>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

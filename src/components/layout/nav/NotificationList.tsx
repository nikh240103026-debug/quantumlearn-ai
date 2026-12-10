import Link from "next/link";
import { ArrowRight, Bell, BellOff, Check } from "lucide-react";

import { formatRelativeTime, type NavNotification } from "./navData";

/** Notification list, shared by the desktop dropdown and the phone menu. */
export function NotificationList({
  notifications,
  loading,
  unreadCount,
  onRead,
  onReadAll,
  onNavigate,
}: {
  notifications: NavNotification[];
  loading: boolean;
  unreadCount: number;
  onRead: (id: string) => void;
  onReadAll: () => void;
  onNavigate: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-4 px-5 pb-3 pt-4">
        <div>
          <p className="text-[14px] font-semibold text-white">Notifications</p>
          <p className="mt-0.5 text-[12px] text-white/45">
            {unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onReadAll}
            className="rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-indigo-300 transition hover:bg-white/[.06] hover:text-indigo-200"
          >
            Mark all read
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {loading ? (
          <div className="space-y-2 p-3" aria-label="Loading notifications">
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-14 animate-pulse rounded-xl bg-white/[.04]" />
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/[.05] text-white/35">
              <BellOff size={17} />
            </span>
            <p className="mt-3 text-[13px] font-medium text-white/80">Nothing new.</p>
            <p className="mt-1 text-[12px] leading-5 text-white/40">Updates about your learning will show up here.</p>
          </div>
        ) : (
          notifications.map((notification) => {
            const body = (
              <span
                className={`flex gap-3 rounded-xl px-3 py-3 transition ${
                  notification.read ? "hover:bg-white/[.04]" : "bg-indigo-400/[.08] hover:bg-indigo-400/[.13]"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    notification.read ? "bg-white/[.05] text-white/30" : "ql-nav-brand text-white"
                  }`}
                >
                  {notification.read ? <Check size={14} /> : <Bell size={14} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-3">
                    <span className={`text-[13px] font-medium ${notification.read ? "text-white/65" : "text-white"}`}>
                      {notification.title}
                    </span>
                    <span className="shrink-0 pt-px text-[11px] text-white/35">
                      {formatRelativeTime(notification.createdAt)}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-[18px] text-white/45">{notification.message}</span>
                </span>
              </span>
            );

            return notification.href ? (
              <Link
                key={notification.id}
                href={notification.href}
                onClick={() => {
                  onRead(notification.id);
                  onNavigate();
                }}
                className="block"
              >
                {body}
              </Link>
            ) : (
              <button
                key={notification.id}
                type="button"
                onClick={() => onRead(notification.id)}
                className="block w-full text-left"
              >
                {body}
              </button>
            );
          })
        )}
      </div>

      <Link
        href="/settings?tab=notifications"
        onClick={onNavigate}
        className="mx-2 mb-2 flex items-center justify-between rounded-xl px-3 py-2.5 text-[12.5px] font-medium text-white/60 transition hover:bg-white/[.05] hover:text-white"
      >
        Notification settings
        <ArrowRight size={14} />
      </Link>
    </div>
  );
}

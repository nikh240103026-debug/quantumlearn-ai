"use client";

import { formatDateTime, formatNumber, humanize } from "@/components/admin/AdminUI";
import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const columns: ManagerColumn[] = [
  { key: "title", label: "Title", className: "min-w-[240px]" },
  { key: "type", label: "Type", render: (r) => humanize(r.type) },
  { key: "audience", label: "Audience", render: (r) => humanize(r.audience) },
  { key: "status", label: "Status" },
  { key: "sent_count", label: "Delivered", align: "right", render: (r) => (r.status === "sent" ? formatNumber(r.sent_count ?? 0) : "—") },
  { key: "completed_at", label: "Sent" },
];

export default function NotificationsAdminPage() {
  return (
    <ResourceManager
      resource="notifications"
      columns={columns}
      createLabel="New notification"
      drawerTitle={(r) => r.title || "Notification"}
      details={(r, ctx) => [
        ["Written by", cellUser(r, ctx, "created_by")],
        ["Delivered to", r.status === "sent" ? `${formatNumber(r.sent_count ?? 0)} people` : null],
        ["Sent", r.completed_at ? formatDateTime(r.completed_at) : "Not sent yet"],
        ["Last error", r.error_message],
      ]}
    />
  );
}

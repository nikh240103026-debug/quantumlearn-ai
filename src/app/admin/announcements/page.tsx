"use client";

import { formatDateTime, humanize } from "@/components/admin/AdminUI";
import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const columns: ManagerColumn[] = [
  { key: "title", label: "Title", className: "min-w-[260px]" },
  { key: "audience", label: "Audience", render: (r) => humanize(r.audience) },
  { key: "status", label: "Status" },
  { key: "created_by", label: "Written by" },
  { key: "published_at", label: "Sent" },
  { key: "created_at", label: "Created" },
];

export default function AnnouncementsAdminPage() {
  return (
    <ResourceManager
      resource="announcements"
      columns={columns}
      createLabel="New announcement"
      drawerTitle={(r) => r.title || "Announcement"}
      details={(r, ctx) => [
        ["Written by", cellUser(r, ctx, "created_by")],
        ["Sent", r.published_at && r.status === "sent" ? formatDateTime(r.published_at) : "Not sent yet"],
      ]}
    />
  );
}

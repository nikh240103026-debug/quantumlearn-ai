"use client";

import { humanize } from "@/components/admin/AdminUI";
import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const columns: ManagerColumn[] = [
  { key: "target_type", label: "About", render: (r) => humanize(r.target_type) },
  { key: "reason", label: "Reason", render: (r) => humanize(r.reason) },
  { key: "description", label: "Details", className: "min-w-[260px]" },
  { key: "reporter_id", label: "Reported by" },
  { key: "status", label: "Status" },
  { key: "created_at", label: "Received" },
];

export default function ReportsAdminPage() {
  return (
    <ResourceManager
      resource="reports"
      columns={columns}
      drawerTitle={(r) => `Report: ${humanize(r.reason)}`}
      details={(r, ctx) => [
        ["Reported by", cellUser(r, ctx, "reporter_id")],
        ["About", `${humanize(r.target_type)}${r.target_id ? ` · ${r.target_id}` : ""}`],
        ["Reason", humanize(r.reason)],
        ["Details", <p key="d" className="whitespace-pre-wrap">{r.description}</p>],
        ["Decided by", r.resolved_by ? cellUser(r, ctx, "resolved_by") : null],
      ]}
    />
  );
}

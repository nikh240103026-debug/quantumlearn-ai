"use client";

import { Badge, humanize } from "@/components/admin/AdminUI";
import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const columns: ManagerColumn[] = [
  { key: "title", label: "Conversation", className: "min-w-[260px]" },
  { key: "context_type", label: "Context", render: (r) => humanize(r.context_type) },
  { key: "user_id", label: "Learner" },
  { key: "is_archived", label: "State", render: (r) => (r.is_archived ? <Badge>Archived</Badge> : <Badge tone="success">Active</Badge>) },
  { key: "created_at", label: "Started" },
  { key: "updated_at", label: "Last message" },
];

export default function AiTutorAdminPage() {
  return (
    <ResourceManager
      resource="aiTutor"
      columns={columns}
      searchPlaceholder="Search titles or context…"
      drawerTitle={(r) => r.title || "Conversation"}
      details={(r, ctx) => [
        ["Learner", cellUser(r, ctx, "user_id")],
        ["Context", humanize(r.context_type)],
        ["Archived", r.is_archived ? "Yes" : "No"],
      ]}
    />
  );
}

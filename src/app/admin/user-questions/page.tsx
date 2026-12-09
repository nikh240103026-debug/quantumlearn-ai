"use client";

import { Button, formatNumber } from "@/components/admin/AdminUI";
import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const columns: ManagerColumn[] = [
  { key: "title", label: "Question", className: "min-w-[280px]" },
  { key: "topic", label: "Topic" },
  { key: "user_id", label: "Asked by" },
  { key: "view_count", label: "Views", align: "right", render: (r) => formatNumber(r.view_count ?? 0) },
  { key: "status", label: "Status" },
  { key: "created_at", label: "Asked" },
];

export default function CommunityQuestionsAdminPage() {
  return (
    <ResourceManager
      resource="userQuestions"
      columns={columns}
      drawerTitle={(r) => r.title || "Question"}
      details={(r, ctx) => [
        ["Asked by", cellUser(r, ctx, "user_id")],
        ["Topic", r.topic],
        ["Question", <p key="d" className="whitespace-pre-wrap">{r.description}</p>],
        ["Code attached", r.code ? "Yes" : "No"],
        ["Views", formatNumber(r.view_count ?? 0)],
      ]}
      extra={(r) => (
        <Button size="sm" variant="ghost" href={`/questions/${r.id}`}>View in community</Button>
      )}
    />
  );
}

"use client";

import { Button, humanize } from "@/components/admin/AdminUI";
import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const columns: ManagerColumn[] = [
  { key: "reason", label: "Reason", render: (r) => humanize(r.reason) },
  { key: "question_id", label: "Question", className: "min-w-[240px]" },
  { key: "details", label: "Details" },
  { key: "reporter_id", label: "Reported by" },
  { key: "status", label: "Status" },
  { key: "created_at", label: "Received" },
];

export default function CommunityReportsAdminPage() {
  return (
    <ResourceManager
      resource="communityReports"
      columns={columns}
      drawerTitle={(r) => `Report: ${humanize(r.reason)}`}
      details={(r, ctx) => [
        ["Reported by", cellUser(r, ctx, "reporter_id")],
        ["Reason", humanize(r.reason)],
        ["Details", <p key="d" className="whitespace-pre-wrap">{r.details}</p>],
        ["Question", r.question_id ? ctx.refs.question_id?.[r.question_id] || "Deleted question" : null],
        ["Reported item", r.answer_id ? "An answer to the question" : "The question itself"],
      ]}
      extra={(r) =>
        r.question_id ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" href={`/admin/user-questions?id=${r.question_id}&status=all`}>Moderate question</Button>
            <Button size="sm" variant="ghost" href={`/questions/${r.question_id}`}>View in community</Button>
          </div>
        ) : null
      }
    />
  );
}

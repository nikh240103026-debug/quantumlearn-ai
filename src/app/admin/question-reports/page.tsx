"use client";

import { Button, humanize } from "@/components/admin/AdminUI";
import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const columns: ManagerColumn[] = [
  { key: "reason", label: "Problem", render: (r) => humanize(r.reason) },
  { key: "question_id", label: "Question", className: "min-w-[300px]" },
  { key: "description", label: "Learner's note" },
  { key: "user_id", label: "Reported by" },
  { key: "status", label: "Status" },
  { key: "created_at", label: "Received" },
];

export default function QuestionReportsAdminPage() {
  return (
    <ResourceManager
      resource="questionReports"
      columns={columns}
      drawerTitle={(r) => humanize(r.reason)}
      details={(r, ctx) => [
        ["Reported by", cellUser(r, ctx, "user_id")],
        ["Problem", humanize(r.reason)],
        ["Learner's note", r.description ? <p key="d" className="whitespace-pre-wrap">{r.description}</p> : null],
        ["Question", <p key="q" className="whitespace-pre-wrap">{ctx.refs.question_id?.[r.question_id] || "Deleted question"}</p>],
        ["Page", r.page_url ? <code className="text-xs">{r.page_url}</code> : null],
      ]}
      extra={(r) => (
        <Button size="sm" href={`/admin/question-bank?id=${r.question_id}`}>Open question to fix it</Button>
      )}
    />
  );
}

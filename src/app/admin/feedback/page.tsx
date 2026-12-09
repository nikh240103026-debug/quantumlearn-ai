"use client";

import Link from "next/link";

import { Badge, humanize } from "@/components/admin/AdminUI";
import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const TYPE_TONE: Record<string, "danger" | "info" | "violet" | "neutral"> = { bug: "danger", feature: "info", idea: "violet" };

const columns: ManagerColumn[] = [
  { key: "feedback_type", label: "Type", render: (r) => <Badge tone={TYPE_TONE[r.feedback_type] ?? "neutral"}>{humanize(r.feedback_type)}</Badge> },
  { key: "description", label: "Feedback", className: "min-w-[280px]" },
  { key: "user_id", label: "From" },
  { key: "page", label: "Page" },
  { key: "status", label: "Status" },
  { key: "created_at", label: "Received" },
];

export default function FeedbackAdminPage() {
  return (
    <ResourceManager
      resource="feedback"
      columns={columns}
      searchPlaceholder="Search feedback text, page or type…"
      drawerTitle={(r) => `${humanize(r.feedback_type)} report`}
      details={(r, ctx) => [
        ["From", cellUser(r, ctx, "user_id")],
        ["Type", humanize(r.feedback_type)],
        ["Page", r.page ? <code className="text-xs">{r.page}</code> : null],
        ["Trying to do", r.trying_to_do],
        ["Feedback", <p key="d" className="whitespace-pre-wrap">{r.description}</p>],
        ["Device", [r.device, r.browser].filter(Boolean).join(" · ") || null],
        ["Linked error", r.error_id ? <Link key="e" href="/admin/errors" className="text-blue-300 hover:underline">Open Errors</Link> : null],
        ["Screenshot", r.screenshot_url ? <a key="s" href={r.screenshot_url} target="_blank" rel="noreferrer" className="text-blue-300 hover:underline">Open screenshot</a> : null],
      ]}
    />
  );
}

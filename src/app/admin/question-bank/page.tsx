"use client";

import { Badge, humanize, timeAgo } from "@/components/admin/AdminUI";
import ResourceManager, { type ManagerColumn } from "@/components/admin/ResourceManager";

const DIFFICULTY_TONE: Record<string, "success" | "warning" | "danger"> = { easy: "success", medium: "warning", hard: "danger" };

const columns: ManagerColumn[] = [
  { key: "question", label: "Question", className: "min-w-[340px]" },
  { key: "chapter_number", label: "Chapter", render: (r) => <span className="whitespace-nowrap">{r.chapter_number ? `${r.chapter_number}. ` : ""}{r.chapter_title ?? "—"}</span> },
  { key: "topic", label: "Topic" },
  { key: "difficulty", label: "Difficulty", render: (r) => <Badge tone={DIFFICULTY_TONE[r.difficulty] ?? "neutral"}>{humanize(r.difficulty)}</Badge> },
  { key: "status", label: "Status" },
  { key: "updated_at", label: "Updated", render: (r) => timeAgo(r.updated_at) },
];

export default function QuestionBankAdminPage() {
  return (
    <ResourceManager
      resource="questionBank"
      columns={columns}
      searchPlaceholder="Search question text, topic or chapter…"
      drawerTitle={(r) => `${r.chapter_title ?? "Question"}${r.topic ? ` · ${r.topic}` : ""}`}
      details={(r) => [
        ["Chapter", `${r.chapter_number ?? "—"}. ${r.chapter_title ?? ""}`],
        ["Options", Array.isArray(r.options) ? (
          <ol key="o" className="list-decimal space-y-1 pl-5">
            {r.options.map((o: string, i: number) => (
              <li key={i} className={i === r.correct_answer ? "font-medium text-emerald-300" : ""}>{o}{i === r.correct_answer ? "  ✓" : ""}</li>
            ))}
          </ol>
        ) : null],
      ]}
    />
  );
}

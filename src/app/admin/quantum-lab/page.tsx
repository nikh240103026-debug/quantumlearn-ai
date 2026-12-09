"use client";

import { formatNumber, humanize } from "@/components/admin/AdminUI";
import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const num = (k: string) => (r: Record<string, unknown>) => (typeof r[k] === "number" ? formatNumber(r[k] as number) : "—");

const columns: ManagerColumn[] = [
  { key: "activity_type", label: "Activity", render: (r) => humanize(r.activity_type) },
  { key: "user_id", label: "Learner" },
  { key: "qubits", label: "Qubits", align: "right", render: num("qubits") },
  { key: "gate_count", label: "Gates", align: "right", render: num("gate_count") },
  { key: "circuit_depth", label: "Depth", align: "right", render: num("circuit_depth") },
  { key: "shots", label: "Shots", align: "right", render: num("shots") },
  { key: "backend", label: "Backend", render: (r) => r.backend ?? "Browser" },
  { key: "source_page", label: "From", render: (r) => (String(r.source_page ?? "").startsWith("mobile:") ? "Phone app" : "Website") },
  { key: "status", label: "Status" },
  { key: "created_at", label: "When" },
];

export default function QuantumLabAdminPage() {
  return (
    <ResourceManager
      resource="quantumLab"
      columns={columns}
      searchPlaceholder="Search activity, backend or page…"
      drawerTitle={(r) => humanize(r.activity_type)}
      details={(r, ctx) => [
        ["Learner", cellUser(r, ctx, "user_id")],
        ["Circuit", `${r.qubits ?? "?"} qubits · ${r.gate_count ?? "?"} gates · depth ${r.circuit_depth ?? "?"}`],
        ["Shots", r.shots],
        ["Backend", r.backend ?? "In-browser simulator"],
        ["Page", r.source_page],
      ]}
    />
  );
}

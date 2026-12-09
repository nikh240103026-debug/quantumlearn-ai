"use client";

import { Badge, Button, CopyText, formatDateTime, humanize } from "@/components/admin/AdminUI";
import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const columns: ManagerColumn[] = [
  { key: "certificate_number", label: "Number", render: (r) => <span className="font-mono text-xs">{r.certificate_number}</span> },
  { key: "recipient_name", label: "Printed name" },
  { key: "title", label: "Title", className: "min-w-[220px]" },
  { key: "kind", label: "Kind", render: (r) => <Badge>{humanize(r.kind)}</Badge> },
  { key: "user_id", label: "Learner" },
  { key: "status", label: "Status" },
  { key: "issued_at", label: "Issued" },
];

export default function CertificatesAdminPage() {
  return (
    <ResourceManager
      resource="certificates"
      columns={columns}
      searchPlaceholder="Search number, name or title…"
      drawerTitle={(r) => r.certificate_number || "Certificate"}
      details={(r, ctx) => [
        ["Learner", cellUser(r, ctx, "user_id")],
        ["Number", <CopyText key="n" value={r.certificate_number} />],
        ["Kind", humanize(r.kind)],
        ["Score", r.score === null || r.score === undefined ? null : `${r.score}%`],
        ["Issued", formatDateTime(r.issued_at)],
        ["Revoked", r.revoked_at ? <span key="r">{formatDateTime(r.revoked_at)} by {ctx.users[r.revoked_by]?.name ?? "an admin"}</span> : null],
      ]}
      extra={(r) =>
        r.verification_token ? (
          <Button size="sm" variant="ghost" href={`/verify/${r.verification_token}`}>Open public verify page</Button>
        ) : null
      }
    />
  );
}

"use client";

import ResourceManager, { cellUser, type ManagerColumn } from "@/components/admin/ResourceManager";

const columns: ManagerColumn[] = [
  { key: "user_id", label: "Person" },
  { key: "designation", label: "Asks to be" },
  { key: "organisation", label: "College or company" },
  { key: "status", label: "Status" },
  { key: "created_at", label: "Received" },
];

export default function RoleRequestsAdminPage() {
  return (
    <ResourceManager
      resource="roleRequests"
      columns={columns}
      drawerTitle={(r) => r.title}
      details={(r, ctx) => [
        ["Person", cellUser(r, ctx, "user_id")],
        ["Asks to be", r.designation],
        ["College or company", r.organisation],
        ["Role given", r.granted_role],
      ]}
    />
  );
}

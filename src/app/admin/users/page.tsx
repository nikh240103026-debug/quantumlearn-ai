"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, ShieldCheck, UserPlus, Users } from "lucide-react";

import {
  AdminPage,
  Avatar,
  Badge,
  DataTable,
  ErrorState,
  ExportButton,
  FilterTabs,
  Pagination,
  SearchBox,
  Select,
  StatCard,
  StatGrid,
  StatusBadge,
  Toolbar,
  apiRequest,
  downloadCsv,
  formatDate,
  formatDateTime,
  formatNumber,
  humanize,
  timeAgo,
  useAdminFeedback,
  type AdminColumn,
  type SortState,
} from "@/components/admin/AdminUI";
import {
  USER_ROLES,
  displayName,
  type DirectoryResponse,
  type DirectoryUser,
  type UserRole,
} from "@/components/admin/users/types";

const PAGE_SIZE = 25;

type RoleFilter = UserRole | "all";

const STATUS_OPTIONS = [
  { value: "all", label: "Any status" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "unverified", label: "Email not confirmed" },
];

function query(params: Record<string, string | number>) {
  return new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
}

function StatusCell({ user }: { user: DirectoryUser }) {
  if (user.status === "suspended") return <Badge tone="danger">Suspended</Badge>;
  if (user.status === "unverified") return <Badge tone="warning">Unverified email</Badge>;
  return <Badge tone="success">Active</Badge>;
}

function UserNameCell({ user }: { user: DirectoryUser }) {
  const name = displayName(user);
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={name} size="sm" />
      <span className="min-w-0">
        <span className="block truncate text-sm text-white/90">{name}</span>
        <span className="block truncate text-xs text-white/40">{user.email ?? (user.username ? `@${user.username}` : "No email")}</span>
      </span>
    </span>
  );
}

export default function UsersPage() {
  const router = useRouter();
  const { toast } = useAdminFeedback();

  const [search, setSearch] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState<SortState>({ key: "created_at", dir: "desc" });
  const [page, setPage] = useState(1);

  const [result, setResult] = useState<DirectoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const filters = { search, role, status, sort: sort.key, dir: sort.dir };

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const body = await apiRequest<DirectoryResponse>(
        `/api/admin/users?${query({ search, role, status, sort: sort.key, dir: sort.dir, page, pageSize: PAGE_SIZE })}`,
      );
      // Ignore answers to older requests (fast typing, quick tab changes).
      if (id !== requestId.current) return;
      setResult(body);
      if (body.pagination.page !== page) setPage(body.pagination.page);
    } catch (e) {
      if (id === requestId.current) setError(e instanceof Error ? e.message : "Unable to load users.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [search, role, status, sort.key, sort.dir, page]);

  useEffect(() => {
    load();
  }, [load]);

  async function exportCsv() {
    const body = await apiRequest<DirectoryResponse>(`/api/admin/users?${query({ ...filters, export: 1 })}`);
    downloadCsv(
      `users-${new Date().toISOString().slice(0, 10)}`,
      ["Name", "Username", "Email", "Role", "Status", "Institute", "City", "Joined", "Last sign-in", "User ID"],
      body.users.map((u) => [
        u.full_name ?? "",
        u.username ?? "",
        u.email ?? "",
        u.role,
        humanize(u.status),
        u.institute ?? "",
        u.city ?? "",
        u.created_at ?? "",
        u.last_sign_in_at ?? "",
        u.id,
      ]),
    );
    toast(
      body.truncated
        ? `Exported the first ${formatNumber(body.users.length)} of ${formatNumber(body.pagination.total)} users. Narrow the filters to get the rest.`
        : `Exported ${formatNumber(body.users.length)} users.`,
      body.truncated ? "info" : "success",
    );
  }

  const columns: AdminColumn<DirectoryUser>[] = [
    { key: "name", label: "User", sortable: true, render: (u) => <UserNameCell user={u} />, className: "min-w-[240px]" },
    { key: "role", label: "Role", render: (u) => <StatusBadge status={u.role} /> },
    { key: "status", label: "Status", render: (u) => <StatusCell user={u} /> },
    {
      key: "created_at",
      label: "Joined",
      sortable: true,
      render: (u) => <span title={formatDateTime(u.created_at)}>{formatDate(u.created_at)}</span>,
    },
    {
      key: "last_sign_in_at",
      label: "Last sign-in",
      sortable: true,
      render: (u) =>
        u.last_sign_in_at ? (
          <span title={formatDateTime(u.last_sign_in_at)}>{timeAgo(u.last_sign_in_at)}</span>
        ) : (
          <span className="text-white/30">Never</span>
        ),
    },
  ];

  const stats = result?.stats;
  const counts = result?.roleCounts;
  const hasFilters = !!search || role !== "all" || status !== "all";

  return (
    <AdminPage
      title="Users"
      description="Everyone with an account. Open a user to see their learning, support history and security, or to change their role or access."
      actions={<ExportButton onExport={exportCsv} disabled={!result || result.pagination.total === 0} />}
    >
      <StatGrid cols={4}>
        <StatCard label="Total users" value={stats ? stats.total : "—"} icon={<Users className="h-4 w-4" />} tone="info" />
        <StatCard
          label="Admins and tutors"
          value={stats ? stats.admins + stats.tutors : "—"}
          sub={stats ? `${formatNumber(stats.admins)} ${stats.admins === 1 ? "admin" : "admins"} · ${formatNumber(stats.tutors)} ${stats.tutors === 1 ? "tutor" : "tutors"}` : undefined}
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="violet"
        />
        <StatCard label="New in the last 7 days" value={stats ? stats.newLast7Days : "—"} icon={<UserPlus className="h-4 w-4" />} tone="success" />
        <StatCard
          label="Suspended"
          value={stats ? stats.suspended : "—"}
          sub={stats ? `${formatNumber(stats.unverified)} haven't confirmed their email` : undefined}
          icon={<Ban className="h-4 w-4" />}
          tone="danger"
        />
      </StatGrid>

      <Toolbar>
        <SearchBox
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search by name, username or email"
        />
        <Select
          label="Status"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={STATUS_OPTIONS}
          className="lg:w-52"
        />
      </Toolbar>

      <FilterTabs<RoleFilter>
        label="Role"
        value={role}
        onChange={(v) => {
          setRole(v);
          setPage(1);
        }}
        options={[
          { value: "all", label: "All roles", count: counts?.all ?? null },
          ...USER_ROLES.map((r) => ({ value: r, label: `${humanize(r)}s`, count: counts?.[r] ?? null })),
        ]}
      />

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          <DataTable
            rows={result?.users ?? []}
            columns={columns}
            loading={loading}
            sort={sort}
            onSort={(s) => {
              // New sort column: names read best A–Z, dates newest first.
              setSort(s.key !== sort.key && s.key === "name" ? { key: "name", dir: "asc" } : s);
              setPage(1);
            }}
            onSelect={(u) => router.push(`/admin/users/${u.id}`)}
            emptyTitle={hasFilters ? "No users match" : "No users yet"}
            emptyMessage={hasFilters ? "Try a different search or clear the filters." : "People who sign up will show here."}
          />
          {result && (
            <Pagination
              page={result.pagination.page}
              totalPages={result.pagination.totalPages}
              total={result.pagination.total}
              pageSize={result.pagination.pageSize}
              onPage={setPage}
            />
          )}
        </>
      )}
    </AdminPage>
  );
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  ChevronRight,
  CreditCard,
  FlaskConical,
  GraduationCap,
  History,
  Megaphone,
  RefreshCw,
  Settings,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";

import {
  AdminPage,
  apiRequest,
  Badge,
  Button,
  ErrorState,
  formatNumber,
  humanize,
  LoadingState,
  Section,
  StatCard,
  StatGrid,
  StatusBadge,
  timeAgo,
  UserCell,
} from "@/components/admin/AdminUI";

type Num = number | null;

type Overview = {
  generatedAt: string;
  kpis: {
    users: Num;
    newUsers: Num;
    newUsersBefore: Num;
    activeLearners: Num;
    courses: Num;
    publishedCourses: Num;
    lessons: Num;
    publishedLessons: Num;
    enrollments: Num;
    newEnrollments: Num;
    certificates: Num;
    aiQuestions: Num;
    labRuns: Num;
    paidOrders: Num;
    revenuePaise: Num;
    errors24h: Num;
  };
  attention: { key: string; label: string; description: string; href: string; count: Num }[];
  recentSignups: { id: string; name: string | null; email: string | null; role: string | null; created_at: string | null }[] | null;
  recentAudit: { id: string; admin_user_id: string | null; admin_name: string | null; action: string; resource_type: string; resource_id: string | null; created_at: string }[] | null;
  settings: { key: string; label: string; on: boolean; warning: boolean }[] | null;
};

const QUICK_ACTIONS = [
  { label: "New announcement", href: "/admin/announcements", icon: Megaphone },
  { label: "Add a lesson", href: "/admin/lessons", icon: BookOpen },
  { label: "Add a course", href: "/admin/courses", icon: GraduationCap },
  { label: "Send a notification", href: "/admin/notifications", icon: Bell },
  { label: "Find a user", href: "/admin/users", icon: Users },
  { label: "Check system health", href: "/admin/system-health", icon: Activity },
];

function rupees(paise: Num) {
  if (paise === null) return "—";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
}

function weekChange(now: Num, before: Num) {
  if (now === null) return undefined;
  if (before === null) return `${formatNumber(now)} new this week`;
  const diff = now - before;
  return `${formatNumber(now)} new this week (${diff === 0 ? "same as" : diff > 0 ? `${diff} more than` : `${-diff} fewer than`} last week)`;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [failure, setFailure] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiRequest<Overview>("/api/admin/overview"));
      setFailure("");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Unable to load the dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const k = data?.kpis;
  const waiting = data?.attention.filter((a) => (a.count ?? 0) > 0) ?? [];

  return (
    <AdminPage
      title="Dashboard"
      description={data ? `What's happening on QuantumLearn. Updated ${timeAgo(data.generatedAt)}.` : "What's happening on QuantumLearn."}
      actions={
        <>
          <Button variant="ghost" onClick={load} loading={loading && !!data}>
            {!(loading && data) && <RefreshCw className="h-3.5 w-3.5" />}Refresh
          </Button>
          <Button href="/admin/analytics" variant="primary">
            <BarChart3 className="h-3.5 w-3.5" />Analytics
          </Button>
        </>
      }
    >
      {failure && <ErrorState message={failure} onRetry={load} />}
      {!data && !failure && <LoadingState rows={8} />}

      {data && k && (
        <>
          <StatGrid cols={4}>
            <StatCard label="Users" value={k.users ?? "—"} sub={weekChange(k.newUsers, k.newUsersBefore)} icon={<Users className="h-4 w-4" />} tone="info" href="/admin/users" />
            <StatCard label="Active learners · 7 days" value={k.activeLearners ?? "—"} sub="Studied, asked the tutor, ran the lab or practised" icon={<Activity className="h-4 w-4" />} tone="success" href="/admin/analytics" />
            <StatCard label="Enrollments" value={k.enrollments ?? "—"} sub={k.newEnrollments === null ? undefined : `${formatNumber(k.newEnrollments)} in the last 7 days`} icon={<UserCheck className="h-4 w-4" />} tone="violet" href="/admin/enrollments" />
            <StatCard label="Certificates issued" value={k.certificates ?? "—"} sub="Currently valid" icon={<Award className="h-4 w-4" />} tone="warning" href="/admin/certificates" />
            <StatCard
              label="Published courses"
              value={k.publishedCourses ?? "—"}
              sub={k.courses === null ? undefined : `${formatNumber(k.courses)} in total · ${formatNumber(k.publishedLessons)} of ${formatNumber(k.lessons)} lessons live`}
              icon={<GraduationCap className="h-4 w-4" />}
              href="/admin/courses"
            />
            <StatCard label="AI tutor questions · 7 days" value={k.aiQuestions ?? "—"} sub="Messages learners sent" icon={<Bot className="h-4 w-4" />} href="/admin/ai-tutor" />
            <StatCard label="Lab runs · 7 days" value={k.labRuns ?? "—"} sub="Recorded Quantum Lab activity" icon={<FlaskConical className="h-4 w-4" />} href="/admin/quantum-lab" />
            <StatCard
              label="Revenue · 30 days"
              value={rupees(k.revenuePaise)}
              sub={k.paidOrders === null ? undefined : `${formatNumber(k.paidOrders)} paid order${k.paidOrders === 1 ? "" : "s"}`}
              icon={<CreditCard className="h-4 w-4" />}
              href="/admin/payments"
            />
          </StatGrid>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Section
              title="Needs attention"
              description={waiting.length ? `${waiting.length} queue${waiting.length === 1 ? " has" : "s have"} work waiting.` : "Nothing is waiting right now."}
              padded={false}
            >
              <ul className="space-y-1 px-2 pb-2">
                {data.attention.map((item) => {
                  const pending = (item.count ?? 0) > 0;
                  return (
                    <li key={item.key}>
                      <Link href={item.href} className="group flex items-center gap-4 rounded-xl px-3 py-3 transition hover:bg-white/[.05]">
                        <span className="min-w-0 flex-1">
                          <span className={`block text-sm ${pending ? "text-white" : "text-white/60"}`}>{item.label}</span>
                          <span className="block truncate text-xs text-white/35">{item.description}</span>
                        </span>
                        {item.count === null ? (
                          <span className="text-sm text-white/30" title="Couldn't be counted">—</span>
                        ) : pending ? (
                          <Badge tone={item.key === "errors" ? "danger" : "warning"}>{formatNumber(item.count)}</Badge>
                        ) : (
                          <span className="text-xs text-white/30">None</span>
                        )}
                        <ChevronRight className="h-4 w-4 shrink-0 text-white/20 transition group-hover:text-white/60" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {k.errors24h !== null && k.errors24h > 0 && (
                <p className="px-5 pb-5 text-xs text-white/40 sm:px-6">
                  {formatNumber(k.errors24h)} error{k.errors24h === 1 ? "" : "s"} seen in the last 24 hours.{" "}
                  <Link href="/admin/errors" className="text-blue-300 hover:text-blue-200">Open errors</Link>
                </p>
              )}
            </Section>

            <div className="space-y-6">
              <Section
                title="Platform switches"
                actions={<Button size="sm" variant="ghost" href="/admin/settings"><Settings className="h-3.5 w-3.5" />Settings</Button>}
              >
                {data.settings ? (
                  <ul className="space-y-3">
                    {data.settings.map((s) => (
                      <li key={s.key} className="flex items-center justify-between gap-3 text-sm">
                        <span className={s.warning ? "text-white" : "text-white/65"}>{s.label}</span>
                        <Badge tone={s.warning ? (s.key === "maintenanceMode" ? "danger" : "warning") : s.on ? "success" : "neutral"}>{s.on ? "On" : "Off"}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-white/40">Switches couldn&apos;t be read.</p>
                )}
              </Section>

              <Section title="Quick actions">
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_ACTIONS.map(({ label, href, icon: Icon }) => (
                    <Link key={href} href={href} className="flex items-center gap-2.5 rounded-xl bg-white/[.04] px-3 py-3 text-sm text-white/75 transition hover:bg-white/[.08] hover:text-white">
                      <Icon className="h-4 w-4 shrink-0 text-blue-300" />
                      <span className="truncate">{label}</span>
                    </Link>
                  ))}
                </div>
              </Section>
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Section
              title="Recent sign-ups"
              actions={<Button size="sm" variant="ghost" href="/admin/users"><UserPlus className="h-3.5 w-3.5" />All users</Button>}
              padded={false}
            >
              {data.recentSignups === null ? (
                <p className="px-5 pb-5 text-sm text-white/40 sm:px-6">Sign-ups couldn&apos;t be loaded.</p>
              ) : data.recentSignups.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-white/40 sm:px-6">No one has signed up yet.</p>
              ) : (
                <ul className="space-y-1 px-2 pb-2">
                  {data.recentSignups.map((u) => (
                    <li key={u.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-white/[.03]">
                      <div className="min-w-0 flex-1">
                        <UserCell user={{ id: u.id, name: u.name, email: u.email }} />
                      </div>
                      {u.role && u.role !== "student" && <StatusBadge status={u.role} />}
                      <span className="shrink-0 text-xs text-white/35">{timeAgo(u.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section
              title="Recent admin activity"
              actions={<Button size="sm" variant="ghost" href="/admin/audit-log"><History className="h-3.5 w-3.5" />Audit log</Button>}
              padded={false}
            >
              {data.recentAudit === null ? (
                <p className="px-5 pb-5 text-sm text-white/40 sm:px-6">Admin activity couldn&apos;t be loaded.</p>
              ) : data.recentAudit.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-white/40 sm:px-6">No admin changes recorded yet. Changes made in this console will show here.</p>
              ) : (
                <ul className="space-y-1 px-2 pb-2">
                  {data.recentAudit.map((a) => (
                    <li key={a.id}>
                      <Link href={`/admin/audit-log?id=${a.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-white/[.05]">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-white/85">
                            {humanize(a.action)} <span className="text-white/40">· {humanize(a.resource_type)}</span>
                          </span>
                          <span className="block truncate text-xs text-white/35">{a.admin_name || "Unknown admin"}</span>
                        </span>
                        <span className="shrink-0 text-xs text-white/35">{timeAgo(a.created_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </>
      )}
    </AdminPage>
  );
}

"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

import {
  AdminPage,
  Avatar,
  Badge,
  CopyText,
  JsonDetails,
  KeyValue,
  Section,
  StatCard,
  StatGrid,
  StatusBadge,
  formatDate,
  formatDateTime,
  formatNumber,
  humanize,
  timeAgo,
} from "@/components/admin/AdminUI";
import { SuspendUserPanel } from "@/components/admin/SuspendUserPanel";
import { RoleCard, SessionsCard } from "@/components/admin/users/UserActions";

export type AuditEntry = {
  id: string;
  action: string;
  created_at: string;
  admin_id: string | null;
  admin_name: string | null;
  previous_data: unknown;
  new_data: unknown;
  metadata: Record<string, unknown> | null;
};

export type UserDetailData = {
  id: string;
  name: string;
  email: string | null;
  role: string;
  profile: Record<string, unknown>;
  createdAt: string | null;
  lastSignInAt: string | null;
  emailConfirmedAt: string | null;
  suspended: boolean;
  providers: string[];
  // null when the factor list couldn't be read.
  twoFactor: { enrolled: boolean; count: number } | null;
  isSelf: boolean;
  isOnlyAdmin: boolean;
  counts: Record<
    | "enrollments"
    | "lessonsCompleted"
    | "certificates"
    | "practiceSessions"
    | "practiceResults"
    | "labRuns"
    | "aiConversations"
    | "aiMessages"
    | "feedback"
    | "questions"
    | "tickets"
    | "orders",
    number | null
  >;
  streak: { current: number; longest: number; lastActivity: string | null } | null;
  courses: { courseId: string; title: string; enrolledAt: string | null; completed: number; total: number | null }[];
  certificates: { id: string; title: string | null; status: string | null; issued_at: string | null; certificate_number: string | null }[];
  tickets: { id: string; subject: string; status: string; category: string | null; created_at: string }[];
  feedback: { id: string; feedback_type: string | null; description: string | null; status: string | null; created_at: string }[];
  questions: { id: string; title: string | null; status: string | null; created_at: string }[];
  orders: { id: string; title: string; amount_paise: number; status: string; paid_at: string | null; created_at: string }[];
  organizations: { id: string; name: string; role: string; joined_at: string | null }[];
  securityEvents: { id: string; event_type: string; ip_address: string | null; user_agent: string | null; created_at: string }[];
  auditAbout: AuditEntry[];
  auditBy: AuditEntry[] | null;
};

/* ---------------------------------------------------------------- */

function List({ children, empty }: { children: ReactNode[]; empty: string }) {
  if (!children.length) return <p className="rounded-xl bg-white/[.025] px-4 py-5 text-center text-sm text-white/35">{empty}</p>;
  return <ul className="space-y-1.5">{children}</ul>;
}

function Row({ title, meta, right, href }: { title: ReactNode; meta?: ReactNode; right?: ReactNode; href?: string }) {
  const body = (
    <>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-white/85">{title}</div>
        {meta && <div className="mt-0.5 truncate text-xs text-white/40">{meta}</div>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </>
  );
  const cls = "flex items-center gap-3 rounded-xl bg-white/[.03] px-4 py-3";
  return (
    <li>
      {href ? (
        <Link href={href} className={`${cls} transition hover:bg-white/[.06]`}>{body}</Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

function SubHeading({ children, href, count }: { children: ReactNode; href?: string; count?: number | null }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between gap-3 first:mt-0">
      <h3 className="text-xs font-semibold uppercase tracking-[.08em] text-white/40">
        {children}
        {count != null && <span className="ml-2 tabular-nums text-white/25">{formatNumber(count)}</span>}
      </h3>
      {href && (
        <Link href={href} className="inline-flex items-center gap-1 text-xs text-blue-300/80 hover:text-blue-200">
          Open <ArrowRight className="h-3 w-3" />
        </Link>
      )}
    </div>
  );
}

function rupees(paise: number) {
  return `₹${formatNumber(Math.round(paise) / 100)}`;
}

function text(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function YesNo({ value, yes = "Yes", no = "No", warnOnNo }: { value: boolean | null; yes?: string; no?: string; warnOnNo?: boolean }) {
  if (value === null) return <span className="text-white/35">Couldn&apos;t check</span>;
  return value ? <Badge tone="success">{yes}</Badge> : <Badge tone={warnOnNo ? "warning" : "neutral"}>{no}</Badge>;
}

const ACTION_LABELS: Record<string, string> = {
  "user.role_changed": "Role changed",
  "user.suspended": "Suspended",
  "user.unsuspended": "Access restored",
  "user.sessions_revoked": "Signed out everywhere",
};

function describeAudit(entry: AuditEntry): string | null {
  const prev = entry.previous_data as Record<string, unknown> | null;
  const next = entry.new_data as Record<string, unknown> | null;
  if (entry.action === "user.role_changed" && prev?.role && next?.role) {
    return `${humanize(String(prev.role))} → ${humanize(String(next.role))}`;
  }
  const reason = entry.metadata?.reason;
  return typeof reason === "string" && reason ? `Reason: ${reason}` : null;
}

/* ---------------------------------------------------------------- */

export function UserDetailView({ data }: { data: UserDetailData }) {
  const p = data.profile;
  const c = data.counts;
  const emailConfirmed = !!data.emailConfirmedAt;

  return (
    <AdminPage
      breadcrumbs={[{ label: "Users", href: "/admin/users" }, { label: data.name }]}
      title={
        <span className="flex min-w-0 items-center gap-4">
          <Avatar name={data.name} size="lg" />
          <span className="truncate">{data.name}</span>
        </span>
      }
      description={
        <span className="flex flex-col gap-2">
          <span className="flex flex-wrap items-center gap-2">
            {data.email ? <CopyText value={data.email} /> : <span className="text-white/35">No email</span>}
            <StatusBadge status={data.role} />
            {data.suspended ? <Badge tone="danger">Suspended</Badge> : <Badge tone="success">Active</Badge>}
            {!emailConfirmed && <Badge tone="warning">Email not confirmed</Badge>}
            {data.twoFactor?.enrolled && <Badge tone="info">2FA on</Badge>}
            {data.isSelf && <Badge tone="violet">You</Badge>}
          </span>
          <span className="text-xs text-white/40">
            Joined {formatDate(data.createdAt)} · Last sign-in {data.lastSignInAt ? timeAgo(data.lastSignInAt) : "never"}
          </span>
        </span>
      }
    >
      <StatGrid cols={6}>
        <StatCard label="Courses enrolled" value={c.enrollments ?? "—"} />
        <StatCard label="Lessons completed" value={c.lessonsCompleted ?? "—"} />
        <StatCard label="Certificates" value={c.certificates ?? "—"} />
        <StatCard label="Practice sessions" value={c.practiceSessions ?? "—"} sub={c.practiceResults != null ? `${formatNumber(c.practiceResults)} quizzes scored` : undefined} />
        <StatCard label="Lab runs" value={c.labRuns ?? "—"} />
        <StatCard label="AI conversations" value={c.aiConversations ?? "—"} sub={c.aiMessages != null ? `${formatNumber(c.aiMessages)} messages` : undefined} />
      </StatGrid>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Section title="Profile" description="What they told us about themselves.">
            <KeyValue
              items={[
                ["Full name", text(p.full_name)],
                ["Username", text(p.username) && `@${text(p.username)}`],
                ["Phone", text(p.phone)],
                ["Age", text(p.age)],
                ["Gender", text(p.gender) && humanize(text(p.gender))],
                ["City", text(p.city)],
                ["Institute", text(p.institute)],
                ["Branch", text(p.branch)],
                ["Learning level", text(p.learning_level) && humanize(text(p.learning_level))],
                ["Quantum experience", text(p.quantum_experience) && humanize(text(p.quantum_experience))],
                ["Learning goal", text(p.learning_goal)],
                ["Bio", text(p.bio) && <span className="whitespace-pre-line">{text(p.bio)}</span>],
                ["Onboarding", p.onboarding_completed ? "Finished" : "Not finished"],
                ["Profile updated", formatDateTime(text(p.last_profile_update_at) ?? text(p.updated_at))],
              ]}
            />
            <div className="mt-5">
              <JsonDetails value={data.profile} label="Raw profile record" />
            </div>
          </Section>

          <Section title="Learning" description="Courses, lessons and certificates.">
            <SubHeading count={data.courses.length} href="/admin/enrollments">Courses</SubHeading>
            <List empty="Not enrolled in any course yet.">
              {data.courses.map((course) => {
                const pct = course.total ? Math.min(100, Math.round((course.completed / course.total) * 100)) : null;
                return (
                  <Row
                    key={course.courseId}
                    title={course.title}
                    meta={
                      course.enrolledAt
                        ? `Enrolled ${formatDate(course.enrolledAt)}`
                        : "Has progress but no enrollment record"
                    }
                    right={
                      <span className="flex items-center gap-3">
                        {pct !== null && (
                          <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-white/[.08] sm:block">
                            <span className="block h-full rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
                          </span>
                        )}
                        <span className="text-xs tabular-nums text-white/55">
                          {formatNumber(course.completed)}
                          {course.total ? ` / ${formatNumber(course.total)}` : ""} lessons
                        </span>
                      </span>
                    }
                  />
                );
              })}
            </List>

            <SubHeading count={c.certificates} href="/admin/certificates">Certificates</SubHeading>
            <List empty="No certificates yet.">
              {data.certificates.map((cert) => (
                <Row
                  key={cert.id}
                  href={`/admin/certificates?id=${cert.id}`}
                  title={cert.title || "Certificate"}
                  meta={[cert.certificate_number, cert.issued_at && `Issued ${formatDate(cert.issued_at)}`].filter(Boolean).join(" · ")}
                  right={<StatusBadge status={cert.status} />}
                />
              ))}
            </List>

            {data.streak && (
              <>
                <SubHeading>Streak</SubHeading>
                <KeyValue
                  items={[
                    ["Current streak", `${formatNumber(data.streak.current)} days`],
                    ["Longest streak", `${formatNumber(data.streak.longest)} days`],
                    ["Last active", formatDate(data.streak.lastActivity)],
                  ]}
                />
              </>
            )}
          </Section>

          <Section title="Support and feedback" description="The latest things they sent us.">
            <SubHeading count={c.tickets} href="/admin/support">Support tickets</SubHeading>
            <List empty="No support tickets.">
              {data.tickets.map((t) => (
                <Row
                  key={t.id}
                  href={`/admin/support?status=${t.status}&id=${t.id}`}
                  title={t.subject}
                  meta={[t.category && humanize(t.category), timeAgo(t.created_at)].filter(Boolean).join(" · ")}
                  right={<StatusBadge status={t.status} />}
                />
              ))}
            </List>

            <SubHeading count={c.feedback} href="/admin/feedback">Feedback</SubHeading>
            <List empty="No feedback sent.">
              {data.feedback.map((f) => (
                <Row
                  key={f.id}
                  href={`/admin/feedback?status=all&id=${f.id}`}
                  title={f.description || humanize(f.feedback_type)}
                  meta={[f.feedback_type && humanize(f.feedback_type), timeAgo(f.created_at)].filter(Boolean).join(" · ")}
                  right={<StatusBadge status={f.status} />}
                />
              ))}
            </List>

            <SubHeading count={c.questions} href="/admin/user-questions">Community questions</SubHeading>
            <List empty="No community questions.">
              {data.questions.map((q) => (
                <Row
                  key={q.id}
                  href={`/admin/user-questions?id=${q.id}`}
                  title={q.title || "Untitled question"}
                  meta={timeAgo(q.created_at)}
                  right={<StatusBadge status={q.status} />}
                />
              ))}
            </List>

            {(data.orders.length > 0 || (c.orders ?? 0) > 0) && (
              <>
                <SubHeading count={c.orders} href="/admin/payments">Orders</SubHeading>
                <List empty="No orders.">
                  {data.orders.map((o) => (
                    <Row
                      key={o.id}
                      href="/admin/payments"
                      title={o.title}
                      meta={o.paid_at ? `Paid ${formatDate(o.paid_at)}` : `Created ${formatDate(o.created_at)}`}
                      right={
                        <>
                          <span className="text-xs tabular-nums text-white/60">{rupees(o.amount_paise)}</span>
                          <StatusBadge status={o.status} />
                        </>
                      }
                    />
                  ))}
                </List>
              </>
            )}
          </Section>

          <Section title="Security" description="Sign-in safety and recent account events.">
            <KeyValue
              items={[
                ["Email confirmed", <YesNo key="e" value={emailConfirmed} warnOnNo />],
                ["Two-factor sign-in", <YesNo key="m" value={data.twoFactor ? data.twoFactor.enrolled : null} yes="On" no="Off" />],
                ["Sign-in method", data.providers.length ? data.providers.map((x) => humanize(x)).join(", ") : null],
                ["Last sign-in", data.lastSignInAt ? `${formatDateTime(data.lastSignInAt)} (${timeAgo(data.lastSignInAt)})` : "Never"],
              ]}
            />
            <SubHeading>Recent events</SubHeading>
            <List empty="No security events recorded.">
              {data.securityEvents.map((e) => (
                <Row
                  key={e.id}
                  title={humanize(e.event_type)}
                  meta={[e.ip_address, e.user_agent].filter(Boolean).join(" · ") || undefined}
                  right={<span className="text-xs text-white/40" title={formatDateTime(e.created_at)}>{timeAgo(e.created_at)}</span>}
                />
              ))}
            </List>
          </Section>

          <Section title="Admin history" description="Changes admins made to this account.">
            <List empty="No admin changes recorded for this account.">
              {data.auditAbout.map((a) => (
                <Row
                  key={a.id}
                  title={ACTION_LABELS[a.action] ?? humanize(a.action)}
                  meta={[describeAudit(a), `by ${a.admin_name ?? "an admin"}`].filter(Boolean).join(" · ")}
                  right={<span className="text-xs text-white/40" title={formatDateTime(a.created_at)}>{timeAgo(a.created_at)}</span>}
                />
              ))}
            </List>
            {data.auditBy && (
              <>
                <SubHeading>Recent actions by this admin</SubHeading>
                <List empty="No admin actions recorded.">
                  {data.auditBy.map((a) => (
                    <Row
                      key={a.id}
                      title={ACTION_LABELS[a.action] ?? humanize(a.action)}
                      meta={describeAudit(a) ?? undefined}
                      right={<span className="text-xs text-white/40" title={formatDateTime(a.created_at)}>{timeAgo(a.created_at)}</span>}
                    />
                  ))}
                </List>
              </>
            )}
          </Section>
        </div>

        <aside className="space-y-6">
          <RoleCard
            userId={data.id}
            userName={data.name}
            role={data.role}
            isSelf={data.isSelf}
            isOnlyAdmin={data.isOnlyAdmin}
            suspended={data.suspended}
          />
          <SuspendUserPanel
            userId={data.id}
            userName={data.name}
            suspended={data.suspended}
            blockedReason={
              data.isSelf
                ? "You can't suspend your own account."
                : data.role === "admin"
                  ? "Admins can't be suspended. Change their role first."
                  : null
            }
          />
          <SessionsCard userId={data.id} userName={data.name} isSelf={data.isSelf} />
          <Section title="Account">
            <KeyValue
              items={[
                ["User ID", <CopyText key="id" value={data.id} display={`${data.id.slice(0, 8)}…`} />],
                ["Joined", formatDateTime(data.createdAt)],
                ["Colleges", data.organizations.length ? data.organizations.map((o) => `${o.name} (${humanize(o.role)})`).join(", ") : null],
              ]}
            />
          </Section>
        </aside>
      </div>
    </AdminPage>
  );
}

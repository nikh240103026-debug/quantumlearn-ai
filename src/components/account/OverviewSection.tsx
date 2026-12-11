"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Check, CircleAlert, CreditCard, Database, MonitorSmartphone, ShieldCheck } from "lucide-react";

import { checkupSummary, describeDevice, eventLabel, isUnusual, profileCompleteness, securityCheckup, type CheckStatus } from "@/lib/account/insight";

import { initialsOf, useAccount } from "./context";
import { Badge, Card, fullDate, linkButton, Row, When } from "./ui";

const STATUS_STYLE: Record<CheckStatus, { icon: typeof Check; wrap: string }> = {
  good: { icon: Check, wrap: "bg-emerald-400/15 text-emerald-300" },
  improve: { icon: CircleAlert, wrap: "bg-amber-400/15 text-amber-300" },
  act: { icon: AlertTriangle, wrap: "bg-rose-400/15 text-rose-300" },
};

export function OverviewSection() {
  const { account, go } = useAccount();
  const { user, profile, security, billing, data } = account;

  const checks = securityCheckup(account);
  const summary = checkupSummary(checks);
  const completeness = profileCompleteness(profile);
  const stored = data.reduce((total, item) => total + item.count, 0);
  const sessions = security.sessions;
  const recent = security.events.slice(0, 4);

  return (
    <>
      {/* Identity */}
      <section className="flex flex-col gap-5 rounded-2xl bg-white/[.04] p-5 sm:flex-row sm:items-center sm:p-6">
        <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-600 text-2xl font-semibold text-white">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
          ) : (
            initialsOf(profile.full_name, user.email)
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-2xl font-semibold tracking-tight">{profile.full_name || "Add your name"}</h2>
            <Badge tone={billing.plus ? "info" : "muted"}>{billing.plus ? "Plus" : "Free plan"}</Badge>
            {profile.role !== "student" && <Badge tone="muted"><span className="capitalize">{profile.role}</span></Badge>}
          </div>
          <p className="mt-1 truncate text-sm text-white/60">
            {profile.username ? `@${profile.username} · ` : ""}
            {user.email}
          </p>
          <p className="mt-1 text-xs text-white/40">Member since {fullDate(user.createdAt)}</p>
        </div>
        <button type="button" onClick={() => go("profile")} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-white/[.07] px-4 py-2.5 text-sm font-semibold text-white/85 transition hover:bg-white/[.13]">
          Edit profile
        </button>
      </section>

      {/* Security check-up */}
      <Card
        title="Security check-up"
        description={summary.headline + "."}
        aside={<Badge tone={summary.status === "good" ? "good" : summary.status === "improve" ? "warn" : "bad"}><ShieldCheck size={12} />{checks.filter((check) => check.status === "good").length} of {checks.length} in place</Badge>}
      >
        <ul className="space-y-2">
          {checks.map((check) => {
            const style = STATUS_STYLE[check.status];
            const Icon = style.icon;
            return (
              <li key={check.id}>
                <Row>
                  <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${style.wrap}`}>
                      <Icon size={14} strokeWidth={2.5} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{check.title}</p>
                      <p className="mt-0.5 text-xs leading-5 text-white/50">{check.detail}</p>
                    </div>
                  </div>
                  {check.action && (
                    <button type="button" onClick={() => go(check.section, check.id === "two-factor" || check.id === "recovery" ? "two-factor" : undefined)} className={linkButton}>
                      {check.action}
                    </button>
                  )}
                </Row>
              </li>
            );
          })}
        </ul>
      </Card>

      {/* At a glance */}
      <div className="grid gap-5 sm:grid-cols-3">
        <Glance
          icon={MonitorSmartphone}
          label="Devices"
          value={sessions ? String(sessions.length) : "—"}
          note={sessions ? (sessions.length === 1 ? "Signed in here only" : "Signed in right now") : "Open to manage sign-ins"}
          onClick={() => go("devices")}
        />
        <Glance
          icon={CreditCard}
          label="Plan"
          value={billing.plus ? "Plus" : "Free"}
          note={billing.plus && billing.plusUntil ? `Until ${fullDate(billing.plusUntil)}` : billing.plus ? "Active" : "Nothing renews by itself"}
          onClick={() => go("billing")}
        />
        <Glance icon={Database} label="Your data" value={stored.toLocaleString("en-US")} note="Records you can download" onClick={() => go("data")} />
      </div>

      {/* Profile */}
      {completeness.percent < 100 && (
        <Card
          title={`Your profile is ${completeness.percent}% complete`}
          description={`Still missing: ${completeness.missing.join(", ").toLowerCase()}.`}
          aside={<button type="button" onClick={() => go("profile")} className={linkButton}>Finish it</button>}
        >
          <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={completeness.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completeness">
            <div className="h-full rounded-full bg-blue-500 transition-[width] duration-500" style={{ width: `${completeness.percent}%` }} />
          </div>
        </Card>
      )}

      {/* Recent activity */}
      <Card
        title="Recent activity"
        description="Changes and sign-ins on your account."
        aside={<button type="button" onClick={() => go("security", "activity")} className={linkButton}>See all</button>}
      >
        {recent.length === 0 ? (
          <p className="text-sm text-white/50">Nothing recorded yet.</p>
        ) : (
          <ul className="space-y-2">
            {recent.map((event) => (
              <li key={event.id}>
                <Row>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {eventLabel(event)}
                      {isUnusual(event) && <Badge tone="warn">New device or network</Badge>}
                    </p>
                    <p className="mt-0.5 text-xs text-white/50">{describeDevice(event.user_agent).label}</p>
                  </div>
                  <When value={event.created_at} className="text-xs text-white/45" />
                </Row>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="px-1 text-xs leading-5 text-white/40">
        Need help with your account? <Link href="/support" className="font-semibold text-blue-300 hover:text-blue-200">Contact support</Link> or read how we{" "}
        <Link href="/security" className="font-semibold text-blue-300 hover:text-blue-200">keep accounts safe</Link>.
      </p>
    </>
  );
}

function Glance({ icon: Icon, label, value, note, onClick }: { icon: typeof Check; label: string; value: string; note: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group rounded-2xl bg-white/[.04] p-5 text-left transition-colors hover:bg-white/[.07]">
      <span className="flex items-center justify-between text-white/50">
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em]">
          <Icon size={14} />
          {label}
        </span>
        <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
      </span>
      <span className="mt-4 block text-3xl font-semibold tracking-tight text-white">{value}</span>
      <span className="mt-1 block text-xs text-white/50">{note}</span>
    </button>
  );
}

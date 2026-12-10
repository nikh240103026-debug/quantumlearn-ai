"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

import {
  AdminPage,
  apiRequest,
  Badge,
  Button,
  DataTable,
  downloadCsv,
  ErrorState,
  ExportButton,
  FilterTabs,
  formatDate,
  formatNumber,
  humanize,
  LoadingState,
  Section,
  StatCard,
  StatGrid,
} from "@/components/admin/AdminUI";

type Pair = { current: number | null; previous: number | null };
type MetricKey =
  | "signups"
  | "activeLearners"
  | "lessonsCompleted"
  | "enrollments"
  | "certificates"
  | "aiQuestions"
  | "aiReplies"
  | "aiTokens"
  | "labRuns"
  | "practiceSessions"
  | "practiceCompleted"
  | "paidOrders"
  | "revenuePaise";

type DailyRow = {
  date: string;
  signups: number | null;
  active: number | null;
  lessons: number | null;
  enrollments: number | null;
  aiQuestions: number | null;
  labRuns: number | null;
};

type CourseRow = {
  id: string;
  title: string;
  isPublished: boolean | null;
  periodEnrollments: number | null;
  periodLessons: number | null;
  totalEnrolled: number | null;
  totalCompleted: number | null;
};

type Analytics = {
  range: { days: number; start: string; end: string; previousStart: string; timezone: string };
  metrics: Record<MetricKey, Pair>;
  daily: DailyRow[];
  courses: CourseRow[];
  roles: { role: string; count: number | null }[];
  totalUsers: number | null;
  warnings: string[];
};

type Days = "7" | "30" | "90";
const PERIODS = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
] as const;

type SeriesKey = Exclude<keyof DailyRow, "date">;
const SERIES: { value: SeriesKey; label: string }[] = [
  { value: "active", label: "Active learners" },
  { value: "signups", label: "Sign-ups" },
  { value: "lessons", label: "Lessons completed" },
  { value: "enrollments", label: "Enrollments" },
  { value: "aiQuestions", label: "AI questions" },
  { value: "labRuns", label: "Lab runs" },
];

function rupees(paise: number | null) {
  if (paise === null) return "—";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
}

function shortDay(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** "+3 (+20%) vs previous 30 days" — plain text, so it reads without color. */
function Change({ pair, days, money }: { pair: Pair; days: number; money?: boolean }) {
  if (pair.current === null || pair.previous === null) return <span>No comparison</span>;
  const diff = pair.current - pair.previous;
  const pct = pair.previous > 0 ? Math.round((diff / pair.previous) * 100) : null;
  const amount = money ? rupees(Math.abs(diff)) : formatNumber(Math.abs(diff));
  const tone = diff > 0 ? "text-emerald-300" : diff < 0 ? "text-amber-300" : "text-white/40";
  return (
    <span>
      <span className={tone}>
        {diff === 0 ? "No change" : `${diff > 0 ? "+" : "−"}${amount}${pct !== null ? ` (${diff > 0 ? "+" : "−"}${Math.abs(pct)}%)` : ""}`}
      </span>{" "}
      vs previous {days} days
    </span>
  );
}

/*
 * Single-series daily bars. One hue, 2px gaps, rounded tops anchored to
 * the baseline, hover tooltip per bar, and a table view for screen
 * readers and exact values.
 */
function DailyBars({ rows, series, label }: { rows: DailyRow[]; series: SeriesKey; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const values = rows.map((r) => r[series]);
  const known = values.filter((v): v is number => v !== null);
  const max = Math.max(1, ...known);
  // A "nice" top for the scale so the gridline labels are round numbers.
  const step = max <= 4 ? 1 : Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.max(1, Math.ceil(max / step) * step);
  const total = known.reduce((a, b) => a + b, 0);

  if (!known.length) return <p className="py-16 text-center text-sm text-white/40">This number couldn&apos;t be loaded.</p>;

  const hovered = hover !== null ? rows[hover] : null;

  return (
    <figure>
      <figcaption className="sr-only">
        {label} per day, {rows.length} days, {formatNumber(total)} in total.
      </figcaption>
      <div className="flex gap-3">
        <div className="flex h-56 w-8 shrink-0 flex-col justify-between text-right text-[11px] tabular-nums text-white/35" aria-hidden="true">
          <span>{formatNumber(top)}</span>
          <span>{formatNumber(Math.round(top / 2))}</span>
          <span>0</span>
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            <span className="h-px bg-white/[.06]" />
            <span className="h-px bg-white/[.06]" />
            <span className="h-px bg-white/[.1]" />
          </div>
          <div className="relative flex h-56 items-end gap-[2px]" role="img" aria-label={`${label} per day`} onMouseLeave={() => setHover(null)}>
            {rows.map((row, i) => {
              const v = row[series];
              const h = v === null ? 0 : (v / top) * 100;
              return (
                <div
                  key={row.date}
                  className="group relative flex h-full min-w-0 flex-1 items-end"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  tabIndex={0}
                  aria-label={`${shortDay(row.date)}: ${v === null ? "unknown" : formatNumber(v)}`}
                >
                  <div
                    className={`w-full rounded-t-[4px] transition-colors ${hover === i ? "bg-blue-300" : "bg-blue-500/80"}`}
                    style={{ height: v ? `max(${h}%, 3px)` : "0" }}
                  />
                </div>
              );
            })}
            {hovered && hover !== null && (
              <div
                className="pointer-events-none absolute -top-2 z-10 whitespace-nowrap rounded-lg bg-[#1a2030] px-3 py-2 text-xs shadow-xl shadow-black/50"
                style={{ left: `${((hover + 0.5) / rows.length) * 100}%`, transform: `translate(${hover / rows.length > 0.7 ? "-100%" : hover / rows.length < 0.3 ? "0" : "-50%"}, -100%)` }}
              >
                <div className="text-white/50">{formatDate(`${hovered.date}T00:00:00`)}</div>
                <div className="mt-0.5 font-medium text-white">
                  {hovered[series] === null ? "—" : formatNumber(hovered[series])} <span className="font-normal text-white/50">{label.toLowerCase()}</span>
                </div>
              </div>
            )}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-white/35" aria-hidden="true">
            <span>{shortDay(rows[0].date)}</span>
            {rows.length > 2 && <span>{shortDay(rows[Math.floor(rows.length / 2)].date)}</span>}
            <span>{shortDay(rows[rows.length - 1].date)}</span>
          </div>
        </div>
      </div>
    </figure>
  );
}

function Shares({ rows, total }: { rows: { role: string; count: number | null }[]; total: number | null }) {
  const sum = total ?? rows.reduce((a, r) => a + (r.count ?? 0), 0);
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const pct = r.count !== null && sum > 0 ? (r.count / sum) * 100 : 0;
        return (
          <li key={r.role}>
            <div className="mb-1.5 flex items-center justify-between text-sm">
              <span className="text-white/75">{humanize(r.role)}</span>
              <span className="tabular-nums text-white/55">
                {formatNumber(r.count)}
                {r.count !== null && sum > 0 && <span className="ml-2 text-white/30">{Math.round(pct)}%</span>}
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/[.05]">
              <div className="h-2 rounded-full bg-blue-500/80" style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function AdminAnalyticsPage() {
  const [days, setDays] = useState<Days>("30");
  const [series, setSeries] = useState<SeriesKey>("active");
  const [showTable, setShowTable] = useState(false);
  const [data, setData] = useState<Analytics | null>(null);
  const [failure, setFailure] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (period: Days) => {
    setLoading(true);
    try {
      setData(await apiRequest<Analytics>(`/api/admin/analytics?days=${period}`));
      setFailure("");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Unable to load analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(days);
  }, [days, load]);

  const seriesLabel = SERIES.find((s) => s.value === series)?.label ?? "";
  const m = data?.metrics;
  const n = data?.range.days ?? Number(days);

  const seriesTotals = useMemo(() => {
    const totals: Partial<Record<SeriesKey, number | null>> = {};
    for (const s of SERIES) {
      const vals = data?.daily.map((d) => d[s.value]) ?? [];
      totals[s.value] = vals.some((v) => v === null) ? null : vals.reduce<number>((a, b) => a + (b ?? 0), 0);
    }
    return totals;
  }, [data]);

  const exportDaily = () => {
    if (!data) return;
    downloadCsv(
      `analytics-daily-${data.range.days}d`,
      ["Date", "Active learners", "Sign-ups", "Lessons completed", "Enrollments", "AI questions", "Lab runs"],
      data.daily.map((d) => [d.date, d.active, d.signups, d.lessons, d.enrollments, d.aiQuestions, d.labRuns]),
    );
  };

  return (
    <AdminPage
      title="Analytics"
      description="Counted from what learners actually did: sign-ups, lessons, AI tutor, Quantum Lab, practice, enrollments, certificates and payments. Days run midnight to midnight India time."
      actions={
        <>
          <FilterTabs label="Period" value={days} onChange={setDays} options={PERIODS} />
          <Button variant="ghost" onClick={() => load(days)} loading={loading && !!data}>
            {!(loading && data) && <RefreshCw className="h-3.5 w-3.5" />}Refresh
          </Button>
          <ExportButton onExport={exportDaily} disabled={!data} />
        </>
      }
    >
      {failure && <ErrorState message={failure} onRetry={() => load(days)} />}
      {!data && !failure && <LoadingState rows={8} />}

      {data && m && (
        <>
          {data.warnings.length > 0 && (
            <div role="status" className="space-y-1 rounded-2xl bg-amber-500/[.08] p-4 text-sm text-amber-100">
              {data.warnings.map((w) => (
                <p key={w} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  {w}
                </p>
              ))}
            </div>
          )}

          <p className="text-xs text-white/40">
            {formatDate(data.range.start)} – {formatDate(data.range.end)}, compared with the {n} days before. Today counts so far.
          </p>

          <StatGrid cols={4}>
            <StatCard label="Active learners" value={m.activeLearners.current ?? "—"} sub={<Change pair={m.activeLearners} days={n} />} />
            <StatCard label="Sign-ups" value={m.signups.current ?? "—"} sub={<Change pair={m.signups} days={n} />} href="/admin/users" />
            <StatCard label="Lessons completed" value={m.lessonsCompleted.current ?? "—"} sub={<Change pair={m.lessonsCompleted} days={n} />} />
            <StatCard label="Enrollments" value={m.enrollments.current ?? "—"} sub={<Change pair={m.enrollments} days={n} />} href="/admin/enrollments" />
            <StatCard label="AI tutor questions" value={m.aiQuestions.current ?? "—"} sub={<Change pair={m.aiQuestions} days={n} />} href="/admin/ai-tutor" />
            <StatCard label="Quantum Lab runs" value={m.labRuns.current ?? "—"} sub={<Change pair={m.labRuns} days={n} />} href="/admin/quantum-lab" />
            <StatCard label="Certificates issued" value={m.certificates.current ?? "—"} sub={<Change pair={m.certificates} days={n} />} href="/admin/certificates" />
            <StatCard label="Revenue" value={rupees(m.revenuePaise.current)} sub={<Change pair={m.revenuePaise} days={n} money />} href="/admin/payments" />
          </StatGrid>

          <Section
            title="Daily trend"
            description={`${seriesLabel} per day · ${formatNumber(seriesTotals[series] ?? null)} in total`}
            actions={
              <Button size="sm" variant="ghost" onClick={() => setShowTable((v) => !v)}>
                {showTable ? "Show chart" : "Show table"}
              </Button>
            }
          >
            <div className="mb-5">
              <FilterTabs label="Measure" value={series} onChange={setSeries} options={SERIES.map((s) => ({ ...s, count: seriesTotals[s.value] ?? null }))} />
            </div>
            {showTable ? (
              <DataTable
                rows={[...data.daily].reverse()}
                keyField="date"
                columns={[
                  { key: "date", label: "Date", render: (r) => formatDate(`${r.date}T00:00:00`) },
                  ...SERIES.map((s) => ({
                    key: s.value,
                    label: s.label,
                    align: "right" as const,
                    render: (r: DailyRow) => formatNumber(r[s.value]),
                  })),
                ]}
              />
            ) : (
              <DailyBars rows={data.daily} series={series} label={seriesLabel} />
            )}
          </Section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Section
              title="Courses"
              description={`Enrollments and lessons completed in the last ${n} days, with all-time totals.`}
              padded={false}
            >
              <div className="px-2 pb-2">
                <DataTable
                  rows={data.courses}
                  emptyTitle="No courses"
                  emptyMessage="Courses will show here once they exist."
                  columns={[
                    {
                      key: "title",
                      label: "Course",
                      render: (c) => (
                        <span className="flex items-center gap-2">
                          <span className="truncate text-white/85">{c.title}</span>
                          {c.isPublished === false && <Badge>Draft</Badge>}
                        </span>
                      ),
                    },
                    { key: "periodEnrollments", label: `Enrolled · ${n}d`, align: "right", render: (c) => formatNumber(c.periodEnrollments) },
                    { key: "periodLessons", label: `Lessons done · ${n}d`, align: "right", render: (c) => formatNumber(c.periodLessons) },
                    { key: "totalEnrolled", label: "Enrolled · all time", align: "right", render: (c) => formatNumber(c.totalEnrolled) },
                    { key: "totalCompleted", label: "Finished · all time", align: "right", render: (c) => formatNumber(c.totalCompleted) },
                  ]}
                />
              </div>
            </Section>

            <div className="space-y-6">
              <Section title="Who uses QuantumLearn" description={data.totalUsers === null ? "All accounts by role." : `All ${formatNumber(data.totalUsers)} accounts by role.`}>
                <Shares rows={data.roles} total={data.totalUsers} />
              </Section>

              <Section title={`More in the last ${n} days`}>
                <dl className="space-y-3 text-sm">
                  {[
                    ["AI tutor replies", formatNumber(m.aiReplies.current)],
                    ["AI tokens used", formatNumber(m.aiTokens.current)],
                    ["Practice sessions started", formatNumber(m.practiceSessions.current)],
                    ["Practice sessions finished", formatNumber(m.practiceCompleted.current)],
                    ["Paid orders", formatNumber(m.paidOrders.current)],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-3">
                      <dt className="text-white/50">{label}</dt>
                      <dd className="tabular-nums text-white/85">{value}</dd>
                    </div>
                  ))}
                </dl>
              </Section>
            </div>
          </div>

          <p className="text-xs leading-5 text-white/35">
            An active learner opened or finished a lesson, asked the AI tutor, ran a Quantum Lab circuit or started practice in the period. Revenue counts orders
            that are still paid (refunded orders are left out).
          </p>
        </>
      )}
    </AdminPage>
  );
}

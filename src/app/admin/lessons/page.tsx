"use client";

/*
 * Lessons manager and editor.
 *
 * The editor is a wide drawer with Markdown + LaTeX writing, a live
 * preview (same renderer stack as the learner view), Ctrl+S to save and
 * a guard against closing with unsaved changes.
 */

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { BookOpen, Clock3, Columns2, Eye, PenLine, Plus, Trash2 } from "lucide-react";

import {
  AdminPage,
  ApiError,
  Badge,
  Button,
  DataTable,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  FilterTabs,
  LoadingState,
  Pagination,
  SearchBox,
  StatCard,
  StatGrid,
  Toggle,
  apiRequest,
  inputClass,
  selectClass,
  surface,
  textareaClass,
  timeAgo,
  useAdminFeedback,
  type AdminColumn,
} from "@/components/admin/AdminUI";
import { fetchAllAdminPages } from "@/components/admin/fetchAllAdminPages";

type Course = { id: string; title: string; slug: string };

type Lesson = {
  id: string;
  course_id: string;
  title: string;
  slug: string;
  description: string | null;
  content?: string | null;
  order_index: number;
  duration_minutes: number | null;
  is_published: boolean;
  created_at: string;
  updated_at: string | null;
  courses?: Course | Course[] | null;
};

type Draft = {
  courseId: string;
  title: string;
  slug: string;
  description: string;
  content: string;
  orderIndex: string;
  durationMinutes: string;
  isPublished: boolean;
  /** Curriculum topics this lesson counts towards (lesson_topics), sorted. */
  topicIds: string[];
};

type Status = "all" | "published" | "draft";
type Counts = { all: number; published: number; draft: number };
type ListResponse = {
  lessons: Lesson[];
  counts?: Counts;
  nextOrder?: number | null;
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};
type OneResponse = { lesson: Lesson; progressCount: number; chapterCount: number; topicIds?: string[] };
type Editor = {
  id: string | null;
  record: Lesson | null;
  original: Draft;
  progressCount: number;
  chapterCount: number;
  loading: boolean;
};
type View = "write" | "preview" | "split";
type Errors = Partial<Record<keyof Draft, string>>;

const ENDPOINT = "/api/admin/lessons";
const PAGE_SIZE = 25;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_CONTENT = 500_000;

const EMPTY: Draft = {
  courseId: "",
  title: "",
  slug: "",
  description: "",
  content: "",
  orderIndex: "",
  durationMinutes: "",
  isPublished: false,
  topicIds: [],
};

const MAX_TOPICS = 3;

/*
 * Dark preview styles. Tailwind has no typography plugin here, so the
 * Markdown elements are styled directly.
 */
const PREVIEW =
  "min-w-0 text-[15px] leading-7 text-white/80 [&_h1]:mb-4 [&_h1]:mt-8 [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-white [&_h2]:mb-3 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-white [&_h4]:mt-5 [&_h4]:font-semibold [&_h4]:text-white [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_a]:text-blue-300 [&_a]:underline [&_strong]:text-white [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-black/40 [&_pre]:p-4 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_blockquote]:my-4 [&_blockquote]:rounded-lg [&_blockquote]:bg-white/[.05] [&_blockquote]:px-4 [&_blockquote]:py-2 [&_blockquote]:text-white/65 [&_table]:my-4 [&_table]:w-full [&_table]:text-left [&_table]:text-sm [&_th]:bg-white/[.07] [&_th]:px-3 [&_th]:py-2 [&_td]:bg-white/[.025] [&_td]:px-3 [&_td]:py-2 [&_img]:max-w-full [&_img]:rounded-lg [&_hr]:my-8 [&_hr]:border-0 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-2";

function MarkdownPreview({ source }: { source: string }) {
  // Rendering waits for typing to pause, so long lessons stay responsive.
  const deferred = useDeferredValue(source);
  if (!deferred.trim()) return <p className="text-sm text-white/35">Nothing to preview yet.</p>;
  return (
    <div className={PREVIEW}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
        {deferred}
      </ReactMarkdown>
    </div>
  );
}

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
}

function courseOf(lesson: Lesson): Course | null {
  return Array.isArray(lesson.courses) ? lesson.courses[0] ?? null : lesson.courses ?? null;
}

function toDraft(lesson: Lesson, topicIds: string[] = []): Draft {
  return {
    courseId: lesson.course_id,
    title: lesson.title,
    slug: lesson.slug,
    description: lesson.description ?? "",
    content: lesson.content ?? "",
    orderIndex: String(lesson.order_index),
    durationMinutes: lesson.duration_minutes ? String(lesson.duration_minutes) : "",
    isPublished: lesson.is_published,
    topicIds: [...topicIds].sort(),
  };
}

function sameDraft(a: Draft, b: Draft) {
  return (Object.keys(a) as (keyof Draft)[]).every((key) =>
    key === "topicIds" ? a.topicIds.join("|") === b.topicIds.join("|") : a[key] === b[key],
  );
}

type TopicModule = { id: string; moduleNumber: number; title: string; topics: { id: string; title: string }[] };

/**
 * The curriculum topics a lesson counts towards: finishing the lesson moves
 * these topics on the roadmap (lib/curriculum/topic-progress).
 */
function LessonTopicPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const [modules, setModules] = useState<TopicModule[] | null>(null);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/curriculum", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { modules?: TopicModule[] }) => {
        if (!cancelled) setModules(data.modules ?? []);
      })
      .catch(() => {
        if (!cancelled) setProblem("The topic list didn't load. Close the lesson and open it again to retry.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const full = value.length >= MAX_TOPICS;
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id].sort());

  return (
    <Field
      label="Curriculum topics"
      hint={`Finishing this lesson counts towards these topics on the roadmap. Pick up to ${MAX_TOPICS}.`}
    >
      <div className={`${surface} space-y-3 p-4`}>
        {problem && <p className="text-xs text-amber-300">{problem}</p>}
        {!modules && !problem && <p className="text-xs text-white/40">Loading topics…</p>}
        {modules?.map((module) => (
          <div key={module.id}>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/40">
              M{module.moduleNumber} · {module.title}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {module.topics.map((topic) => {
                const on = value.includes(topic.id);
                return (
                  <button
                    key={topic.id}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && full}
                    onClick={() => toggle(topic.id)}
                    className={`rounded-full px-3 py-1 text-xs transition ${
                      on
                        ? "bg-blue-500/25 text-blue-100 hover:bg-blue-500/35"
                        : "bg-white/[.06] text-white/70 hover:bg-white/[.1] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white/[.06]"
                    }`}
                  >
                    {topic.title}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Field>
  );
}

function wholeNumberIn(value: string, min: number, max: number) {
  const n = Number(value);
  return value.trim() !== "" && Number.isInteger(n) && n >= min && n <= max;
}

function validate(draft: Draft, isNew: boolean): Errors {
  const errors: Errors = {};
  if (!draft.courseId) errors.courseId = "Pick a course.";
  if (!draft.title.trim()) errors.title = "Enter a title.";
  else if (draft.title.trim().length > 160) errors.title = "Up to 160 characters.";
  if (!draft.slug) errors.slug = "Enter a slug.";
  else if (!SLUG_PATTERN.test(draft.slug)) errors.slug = "Use lowercase letters, numbers and single dashes.";
  else if (draft.slug.length > 120) errors.slug = "Up to 120 characters.";
  if (!(isNew && !draft.orderIndex.trim()) && !wholeNumberIn(draft.orderIndex, 1, 100000)) errors.orderIndex = "A whole number, 1 or more.";
  if (draft.durationMinutes.trim() && !wholeNumberIn(draft.durationMinutes, 1, 1440)) errors.durationMinutes = "1 to 1440 minutes.";
  if (draft.description.length > 5000) errors.description = "Up to 5,000 characters.";
  if (draft.content.length > MAX_CONTENT) errors.content = "Up to 500,000 characters.";
  return errors;
}

function message(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function readingStats(content: string) {
  const words = content.trim() ? content.trim().split(/\s+/).length : 0;
  // About 200 words a minute for technical text.
  return { words, minutes: words ? Math.max(1, Math.round(words / 200)) : 0 };
}

export default function AdminLessonsPage() {
  const { toast, confirm } = useAdminFeedback();

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesError, setCoursesError] = useState("");
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  // The URL's ?courseId= is read after mounting (the server has no URL here).
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<Status>("all");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [counts, setCounts] = useState<Counts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [editor, setEditor] = useState<Editor | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [view, setView] = useState<View>("write");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("courseId");
    if (fromUrl) setCourseFilter(fromUrl);
    setReady(true);
  }, []);

  useEffect(() => {
    fetchAllAdminPages<Course>("/api/admin/courses?sort=title&dir=asc", "courses")
      .then(setCourses)
      .catch((err) => setCoursesError(message(err, "Unable to load courses.")));
  }, []);

  // Only the newest list request may update the table.
  const listRequest = useRef(0);
  const loadLessons = useCallback(async () => {
    const id = ++listRequest.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (search.trim()) params.set("search", search.trim());
      if (courseFilter !== "all") params.set("courseId", courseFilter);
      if (status !== "all") params.set("published", String(status === "published"));
      const data = await apiRequest<ListResponse>(`${ENDPOINT}?${params}`);
      if (id !== listRequest.current) return;
      if (page > 1 && page > data.pagination.totalPages) {
        setPage(Math.max(1, data.pagination.totalPages));
        return;
      }
      setLessons(data.lessons ?? []);
      setCounts(data.counts ?? null);
      setPagination({ total: data.pagination.total, totalPages: data.pagination.totalPages });
    } catch (err) {
      if (id === listRequest.current) setError(message(err, "Unable to load lessons."));
    } finally {
      if (id === listRequest.current) setLoading(false);
    }
  }, [page, search, courseFilter, status]);

  useEffect(() => {
    if (ready) void loadLessons();
  }, [ready, loadLessons]);

  const courseTitle = useMemo(() => new Map(courses.map((c) => [c.id, c.title])), [courses]);

  /* ------------------------------- editor ------------------------------- */

  const openNew = useCallback(() => {
    const start: Draft = { ...EMPTY, courseId: courseFilter !== "all" ? courseFilter : "" };
    setEditor({ id: null, record: null, original: start, progressCount: 0, chapterCount: 0, loading: false });
    setDraft(start);
    setSlugTouched(false);
    setShowErrors(false);
    setServerErrors({});
    setSavedAt(null);
    setView("write");
  }, [courseFilter]);

  const openExisting = useCallback(
    async (id: string) => {
      setEditor({ id, record: null, original: EMPTY, progressCount: 0, chapterCount: 0, loading: true });
      setDraft(EMPTY);
      setShowErrors(false);
      setServerErrors({});
      setSavedAt(null);
      setView("write");
      try {
        // Fresh copy: the list leaves out content, and someone may have edited it since.
        const data = await apiRequest<OneResponse>(`${ENDPOINT}?id=${encodeURIComponent(id)}`);
        const start = toDraft(data.lesson, data.topicIds ?? []);
        setEditor({ id, record: data.lesson, original: start, progressCount: data.progressCount, chapterCount: data.chapterCount, loading: false });
        setDraft(start);
        setSlugTouched(true);
      } catch (err) {
        toast(message(err, "Unable to open the lesson."), "error");
        setEditor(null);
      }
    },
    [toast],
  );

  // Deep link: /admin/lessons?edit=<id> (old /admin/lessons/<id> pages redirect here).
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("edit");
    if (id) void openExisting(id);
  }, [openExisting]);

  const isNew = editor?.id === null;
  const dirty = editor !== null && !editor.loading && !sameDraft(draft, editor.original);
  const errors: Errors = { ...(showErrors ? validate(draft, isNew) : {}), ...serverErrors };
  const stats = readingStats(draft.content);

  // Leaving the page with unsaved edits asks first.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setServerErrors((current) => ({ ...current, [key]: undefined }));
  }

  const closeEditor = useCallback(async () => {
    if (saving || deleting) return;
    if (dirty && !(await confirm({ title: "Discard changes?", message: "Your edits to this lesson haven't been saved.", confirmLabel: "Discard", tone: "danger" }))) return;
    setEditor(null);
  }, [saving, deleting, dirty, confirm]);

  const save = useCallback(async () => {
    if (!editor || editor.loading || saving) return;
    setShowErrors(true);
    if (Object.keys(validate(draft, editor.id === null)).length) {
      toast("Fix the highlighted fields first.", "error");
      return;
    }
    if (editor.id && !dirty) return;
    setSaving(true);
    try {
      const body = {
        ...(editor.id ? { id: editor.id } : {}),
        courseId: draft.courseId,
        title: draft.title.trim(),
        slug: draft.slug,
        description: draft.description,
        content: draft.content,
        orderIndex: draft.orderIndex.trim() || null,
        durationMinutes: draft.durationMinutes.trim() || null,
        isPublished: draft.isPublished,
        topicIds: draft.topicIds,
      };
      const data = await apiRequest<{ lesson: Lesson; topicIds?: string[] }>(ENDPOINT, { method: editor.id ? "PATCH" : "POST", body: JSON.stringify(body) });
      const saved = toDraft(data.lesson, data.topicIds ?? draft.topicIds);
      // Stay in the editor; a new lesson becomes an existing one.
      setEditor((current) => (current ? { ...current, id: data.lesson.id, record: data.lesson, original: saved } : current));
      setDraft(saved);
      setSlugTouched(true);
      setShowErrors(false);
      setSavedAt(new Date().toISOString());
      toast(editor.id ? "Lesson saved." : "Lesson created.");
      void loadLessons();
    } catch (err) {
      const text = message(err, "Unable to save the lesson.");
      if (err instanceof ApiError && err.status === 409) {
        if (/slug/i.test(text)) setServerErrors({ slug: text });
        else if (/order/i.test(text)) setServerErrors({ orderIndex: text });
        else if (/another course/i.test(text)) setServerErrors({ courseId: text });
        else toast(text, "error");
      } else if (err instanceof ApiError && err.status === 400 && /content/i.test(text)) {
        setServerErrors({ content: text });
      } else {
        toast(text, "error");
      }
    } finally {
      setSaving(false);
    }
  }, [editor, saving, draft, dirty, toast, loadLessons]);

  // Ctrl+S / Cmd+S saves while the editor is open.
  useEffect(() => {
    if (!editor) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editor, save]);

  async function remove() {
    const record = editor?.record;
    if (!record || deleting) return;
    const ok = await confirm({
      title: `Delete "${record.title}"?`,
      message:
        "This can't be undone. A lesson that learners have used (progress, notes, quiz or practice results) can't be deleted: unpublish it instead.",
      confirmLabel: "Delete lesson",
      tone: "danger",
      requireText: record.is_published ? record.slug : undefined,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await apiRequest(ENDPOINT, { method: "DELETE", body: JSON.stringify({ id: record.id }) });
      toast("Lesson deleted.");
      setEditor(null);
      void loadLessons();
    } catch (err) {
      toast(message(err, "Unable to delete the lesson."), "error");
    } finally {
      setDeleting(false);
    }
  }

  async function togglePublished(lesson: Lesson) {
    if (busyId) return;
    setBusyId(lesson.id);
    try {
      await apiRequest(ENDPOINT, { method: "PATCH", body: JSON.stringify({ id: lesson.id, isPublished: !lesson.is_published }) });
      toast(lesson.is_published ? `"${lesson.title}" is now a draft.` : `"${lesson.title}" is published.`);
      void loadLessons();
    } catch (err) {
      toast(message(err, "Unable to change the status."), "error");
    } finally {
      setBusyId(null);
    }
  }

  /* -------------------------------- table -------------------------------- */

  const columns: AdminColumn<Lesson>[] = [
    { key: "order_index", label: "#", render: (row) => <span className="tabular-nums text-white/45">{row.order_index}</span>, className: "w-12" },
    {
      key: "title",
      label: "Lesson",
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-white/90">{row.title}</p>
          <p className="truncate font-mono text-xs text-white/35">/learn/{row.slug}</p>
        </div>
      ),
    },
    {
      key: "course_id",
      label: "Course",
      render: (row) => <span className="line-clamp-1 text-white/55">{courseOf(row)?.title ?? courseTitle.get(row.course_id) ?? "Unknown course"}</span>,
    },
    {
      key: "duration_minutes",
      label: "Length",
      render: (row) =>
        row.duration_minutes ? (
          <span className="inline-flex items-center gap-1.5 text-white/50"><Clock3 className="h-3.5 w-3.5" />{row.duration_minutes} min</span>
        ) : (
          <span className="text-white/25">—</span>
        ),
    },
    {
      key: "is_published",
      label: "Status",
      render: (row) => (
        <button
          type="button"
          disabled={busyId !== null}
          onClick={(e) => {
            e.stopPropagation();
            void togglePublished(row);
          }}
          title={row.is_published ? "Click to unpublish" : "Click to publish"}
          className="rounded-md transition hover:opacity-80 disabled:opacity-40"
        >
          <Badge tone={row.is_published ? "success" : "neutral"}>{busyId === row.id ? "Saving…" : row.is_published ? "Published" : "Draft"}</Badge>
        </button>
      ),
    },
    { key: "updated_at", label: "Updated", render: (row) => <span className="text-white/45">{timeAgo(row.updated_at ?? row.created_at)}</span> },
  ];

  const filtered = Boolean(search.trim()) || status !== "all" || courseFilter !== "all";
  const record = editor?.record ?? null;
  const slugWarning =
    record && record.is_published && draft.slug !== record.slug ? "Changing the slug of a published lesson breaks saved links and old practice history." : undefined;

  return (
    <AdminPage
      title="Lessons"
      description="Write lessons in Markdown with LaTeX, order them within a course and publish when ready."
      actions={
        <Button variant="primary" onClick={openNew} disabled={courses.length === 0}>
          <Plus className="h-4 w-4" />
          New lesson
        </Button>
      }
    >
      <StatGrid cols={3}>
        <StatCard label={courseFilter === "all" ? "Lessons" : "Lessons in this course"} value={counts?.all ?? "—"} icon={<BookOpen className="h-4 w-4" />} tone="info" />
        <StatCard label="Published" value={counts?.published ?? "—"} tone="success" sub="Visible to learners" />
        <StatCard label="Drafts" value={counts?.draft ?? "—"} sub="Only admins can see these" />
      </StatGrid>

      {coursesError && <ErrorState message={coursesError} />}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchBox value={search} onChange={(value) => { setPage(1); setSearch(value); }} placeholder="Search by title, slug or description" />
        <select
          aria-label="Course"
          value={courseFilter}
          onChange={(e) => { setPage(1); setCourseFilter(e.target.value); }}
          className={`${selectClass} lg:w-72`}
        >
          <option value="all">All courses</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <FilterTabs
          label="Status"
          value={status}
          onChange={(value) => { setPage(1); setStatus(value); }}
          options={[
            { value: "all", label: "All", count: counts?.all },
            { value: "published", label: "Published", count: counts?.published },
            { value: "draft", label: "Drafts", count: counts?.draft },
          ]}
        />
      </div>

      {error && <ErrorState message={error} onRetry={() => void loadLessons()} />}

      {!loading && !error && lessons.length === 0 && !filtered ? (
        <EmptyState
          icon={<BookOpen className="h-8 w-8" />}
          title="No lessons yet"
          message={courses.length ? "Write the first lesson for one of your courses." : "Create a course first, then add lessons to it."}
          action={courses.length ? <Button variant="primary" onClick={openNew}><Plus className="h-4 w-4" />New lesson</Button> : <Button href="/admin/courses">Go to courses</Button>}
        />
      ) : (
        !error && (
          <DataTable
            rows={lessons}
            columns={columns}
            loading={loading}
            onSelect={(row) => void openExisting(row.id)}
            selectedKey={editor?.id ?? null}
            emptyTitle="No matching lessons"
            emptyMessage="Try another search, course or status."
          />
        )
      )}

      <Pagination page={page} totalPages={pagination.totalPages} onPage={setPage} total={pagination.total} pageSize={PAGE_SIZE} />

      {editor && (
        <Drawer
          width="max-w-[1400px]"
          title={isNew ? "New lesson" : record?.title || "Edit lesson"}
          subtitle={
            editor.loading ? "Loading…" : (
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {record && <span>{courseTitle.get(record.course_id) ?? "Course"}</span>}
                {record && <span>Updated {timeAgo(record.updated_at ?? record.created_at)}</span>}
                <span>Ctrl+S to save</span>
              </span>
            )
          }
          onClose={() => void closeEditor()}
          footer={
            <>
              <div className="flex items-center gap-3">
                {record && (
                  <Button variant="danger" onClick={() => void remove()} loading={deleting} disabled={saving}>
                    {!deleting && <Trash2 className="h-4 w-4" />}
                    Delete
                  </Button>
                )}
                <span className="text-xs text-white/40" aria-live="polite">
                  {saving ? "Saving…" : dirty ? "Unsaved changes" : savedAt ? `Saved ${timeAgo(savedAt)}` : ""}
                </span>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => void closeEditor()} disabled={saving || deleting}>Close</Button>
                <Button variant="primary" onClick={() => void save()} loading={saving} disabled={editor.loading || deleting || (!isNew && !dirty)}>
                  {isNew ? "Create lesson" : "Save"}
                </Button>
              </div>
            </>
          }
        >
          {editor.loading ? (
            <LoadingState rows={8} />
          ) : (
            <div className="space-y-6">
              {editor.progressCount > 0 && (
                <p className="rounded-xl bg-blue-500/10 px-4 py-3 text-xs leading-5 text-blue-100">
                  {editor.progressCount} {editor.progressCount === 1 ? "learner has" : "learners have"} progress in this lesson. It can&apos;t move to another course or be deleted. Unpublish it to hide it.
                </p>
              )}

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_110px_120px]">
                <Field label="Course" required error={errors.courseId}>
                  <select
                    className={selectClass}
                    value={draft.courseId}
                    disabled={editor.progressCount > 0}
                    onChange={(e) => update("courseId", e.target.value)}
                  >
                    <option value="">Pick a course</option>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                </Field>
                <Field label="Title" required error={errors.title}>
                  <input
                    autoFocus={isNew}
                    className={inputClass}
                    value={draft.title}
                    maxLength={160}
                    placeholder="Introduction to qubits"
                    onChange={(e) => {
                      const title = e.target.value;
                      setDraft((current) => ({ ...current, title, slug: slugTouched ? current.slug : slugify(title) }));
                      setServerErrors((current) => ({ ...current, title: undefined, slug: slugTouched ? current.slug : undefined }));
                    }}
                  />
                </Field>
                <Field label="Slug" required error={errors.slug} hint={slugWarning}>
                  <input
                    className={`${inputClass} font-mono`}
                    value={draft.slug}
                    maxLength={120}
                    placeholder="introduction-to-qubits"
                    onChange={(e) => {
                      setSlugTouched(true);
                      update("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"));
                    }}
                  />
                </Field>
                <Field label="Order" required={!isNew} error={errors.orderIndex}>
                  <input
                    className={inputClass}
                    inputMode="numeric"
                    value={draft.orderIndex}
                    placeholder={isNew ? "Last" : "1"}
                    onChange={(e) => update("orderIndex", e.target.value.replace(/[^\d]/g, ""))}
                  />
                </Field>
                <Field label="Minutes" error={errors.durationMinutes}>
                  <input
                    className={inputClass}
                    inputMode="numeric"
                    value={draft.durationMinutes}
                    placeholder={stats.minutes ? String(stats.minutes) : "30"}
                    onChange={(e) => update("durationMinutes", e.target.value.replace(/[^\d]/g, ""))}
                  />
                </Field>
              </div>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
                <Field label="Short description" error={errors.description} hint="Shown under the lesson title.">
                  <textarea
                    className={`${textareaClass} min-h-20`}
                    rows={2}
                    maxLength={5000}
                    value={draft.description}
                    placeholder="One or two sentences about what this lesson covers."
                    onChange={(e) => update("description", e.target.value)}
                  />
                </Field>
                <div className="rounded-xl bg-white/[.03] p-4">
                  <Toggle
                    checked={draft.isPublished}
                    onChange={(value) => update("isPublished", value)}
                    label="Published"
                    description="Learners can open published lessons in published courses."
                  />
                </div>
              </div>

              <LessonTopicPicker value={draft.topicIds} onChange={(ids) => update("topicIds", ids)} />

              <section aria-label="Lesson content" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Content</h3>
                    <p className="mt-0.5 text-xs text-white/40">
                      Markdown with LaTeX: <code className="font-mono text-white/55">$x^2$</code> inline, <code className="font-mono text-white/55">$$…$$</code> for a block.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs tabular-nums text-white/40">
                      {stats.words.toLocaleString("en-IN")} words · ~{stats.minutes} min read
                      {stats.minutes > 0 && draft.durationMinutes !== String(stats.minutes) && (
                        <button type="button" onClick={() => update("durationMinutes", String(stats.minutes))} className="ml-2 font-medium text-blue-300 hover:text-blue-200">
                          Use as length
                        </button>
                      )}
                    </span>
                    <FilterTabs
                      label="Editor view"
                      value={view}
                      onChange={setView}
                      options={[
                        { value: "write", label: "Write" },
                        { value: "split", label: "Split" },
                        { value: "preview", label: "Preview" },
                      ]}
                    />
                  </div>
                </div>

                {errors.content && <p className="text-xs text-red-300">{errors.content}</p>}

                <div className={view === "split" ? "grid gap-4 lg:grid-cols-2" : ""}>
                  {view !== "preview" && (
                    <textarea
                      aria-label="Lesson content (Markdown)"
                      className={`${textareaClass} min-h-[60vh] font-mono text-[13px] leading-6`}
                      value={draft.content}
                      spellCheck
                      placeholder={"# Lesson heading\n\nWrite the lesson in Markdown. Use $\\alpha|0\\rangle + \\beta|1\\rangle$ for maths."}
                      onChange={(e) => update("content", e.target.value)}
                    />
                  )}
                  {view !== "write" && (
                    <div className="max-h-[75vh] min-h-[60vh] overflow-y-auto rounded-lg bg-white/[.03] px-6 py-5">
                      <p className="mb-4 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[.08em] text-white/30">
                        <Eye className="h-3.5 w-3.5" />Preview
                      </p>
                      <MarkdownPreview source={draft.content} />
                    </div>
                  )}
                </div>
                <p className="flex items-center gap-4 text-xs text-white/30">
                  <span className="inline-flex items-center gap-1"><PenLine className="h-3 w-3" />{draft.content.length.toLocaleString("en-IN")} / 500,000 characters</span>
                  <span className="hidden items-center gap-1 lg:inline-flex"><Columns2 className="h-3 w-3" />Split view shows the preview beside the text</span>
                </p>
              </section>
            </div>
          )}
        </Drawer>
      )}
    </AdminPage>
  );
}

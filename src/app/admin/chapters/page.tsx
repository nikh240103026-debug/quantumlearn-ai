"use client";

/*
 * Chapters manager. A chapter is a part of a lesson, written in
 * Markdown with LaTeX, with its own order and publish state.
 */

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { Eye, Network, Plus, Trash2 } from "lucide-react";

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
  textareaClass,
  timeAgo,
  useAdminFeedback,
  type AdminColumn,
} from "@/components/admin/AdminUI";
import { fetchAllAdminPages } from "@/components/admin/fetchAllAdminPages";

type CourseRef = { id: string; title: string; slug: string };
type Lesson = { id: string; title: string; slug: string; course_id: string; order_index?: number; courses?: CourseRef | CourseRef[] | null };

type Chapter = {
  id: string;
  lesson_id: string;
  title: string;
  slug: string;
  description: string | null;
  content?: string | null;
  order_index: number;
  is_published: boolean;
  created_at: string;
  updated_at: string | null;
  lessons?: Lesson | Lesson[] | null;
};

type Draft = {
  lessonId: string;
  title: string;
  slug: string;
  description: string;
  content: string;
  orderIndex: string;
  isPublished: boolean;
};

type Status = "all" | "published" | "draft";
type Counts = { all: number; published: number; draft: number };
type ListResponse = {
  chapters: Chapter[];
  counts?: Counts;
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};
type Editor = { id: string | null; record: Chapter | null; original: Draft; lessonProgress: number; loading: boolean };
type View = "write" | "preview" | "split";
type Errors = Partial<Record<keyof Draft, string>>;

const ENDPOINT = "/api/admin/chapters";
const PAGE_SIZE = 25;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMPTY: Draft = { lessonId: "", title: "", slug: "", description: "", content: "", orderIndex: "", isPublished: false };

const PREVIEW =
  "min-w-0 text-[15px] leading-7 text-white/80 [&_h1]:mb-4 [&_h1]:mt-8 [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-white [&_h2]:mb-3 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-white [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_a]:text-blue-300 [&_a]:underline [&_strong]:text-white [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-black/40 [&_pre]:p-4 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_blockquote]:my-4 [&_blockquote]:rounded-lg [&_blockquote]:bg-white/[.05] [&_blockquote]:px-4 [&_blockquote]:py-2 [&_blockquote]:text-white/65 [&_table]:my-4 [&_table]:w-full [&_table]:text-left [&_table]:text-sm [&_th]:bg-white/[.07] [&_th]:px-3 [&_th]:py-2 [&_td]:bg-white/[.025] [&_td]:px-3 [&_td]:py-2 [&_img]:max-w-full [&_img]:rounded-lg [&_hr]:my-8 [&_hr]:border-0 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-2";

function MarkdownPreview({ source }: { source: string }) {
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

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

function toDraft(chapter: Chapter): Draft {
  return {
    lessonId: chapter.lesson_id,
    title: chapter.title,
    slug: chapter.slug,
    description: chapter.description ?? "",
    content: chapter.content ?? "",
    orderIndex: String(chapter.order_index),
    isPublished: chapter.is_published,
  };
}

function sameDraft(a: Draft, b: Draft) {
  return (Object.keys(a) as (keyof Draft)[]).every((key) => a[key] === b[key]);
}

function validate(draft: Draft, isNew: boolean): Errors {
  const errors: Errors = {};
  if (!draft.lessonId) errors.lessonId = "Pick a lesson.";
  if (!draft.title.trim()) errors.title = "Enter a title.";
  else if (draft.title.trim().length > 160) errors.title = "Up to 160 characters.";
  if (!draft.slug) errors.slug = "Enter a slug.";
  else if (!SLUG_PATTERN.test(draft.slug)) errors.slug = "Use lowercase letters, numbers and single dashes.";
  const order = Number(draft.orderIndex);
  if (!(isNew && !draft.orderIndex.trim()) && !(draft.orderIndex.trim() && Number.isInteger(order) && order >= 1 && order <= 100000)) {
    errors.orderIndex = "A whole number, 1 or more.";
  }
  if (draft.description.length > 5000) errors.description = "Up to 5,000 characters.";
  if (draft.content.length > 500_000) errors.content = "Up to 500,000 characters.";
  return errors;
}

function message(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function AdminChaptersPage() {
  const { toast, confirm } = useAdminFeedback();

  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [lessonsError, setLessonsError] = useState("");
  const [lessonsLoading, setLessonsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [lessonFilter, setLessonFilter] = useState("all");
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

  useEffect(() => {
    // Every lesson (not just the first page) for the parent picker.
    fetchAllAdminPages<Lesson>("/api/admin/lessons", "lessons")
      .then(setLessons)
      .catch((err) => setLessonsError(message(err, "Unable to load lessons.")))
      .finally(() => setLessonsLoading(false));
  }, []);

  // Lessons grouped by course, for the pickers.
  const lessonGroups = useMemo(() => {
    const groups = new Map<string, { id: string; title: string; lessons: Lesson[] }>();
    for (const lesson of lessons) {
      const course = one(lesson.courses);
      const key = lesson.course_id;
      if (!groups.has(key)) groups.set(key, { id: key, title: course?.title ?? "Unknown course", lessons: [] });
      groups.get(key)!.lessons.push(lesson);
    }
    return [...groups.values()].sort((a, b) => a.title.localeCompare(b.title));
  }, [lessons]);
  const lessonById = useMemo(() => new Map(lessons.map((l) => [l.id, l])), [lessons]);

  const listRequest = useRef(0);
  const loadChapters = useCallback(async () => {
    const id = ++listRequest.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (search.trim()) params.set("search", search.trim());
      if (lessonFilter !== "all") params.set("lessonId", lessonFilter);
      if (status !== "all") params.set("published", String(status === "published"));
      const data = await apiRequest<ListResponse>(`${ENDPOINT}?${params}`);
      if (id !== listRequest.current) return;
      if (page > 1 && page > data.pagination.totalPages) {
        setPage(Math.max(1, data.pagination.totalPages));
        return;
      }
      setChapters(data.chapters ?? []);
      setCounts(data.counts ?? null);
      setPagination({ total: data.pagination.total, totalPages: data.pagination.totalPages });
    } catch (err) {
      if (id === listRequest.current) setError(message(err, "Unable to load chapters."));
    } finally {
      if (id === listRequest.current) setLoading(false);
    }
  }, [page, search, lessonFilter, status]);

  useEffect(() => {
    void loadChapters();
  }, [loadChapters]);

  /* ------------------------------- editor ------------------------------- */

  function openNew() {
    const start: Draft = { ...EMPTY, lessonId: lessonFilter !== "all" ? lessonFilter : "" };
    setEditor({ id: null, record: null, original: start, lessonProgress: 0, loading: false });
    setDraft(start);
    setSlugTouched(false);
    setShowErrors(false);
    setServerErrors({});
    setView("write");
  }

  async function openExisting(id: string) {
    setEditor({ id, record: null, original: EMPTY, lessonProgress: 0, loading: true });
    setDraft(EMPTY);
    setShowErrors(false);
    setServerErrors({});
    setView("write");
    try {
      const data = await apiRequest<{ chapter: Chapter; lessonProgressCount: number }>(`${ENDPOINT}?id=${encodeURIComponent(id)}`);
      const start = toDraft(data.chapter);
      setEditor({ id, record: data.chapter, original: start, lessonProgress: data.lessonProgressCount, loading: false });
      setDraft(start);
      setSlugTouched(true);
    } catch (err) {
      toast(message(err, "Unable to open the chapter."), "error");
      setEditor(null);
    }
  }

  const isNew = editor?.id === null;
  const dirty = editor !== null && !editor.loading && !sameDraft(draft, editor.original);
  const errors: Errors = { ...(showErrors ? validate(draft, isNew) : {}), ...serverErrors };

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
    if (dirty && !(await confirm({ title: "Discard changes?", message: "Your edits to this chapter haven't been saved.", confirmLabel: "Discard", tone: "danger" }))) return;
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
      const data = await apiRequest<{ chapter: Chapter }>(ENDPOINT, {
        method: editor.id ? "PATCH" : "POST",
        body: JSON.stringify({
          ...(editor.id ? { id: editor.id } : {}),
          lessonId: draft.lessonId,
          title: draft.title.trim(),
          slug: draft.slug,
          description: draft.description,
          content: draft.content,
          orderIndex: draft.orderIndex.trim() || null,
          isPublished: draft.isPublished,
        }),
      });
      const saved = toDraft(data.chapter);
      setEditor((current) => (current ? { ...current, id: data.chapter.id, record: data.chapter, original: saved } : current));
      setDraft(saved);
      setSlugTouched(true);
      setShowErrors(false);
      toast(editor.id ? "Chapter saved." : "Chapter created.");
      void loadChapters();
    } catch (err) {
      const text = message(err, "Unable to save the chapter.");
      if (err instanceof ApiError && err.status === 409 && /slug/i.test(text)) setServerErrors({ slug: text });
      else if (err instanceof ApiError && err.status === 409 && /order/i.test(text)) setServerErrors({ orderIndex: text });
      else toast(text, "error");
    } finally {
      setSaving(false);
    }
  }, [editor, saving, draft, dirty, toast, loadChapters]);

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
    const progress = editor?.lessonProgress ?? 0;
    const ok = await confirm({
      title: `Delete "${record.title}"?`,
      message: progress
        ? `${progress} ${progress === 1 ? "learner has" : "learners have"} progress in this chapter's lesson. Unpublishing is usually the better choice. Their progress records stay either way.`
        : "This can't be undone.",
      confirmLabel: "Delete chapter",
      tone: "danger",
      requireText: progress ? record.slug : undefined,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await apiRequest(ENDPOINT, { method: "DELETE", body: JSON.stringify({ id: record.id, force: progress > 0 }) });
      toast("Chapter deleted.");
      setEditor(null);
      void loadChapters();
    } catch (err) {
      toast(message(err, "Unable to delete the chapter."), "error");
    } finally {
      setDeleting(false);
    }
  }

  async function togglePublished(chapter: Chapter) {
    if (busyId) return;
    setBusyId(chapter.id);
    try {
      await apiRequest(ENDPOINT, { method: "PATCH", body: JSON.stringify({ id: chapter.id, isPublished: !chapter.is_published }) });
      toast(chapter.is_published ? `"${chapter.title}" is now a draft.` : `"${chapter.title}" is published.`);
      void loadChapters();
    } catch (err) {
      toast(message(err, "Unable to change the status."), "error");
    } finally {
      setBusyId(null);
    }
  }

  /* -------------------------------- table -------------------------------- */

  const columns: AdminColumn<Chapter>[] = [
    { key: "order_index", label: "#", render: (row) => <span className="tabular-nums text-white/45">{row.order_index}</span>, className: "w-12" },
    {
      key: "title",
      label: "Chapter",
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-white/90">{row.title}</p>
          <p className="truncate font-mono text-xs text-white/35">{row.slug}</p>
        </div>
      ),
    },
    {
      key: "lesson_id",
      label: "Lesson",
      render: (row) => {
        const lesson = one(row.lessons) ?? lessonById.get(row.lesson_id) ?? null;
        const course = lessonById.get(row.lesson_id) ? one(lessonById.get(row.lesson_id)!.courses) : null;
        return (
          <div className="min-w-0">
            <p className="truncate text-white/70">{lesson?.title ?? "Unknown lesson"}</p>
            {course && <p className="truncate text-xs text-white/35">{course.title}</p>}
          </div>
        );
      },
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

  const filtered = Boolean(search.trim()) || status !== "all" || lessonFilter !== "all";
  const record = editor?.record ?? null;

  const lessonOptions = lessonGroups.map((group) => (
    <optgroup key={group.id} label={group.title}>
      {group.lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
    </optgroup>
  ));

  return (
    <AdminPage
      title="Chapters"
      description="Split a lesson into ordered parts. Each chapter has its own Markdown content and publish state."
      actions={
        <Button variant="primary" onClick={openNew} disabled={lessonsLoading || lessons.length === 0}>
          <Plus className="h-4 w-4" />
          New chapter
        </Button>
      }
    >
      <StatGrid cols={3}>
        <StatCard label={lessonFilter === "all" ? "Chapters" : "Chapters in this lesson"} value={counts?.all ?? "—"} icon={<Network className="h-4 w-4" />} tone="info" />
        <StatCard label="Published" value={counts?.published ?? "—"} tone="success" />
        <StatCard label="Drafts" value={counts?.draft ?? "—"} />
      </StatGrid>

      {lessonsError && <ErrorState message={lessonsError} />}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchBox value={search} onChange={(value) => { setPage(1); setSearch(value); }} placeholder="Search by title, slug or description" />
        <select
          aria-label="Lesson"
          value={lessonFilter}
          onChange={(e) => { setPage(1); setLessonFilter(e.target.value); }}
          className={`${selectClass} lg:w-80`}
        >
          <option value="all">All lessons</option>
          {lessonOptions}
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

      {error && <ErrorState message={error} onRetry={() => void loadChapters()} />}

      {!loading && !error && chapters.length === 0 && !filtered ? (
        <EmptyState
          icon={<Network className="h-8 w-8" />}
          title="No chapters yet"
          message={lessons.length ? "Add a chapter to split a long lesson into parts." : "Create a lesson first, then split it into chapters."}
          action={lessons.length ? <Button variant="primary" onClick={openNew}><Plus className="h-4 w-4" />New chapter</Button> : <Button href="/admin/lessons">Go to lessons</Button>}
        />
      ) : (
        !error && (
          <DataTable
            rows={chapters}
            columns={columns}
            loading={loading}
            onSelect={(row) => void openExisting(row.id)}
            selectedKey={editor?.id ?? null}
            emptyTitle="No matching chapters"
            emptyMessage="Try another search, lesson or status."
          />
        )
      )}

      <Pagination page={page} totalPages={pagination.totalPages} onPage={setPage} total={pagination.total} pageSize={PAGE_SIZE} />

      {editor && (
        <Drawer
          width="max-w-[1200px]"
          title={isNew ? "New chapter" : record?.title || "Edit chapter"}
          subtitle={editor.loading ? "Loading…" : <>{record ? `Updated ${timeAgo(record.updated_at ?? record.created_at)} · ` : ""}Ctrl+S to save</>}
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
                <span className="text-xs text-white/40" aria-live="polite">{saving ? "Saving…" : dirty ? "Unsaved changes" : ""}</span>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => void closeEditor()} disabled={saving || deleting}>Close</Button>
                <Button variant="primary" onClick={() => void save()} loading={saving} disabled={editor.loading || deleting || (!isNew && !dirty)}>
                  {isNew ? "Create chapter" : "Save"}
                </Button>
              </div>
            </>
          }
        >
          {editor.loading ? (
            <LoadingState rows={8} />
          ) : (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_110px]">
                <Field label="Lesson" required error={errors.lessonId}>
                  <select className={selectClass} value={draft.lessonId} onChange={(e) => update("lessonId", e.target.value)}>
                    <option value="">Pick a lesson</option>
                    {lessonOptions}
                  </select>
                </Field>
                <Field label="Title" required error={errors.title}>
                  <input
                    autoFocus={isNew}
                    className={inputClass}
                    value={draft.title}
                    maxLength={160}
                    placeholder="Quantum states"
                    onChange={(e) => {
                      const title = e.target.value;
                      setDraft((current) => ({ ...current, title, slug: slugTouched ? current.slug : slugify(title) }));
                      setServerErrors((current) => ({ ...current, title: undefined, slug: slugTouched ? current.slug : undefined }));
                    }}
                  />
                </Field>
                <Field label="Slug" required error={errors.slug} hint="Unique within the lesson.">
                  <input
                    className={`${inputClass} font-mono`}
                    value={draft.slug}
                    maxLength={120}
                    placeholder="quantum-states"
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
              </div>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
                <Field label="Short description" error={errors.description}>
                  <textarea
                    className={`${textareaClass} min-h-20`}
                    rows={2}
                    maxLength={5000}
                    value={draft.description}
                    placeholder="What this chapter covers."
                    onChange={(e) => update("description", e.target.value)}
                  />
                </Field>
                <div className="rounded-xl bg-white/[.03] p-4">
                  <Toggle checked={draft.isPublished} onChange={(value) => update("isPublished", value)} label="Published" description="Drafts stay hidden from learners." />
                </div>
              </div>

              <section aria-label="Chapter content" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Content</h3>
                    <p className="mt-0.5 text-xs text-white/40">Markdown with LaTeX.</p>
                  </div>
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
                {errors.content && <p className="text-xs text-red-300">{errors.content}</p>}
                <div className={view === "split" ? "grid gap-4 lg:grid-cols-2" : ""}>
                  {view !== "preview" && (
                    <textarea
                      aria-label="Chapter content (Markdown)"
                      className={`${textareaClass} min-h-[55vh] font-mono text-[13px] leading-6`}
                      value={draft.content}
                      spellCheck
                      placeholder={"# Chapter heading\n\nWrite the chapter in Markdown."}
                      onChange={(e) => update("content", e.target.value)}
                    />
                  )}
                  {view !== "write" && (
                    <div className="max-h-[70vh] min-h-[55vh] overflow-y-auto rounded-lg bg-white/[.03] px-6 py-5">
                      <p className="mb-4 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[.08em] text-white/30"><Eye className="h-3.5 w-3.5" />Preview</p>
                      <MarkdownPreview source={draft.content} />
                    </div>
                  )}
                </div>
                <p className="text-xs text-white/30">{draft.content.length.toLocaleString("en-IN")} / 500,000 characters</p>
              </section>
            </div>
          )}
        </Drawer>
      )}
    </AdminPage>
  );
}

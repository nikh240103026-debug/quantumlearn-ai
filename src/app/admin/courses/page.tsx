"use client";

/*
 * Courses manager: list, search, create, edit, publish and delete.
 * Lessons are managed on /admin/lessons (linked from each row).
 */

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, GraduationCap, Plus, Trash2 } from "lucide-react";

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
  type SortState,
} from "@/components/admin/AdminUI";

type Course = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  level: string | null;
  is_published: boolean;
  lesson_count?: number;
  published_lesson_count?: number;
  created_at?: string | null;
  updated_at?: string | null;
};

type Draft = {
  title: string;
  slug: string;
  description: string;
  level: string;
  isPublished: boolean;
};

type Status = "all" | "published" | "draft";
type Counts = { all: number; published: number; draft: number };

type ListResponse = {
  courses?: Course[];
  counts?: Counts;
  pagination?: { page: number; totalPages: number; total: number };
};

const ENDPOINT = "/api/admin/courses";
const PAGE_SIZE = 20;
const LEVELS = ["Beginner", "Intermediate", "Advanced"];
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMPTY: Draft = { title: "", slug: "", description: "", level: "Beginner", isPublished: false };

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
}

function toDraft(course: Course): Draft {
  // Older rows may hold "beginner" or "basic"; show the matching option.
  const level = LEVELS.find((l) => l.toLowerCase() === (course.level ?? "").toLowerCase()) ?? "Beginner";
  return { title: course.title, slug: course.slug, description: course.description ?? "", level, isPublished: course.is_published };
}

function validate(draft: Draft): Partial<Record<keyof Draft, string>> {
  const errors: Partial<Record<keyof Draft, string>> = {};
  if (!draft.title.trim()) errors.title = "Enter a title.";
  else if (draft.title.trim().length > 200) errors.title = "Up to 200 characters.";
  if (!draft.slug.trim()) errors.slug = "Enter a slug.";
  else if (!SLUG_PATTERN.test(draft.slug)) errors.slug = "Use lowercase letters, numbers and single dashes.";
  else if (draft.slug.length > 120) errors.slug = "Up to 120 characters.";
  if (draft.description.length > 10000) errors.description = "Up to 10,000 characters.";
  return errors;
}

function message(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function CoursesPage() {
  const { toast, confirm } = useAdminFeedback();

  const [rows, setRows] = useState<Course[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [sort, setSort] = useState<SortState>({ key: "created_at", dir: "desc" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Editor: `original` is what was loaded, for the unsaved-changes check.
  const [editing, setEditing] = useState<{ course: Course | null; original: Draft } | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Ignore responses from superseded requests (fast paging/search).
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), sort: sort.key, dir: sort.dir });
      if (search.trim()) query.set("search", search.trim());
      if (status !== "all") query.set("published", String(status === "published"));
      const data = await apiRequest<ListResponse>(`${ENDPOINT}?${query}`);
      if (requestId !== requestRef.current) return;
      const pages = data.pagination?.totalPages ?? 0;
      // Deleting the last row of the last page: step back a page.
      if (page > 1 && page > pages) {
        setPage(Math.max(1, pages));
        return;
      }
      setRows(data.courses ?? []);
      setCounts(data.counts ?? null);
      setTotalPages(pages);
      setTotal(data.pagination?.total ?? 0);
    } catch (err) {
      if (requestId === requestRef.current) setError(message(err, "Unable to load courses."));
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [page, search, status, sort]);

  useEffect(() => {
    void load();
  }, [load]);

  const openEditor = useCallback((course: Course | null) => {
    const start = course ? toDraft(course) : { ...EMPTY };
    setEditing({ course, original: start });
    setDraft(start);
    setSlugTouched(Boolean(course));
    setShowErrors(false);
    setServerErrors({});
  }, []);

  // Deep link: /admin/courses?edit=<id> (old /admin/courses/<id> pages redirect here).
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("edit");
    if (!id) return;
    apiRequest<{ course: Course }>(`${ENDPOINT}?id=${encodeURIComponent(id)}`)
      .then((data) => openEditor(data.course))
      .catch((err) => toast(message(err, "Course not found."), "error"));
  }, [openEditor, toast]);

  const dirty = editing !== null && JSON.stringify(draft) !== JSON.stringify(editing.original);
  const errors = { ...(showErrors ? validate(draft) : {}), ...serverErrors };

  const closeEditor = useCallback(async () => {
    if (saving || deleting) return;
    if (dirty && !(await confirm({ title: "Discard changes?", message: "Your edits to this course haven't been saved.", confirmLabel: "Discard", tone: "danger" }))) return;
    setEditing(null);
  }, [saving, deleting, dirty, confirm]);

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setServerErrors((current) => ({ ...current, [key]: undefined }));
  }

  const save = useCallback(async () => {
    if (!editing || saving) return;
    setShowErrors(true);
    if (Object.keys(validate(draft)).length) return;
    setSaving(true);
    try {
      const id = editing.course?.id;
      await apiRequest(ENDPOINT, {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify({ ...(id ? { id } : {}), ...draft, title: draft.title.trim() }),
      });
      toast(id ? "Course saved." : "Course created.");
      setEditing(null);
      void load();
    } catch (err) {
      const text = message(err, "Unable to save the course.");
      if (err instanceof ApiError && err.status === 409 && /slug/i.test(text)) setServerErrors({ slug: text });
      else toast(text, "error");
    } finally {
      setSaving(false);
    }
  }, [editing, saving, draft, toast, load]);

  // Ctrl+S / Cmd+S saves while the editor is open.
  useEffect(() => {
    if (!editing) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, save]);

  async function remove() {
    const course = editing?.course;
    if (!course || deleting) return;
    const lessons = course.lesson_count ?? 0;
    const ok = await confirm({
      title: `Delete "${course.title}"?`,
      message: lessons
        ? `This also deletes its ${lessons} ${lessons === 1 ? "lesson" : "lessons"} and their chapters. It's blocked if any learner has enrolled, made progress or left a review: unpublish the course instead.`
        : "This can't be undone. It's blocked if any learner has enrolled or left a review: unpublish the course instead.",
      confirmLabel: "Delete course",
      tone: "danger",
      requireText: lessons ? course.slug : undefined,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await apiRequest(ENDPOINT, { method: "DELETE", body: JSON.stringify({ id: course.id, deleteLessons: lessons > 0 }) });
      toast("Course deleted.");
      setEditing(null);
      void load();
    } catch (err) {
      toast(message(err, "Unable to delete the course."), "error");
    } finally {
      setDeleting(false);
    }
  }

  async function togglePublished(course: Course) {
    if (busyId) return;
    setBusyId(course.id);
    try {
      await apiRequest(ENDPOINT, { method: "PATCH", body: JSON.stringify({ id: course.id, isPublished: !course.is_published }) });
      toast(course.is_published ? `"${course.title}" is now a draft.` : `"${course.title}" is published.`);
      void load();
    } catch (err) {
      toast(message(err, "Unable to change the status."), "error");
    } finally {
      setBusyId(null);
    }
  }

  const columns: AdminColumn<Course>[] = [
    {
      key: "title",
      label: "Course",
      sortable: true,
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-white/90">{row.title}</p>
          <p className="truncate font-mono text-xs text-white/35">/{row.slug}</p>
        </div>
      ),
    },
    { key: "level", label: "Level", render: (row) => (row.level ? <Badge>{row.level}</Badge> : <span className="text-white/30">—</span>) },
    {
      key: "lesson_count",
      label: "Lessons",
      render: (row) => (
        <Link
          href={`/admin/lessons?courseId=${row.id}`}
          onClick={(e) => e.stopPropagation()}
          className="tabular-nums text-blue-300/90 hover:text-blue-200"
          title="Open this course's lessons"
        >
          {row.lesson_count ?? 0}
          {row.lesson_count ? <span className="text-white/35"> · {row.published_lesson_count ?? 0} live</span> : null}
        </Link>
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
    { key: "updated_at", label: "Updated", sortable: true, render: (row) => <span className="text-white/45">{timeAgo(row.updated_at ?? row.created_at)}</span> },
  ];

  const course = editing?.course ?? null;
  const filtered = Boolean(search.trim()) || status !== "all";

  return (
    <AdminPage
      title="Courses"
      description="Create courses, set their level and publish them when their lessons are ready."
      actions={
        <Button variant="primary" onClick={() => openEditor(null)}>
          <Plus className="h-4 w-4" />
          New course
        </Button>
      }
    >
      <StatGrid cols={3}>
        <StatCard label="Courses" value={counts?.all ?? "—"} icon={<GraduationCap className="h-4 w-4" />} tone="info" />
        <StatCard label="Published" value={counts?.published ?? "—"} tone="success" sub="Visible to learners" />
        <StatCard label="Drafts" value={counts?.draft ?? "—"} sub="Only admins can see these" />
      </StatGrid>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchBox value={search} onChange={(value) => { setPage(1); setSearch(value); }} placeholder="Search by title or slug" />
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

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {!loading && !error && rows.length === 0 && !filtered ? (
        <EmptyState
          icon={<GraduationCap className="h-8 w-8" />}
          title="No courses yet"
          message="Create your first course, then add lessons to it."
          action={<Button variant="primary" onClick={() => openEditor(null)}><Plus className="h-4 w-4" />New course</Button>}
        />
      ) : (
        !error && (
          <DataTable
            rows={rows}
            columns={columns}
            loading={loading}
            onSelect={openEditor}
            selectedKey={course?.id ?? null}
            sort={sort}
            onSort={(next) => { setPage(1); setSort(next); }}
            emptyTitle="No matching courses"
            emptyMessage="Try another search or status."
          />
        )
      )}

      <Pagination page={page} totalPages={totalPages} onPage={setPage} total={total} pageSize={PAGE_SIZE} />

      {editing && (
        <Drawer
          title={course ? "Edit course" : "New course"}
          subtitle={course ? <>Updated {timeAgo(course.updated_at ?? course.created_at)} · Ctrl+S to save</> : "Ctrl+S to save"}
          onClose={() => void closeEditor()}
          footer={
            <>
              <div>
                {course && (
                  <Button variant="danger" onClick={() => void remove()} loading={deleting} disabled={saving}>
                    {!deleting && <Trash2 className="h-4 w-4" />}
                    Delete
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => void closeEditor()} disabled={saving || deleting}>Cancel</Button>
                <Button variant="primary" onClick={() => void save()} loading={saving} disabled={deleting || (course !== null && !dirty)}>
                  {course ? "Save changes" : "Create course"}
                </Button>
              </div>
            </>
          }
        >
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Field label="Title" required error={errors.title}>
              <input
                autoFocus={!course}
                className={inputClass}
                value={draft.title}
                maxLength={200}
                placeholder="Quantum Computing Fundamentals"
                onChange={(e) => {
                  const title = e.target.value;
                  setDraft((current) => ({ ...current, title, slug: slugTouched ? current.slug : slugify(title) }));
                  setServerErrors((current) => ({ ...current, title: undefined, slug: slugTouched ? current.slug : undefined }));
                }}
              />
            </Field>

            <Field
              label="Slug"
              required
              error={errors.slug}
              hint={course && draft.slug !== course.slug && course.is_published ? "Changing the slug of a published course breaks links people have saved." : "Used in links. Lowercase letters, numbers and dashes."}
            >
              <input
                className={`${inputClass} font-mono`}
                value={draft.slug}
                maxLength={120}
                placeholder="quantum-computing-fundamentals"
                onChange={(e) => {
                  setSlugTouched(true);
                  update("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"));
                }}
              />
            </Field>

            <Field label="Level">
              <select className={selectClass} value={draft.level} onChange={(e) => update("level", e.target.value)}>
                {LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
            </Field>

            <Field label="Description" error={errors.description} hint={`${draft.description.length.toLocaleString("en-IN")} / 10,000`}>
              <textarea
                className={`${textareaClass} min-h-36`}
                value={draft.description}
                maxLength={10000}
                placeholder="What learners will get from this course."
                onChange={(e) => update("description", e.target.value)}
              />
            </Field>

            <div className="rounded-xl bg-white/[.03] p-4">
              <Toggle
                checked={draft.isPublished}
                onChange={(value) => update("isPublished", value)}
                label="Published"
                description="Published courses appear in the course list for learners."
              />
              {draft.isPublished && course && (course.published_lesson_count ?? 0) === 0 && (
                <p className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-200">
                  This course has no published lessons yet, so learners will see an empty course.
                </p>
              )}
            </div>

            {course && (
              <div className="flex items-center justify-between rounded-xl bg-white/[.03] p-4 text-sm">
                <span className="flex items-center gap-2 text-white/60">
                  <BookOpen className="h-4 w-4 text-white/35" />
                  {course.lesson_count ?? 0} {course.lesson_count === 1 ? "lesson" : "lessons"}, {course.published_lesson_count ?? 0} published
                </span>
                <Link href={`/admin/lessons?courseId=${course.id}`} className="text-xs font-medium text-blue-300 hover:text-blue-200">
                  Manage lessons
                </Link>
              </div>
            )}
            <button type="submit" hidden aria-hidden tabIndex={-1} />
          </form>
        </Drawer>
      )}
    </AdminPage>
  );
}

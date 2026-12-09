"use client";

/*
 * Resource library manager: papers, notes and links for learners, with
 * optional file upload (PDF, Office files, images up to 20 MB).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { ExternalLink, FileText, FolderOpen, Link2, Paperclip, Plus, Trash2, Upload, X } from "lucide-react";

import {
  AdminPage,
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
  humanize,
  inputClass,
  selectClass,
  textareaClass,
  timeAgo,
  useAdminFeedback,
  type AdminColumn,
} from "@/components/admin/AdminUI";

type ResourceType = "research_paper" | "learning_material" | "technical_reference" | "innovation_update" | "document" | "external_reference";
type Difficulty = "beginner" | "intermediate" | "advanced";

type Resource = {
  id: string;
  title: string;
  description: string;
  resource_type: ResourceType;
  topic: string | null;
  chapter: number | null;
  difficulty: Difficulty;
  resource_url: string | null;
  file_url: string | null;
  author: string | null;
  source_name: string | null;
  tags: string[];
  metadata: Record<string, unknown>;
  is_published: boolean;
  created_at: string;
  updated_at: string;
};

type Draft = {
  title: string;
  description: string;
  resourceType: ResourceType;
  topic: string;
  chapter: string;
  difficulty: Difficulty;
  resourceUrl: string;
  fileUrl: string;
  author: string;
  sourceName: string;
  tags: string;
  isPublished: boolean;
};

type Status = "all" | "published" | "draft";
type Errors = Partial<Record<keyof Draft | "file", string>>;

const ENDPOINT = "/api/admin/resources";
const PAGE_SIZE = 25;
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const EXTENSIONS = ["pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "jpg", "jpeg", "png", "webp", "gif"];

const TYPES: { value: ResourceType; label: string }[] = [
  { value: "learning_material", label: "Learning material" },
  { value: "research_paper", label: "Research paper" },
  { value: "technical_reference", label: "Technical reference" },
  { value: "innovation_update", label: "Innovation update" },
  { value: "document", label: "Document" },
  { value: "external_reference", label: "External reference" },
];
const DIFFICULTIES: Difficulty[] = ["beginner", "intermediate", "advanced"];
const DIFFICULTY_TONE = { beginner: "success", intermediate: "info", advanced: "violet" } as const;

const EMPTY: Draft = {
  title: "",
  description: "",
  resourceType: "learning_material",
  topic: "",
  chapter: "",
  difficulty: "beginner",
  resourceUrl: "",
  fileUrl: "",
  author: "",
  sourceName: "",
  tags: "",
  isPublished: false,
};

function toDraft(r: Resource): Draft {
  return {
    title: r.title,
    description: r.description,
    resourceType: r.resource_type,
    topic: r.topic ?? "",
    chapter: r.chapter !== null ? String(r.chapter) : "",
    difficulty: r.difficulty,
    resourceUrl: r.resource_url ?? "",
    fileUrl: r.file_url ?? "",
    author: r.author ?? "",
    sourceName: r.source_name ?? "",
    tags: Array.isArray(r.tags) ? r.tags.join(", ") : "",
    isPublished: r.is_published,
  };
}

function typeLabel(type: string) {
  return TYPES.find((t) => t.value === type)?.label ?? humanize(type);
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function fileName(url: string) {
  try {
    const last = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "");
    // Uploaded names start with "<timestamp>-<random>-".
    return last.replace(/^\d{10,}-[a-z0-9]{8}-/i, "") || "file";
  } catch {
    return "file";
  }
}

function validate(draft: Draft, hasNewFile: boolean): Errors {
  const errors: Errors = {};
  if (!draft.title.trim()) errors.title = "Enter a title.";
  else if (draft.title.trim().length > 300) errors.title = "Up to 300 characters.";
  if (!draft.description.trim()) errors.description = "Enter a short description.";
  else if (draft.description.trim().length > 5000) errors.description = "Up to 5,000 characters.";
  if (draft.resourceUrl.trim() && !isHttpUrl(draft.resourceUrl.trim())) errors.resourceUrl = "Use a full link starting with https://";
  if (draft.fileUrl.trim() && !isHttpUrl(draft.fileUrl.trim())) errors.fileUrl = "Use a full link starting with https://";
  if (!draft.resourceUrl.trim() && !draft.fileUrl.trim() && !hasNewFile) errors.resourceUrl = "Add a link or upload a file.";
  const tags = draft.tags.split(",").map((t) => t.trim()).filter(Boolean);
  if (tags.length > 20) errors.tags = "Use up to 20 tags.";
  else if (tags.some((t) => t.length > 40)) errors.tags = "Each tag can be up to 40 characters.";
  return errors;
}

function message(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function AdminResourcesPage() {
  const { toast, confirm } = useAdminFeedback();

  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | ResourceType>("all");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [editing, setEditing] = useState<{ record: Resource | null; original: Draft } | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [fileError, setFileError] = useState("");
  const [phase, setPhase] = useState<"idle" | "uploading" | "saving">("idle");
  const [deleting, setDeleting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest<{ resources: Resource[] }>(ENDPOINT);
      setResources(data.resources ?? []);
    } catch (err) {
      setError(message(err, "Unable to load resources."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Free the image preview's object URL when it changes or the page closes.
  useEffect(() => () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((r) => {
      if (status === "published" && !r.is_published) return false;
      if (status === "draft" && r.is_published) return false;
      if (typeFilter !== "all" && r.resource_type !== typeFilter) return false;
      if (!q) return true;
      return [r.title, r.description, r.topic, r.author, r.source_name, ...(r.tags ?? [])].some((v) => (v ?? "").toLowerCase().includes(q));
    });
  }, [resources, search, status, typeFilter]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(1, totalPages));
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const publishedCount = resources.filter((r) => r.is_published).length;
  const fileCount = resources.filter((r) => r.file_url).length;

  /* ------------------------------- editor ------------------------------- */

  function clearFile() {
    setFile(null);
    setImagePreview(null);
    setFileError("");
    if (fileInput.current) fileInput.current.value = "";
  }

  function openEditor(record: Resource | null) {
    const start = record ? toDraft(record) : { ...EMPTY };
    setEditing({ record, original: start });
    setDraft(start);
    clearFile();
    setShowErrors(false);
  }

  const busy = phase !== "idle";
  const dirty = editing !== null && (file !== null || JSON.stringify(draft) !== JSON.stringify(editing.original));
  const errors: Errors = showErrors ? validate(draft, file !== null) : {};

  async function closeEditor() {
    if (busy || deleting) return;
    if (dirty && !(await confirm({ title: "Discard changes?", message: "Your edits to this resource haven't been saved.", confirmLabel: "Discard", tone: "danger" }))) return;
    clearFile();
    setEditing(null);
  }

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    setFileError("");
    if (!picked) return;
    const extension = picked.name.toLowerCase().split(".").pop() ?? "";
    if (!EXTENSIONS.includes(extension)) {
      event.target.value = "";
      setFileError("That file type isn't allowed. Use PDF, Word, PowerPoint, Excel, JPG, PNG, WEBP or GIF.");
      return;
    }
    if (picked.size > MAX_FILE_SIZE) {
      event.target.value = "";
      setFileError("That file is too large. The limit is 20 MB.");
      return;
    }
    setFile(picked);
    setImagePreview(picked.type.startsWith("image/") ? URL.createObjectURL(picked) : null);
  }

  async function upload(selected: File): Promise<string> {
    const form = new FormData();
    form.append("file", selected);
    const response = await fetch("/api/admin/resources/upload", { method: "POST", body: form, credentials: "same-origin" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The file couldn't be uploaded.");
    if (!data.file?.url) throw new Error("The file was uploaded but no link came back.");
    return data.file.url as string;
  }

  async function save() {
    if (!editing || busy) return;
    setShowErrors(true);
    if (Object.keys(validate(draft, file !== null)).length) return;
    if (editing.record && !dirty) return;

    let uploadedUrl: string | null = null;
    try {
      if (file) {
        setPhase("uploading");
        uploadedUrl = await upload(file);
      }
      setPhase("saving");
      const id = editing.record?.id;
      const payload = {
        ...(id ? { id } : {}),
        title: draft.title.trim(),
        description: draft.description.trim(),
        resourceType: draft.resourceType,
        topic: draft.topic.trim() || null,
        chapter: draft.chapter || null,
        difficulty: draft.difficulty,
        resourceUrl: draft.resourceUrl.trim() || null,
        fileUrl: uploadedUrl ?? (draft.fileUrl.trim() || null),
        author: draft.author.trim() || null,
        sourceName: draft.sourceName.trim() || null,
        tags: draft.tags.split(",").map((t) => t.trim()).filter(Boolean),
        isPublished: draft.isPublished,
      };
      await apiRequest(ENDPOINT, { method: id ? "PATCH" : "POST", body: JSON.stringify(payload) });
      toast(id ? "Resource saved." : "Resource created.");
      clearFile();
      setEditing(null);
      void load();
    } catch (err) {
      // Uploaded but not saved: remove the upload so retries don't leave copies behind.
      if (uploadedUrl) {
        void fetch("/api/admin/resources/upload", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: uploadedUrl }),
        }).catch(() => undefined);
      }
      toast(message(err, "Unable to save the resource."), "error");
    } finally {
      setPhase("idle");
    }
  }

  async function remove() {
    const record = editing?.record;
    if (!record || deleting) return;
    const ok = await confirm({
      title: `Delete "${record.title}"?`,
      message: `This can't be undone. Learners who saved it lose it from their list${record.file_url ? ", and the uploaded file is removed" : ""}. To hide it for now, unpublish it instead.`,
      confirmLabel: "Delete resource",
      tone: "danger",
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await apiRequest(`${ENDPOINT}?id=${encodeURIComponent(record.id)}`, { method: "DELETE" });
      toast("Resource deleted.");
      setEditing(null);
      setResources((current) => current.filter((r) => r.id !== record.id));
    } catch (err) {
      toast(message(err, "Unable to delete the resource."), "error");
    } finally {
      setDeleting(false);
    }
  }

  async function togglePublished(resource: Resource) {
    if (busyId) return;
    setBusyId(resource.id);
    try {
      const data = await apiRequest<{ resource: Resource }>(ENDPOINT, {
        method: "PATCH",
        body: JSON.stringify({ id: resource.id, isPublished: !resource.is_published }),
      });
      setResources((current) => current.map((r) => (r.id === resource.id ? data.resource : r)));
      toast(resource.is_published ? `"${resource.title}" is now a draft.` : `"${resource.title}" is published.`);
    } catch (err) {
      toast(message(err, "Unable to change the status."), "error");
    } finally {
      setBusyId(null);
    }
  }

  /* -------------------------------- table -------------------------------- */

  const columns: AdminColumn<Resource>[] = [
    {
      key: "title",
      label: "Resource",
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-white/90">{row.title}</p>
          <p className="line-clamp-1 text-xs text-white/40">{row.description}</p>
        </div>
      ),
    },
    { key: "resource_type", label: "Type", render: (row) => <span className="whitespace-nowrap text-white/60">{typeLabel(row.resource_type)}</span> },
    { key: "difficulty", label: "Level", render: (row) => <Badge tone={DIFFICULTY_TONE[row.difficulty] ?? "neutral"}>{humanize(row.difficulty)}</Badge> },
    {
      key: "links",
      label: "Opens",
      render: (row) => (
        <span className="flex items-center gap-2 text-white/45">
          {row.file_url && (
            <a href={row.file_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Open file" className="rounded-md p-1 hover:bg-white/10 hover:text-white">
              <Paperclip className="h-4 w-4" />
            </a>
          )}
          {row.resource_url && (
            <a href={row.resource_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Open link" className="rounded-md p-1 hover:bg-white/10 hover:text-white">
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </span>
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

  const record = editing?.record ?? null;
  const anyFilter = Boolean(search.trim()) || status !== "all" || typeFilter !== "all";

  return (
    <AdminPage
      title="Resources"
      description="Papers, notes and links in the learner resource library. Upload a file or link to one."
      actions={
        <Button variant="primary" onClick={() => openEditor(null)}>
          <Plus className="h-4 w-4" />
          New resource
        </Button>
      }
    >
      <StatGrid cols={4}>
        <StatCard label="Resources" value={loading ? "—" : resources.length} icon={<FolderOpen className="h-4 w-4" />} tone="info" />
        <StatCard label="Published" value={loading ? "—" : publishedCount} tone="success" sub="In the learner library" />
        <StatCard label="Drafts" value={loading ? "—" : resources.length - publishedCount} />
        <StatCard label="With a file" value={loading ? "—" : fileCount} icon={<Paperclip className="h-4 w-4" />} />
      </StatGrid>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchBox value={search} onChange={(value) => { setPage(1); setSearch(value); }} placeholder="Search title, topic, author or tag" delay={150} />
        <select
          aria-label="Type"
          value={typeFilter}
          onChange={(e) => { setPage(1); setTypeFilter(e.target.value as "all" | ResourceType); }}
          className={`${selectClass} lg:w-56`}
        >
          <option value="all">All types</option>
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <FilterTabs
          label="Status"
          value={status}
          onChange={(value) => { setPage(1); setStatus(value); }}
          options={[
            { value: "all", label: "All", count: resources.length },
            { value: "published", label: "Published", count: publishedCount },
            { value: "draft", label: "Drafts", count: resources.length - publishedCount },
          ]}
        />
      </div>

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {!loading && !error && resources.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="h-8 w-8" />}
          title="No resources yet"
          message="Add a paper, note or link for learners. You can upload a file or link to one."
          action={<Button variant="primary" onClick={() => openEditor(null)}><Plus className="h-4 w-4" />New resource</Button>}
        />
      ) : (
        !error && (
          <DataTable
            rows={pageRows}
            columns={columns}
            loading={loading}
            onSelect={openEditor}
            selectedKey={record?.id ?? null}
            emptyTitle={anyFilter ? "No matching resources" : "No resources"}
            emptyMessage="Try another search, type or status."
          />
        )
      )}

      <Pagination page={currentPage} totalPages={totalPages} onPage={setPage} total={filtered.length} pageSize={PAGE_SIZE} />

      {editing && (
        <Drawer
          width="max-w-2xl"
          title={record ? "Edit resource" : "New resource"}
          subtitle={record ? `Updated ${timeAgo(record.updated_at ?? record.created_at)}` : "Add a link, a file, or both."}
          onClose={() => void closeEditor()}
          footer={
            <>
              <div>
                {record && (
                  <Button variant="danger" onClick={() => void remove()} loading={deleting} disabled={busy}>
                    {!deleting && <Trash2 className="h-4 w-4" />}
                    Delete
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => void closeEditor()} disabled={busy || deleting}>Cancel</Button>
                <Button variant="primary" onClick={() => void save()} loading={busy} disabled={deleting || (record !== null && !dirty)}>
                  {phase === "uploading" ? "Uploading…" : phase === "saving" ? "Saving…" : record ? "Save changes" : "Create resource"}
                </Button>
              </div>
            </>
          }
        >
          <form
            className="space-y-7"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <section className="space-y-4">
              <Field label="Title" required error={errors.title}>
                <input autoFocus={!record} className={inputClass} value={draft.title} maxLength={300} placeholder="Quantum Computation and Quantum Information" onChange={(e) => update("title", e.target.value)} />
              </Field>
              <Field label="Description" required error={errors.description}>
                <textarea className={textareaClass} rows={4} maxLength={5000} value={draft.description} placeholder="What learners will find in it." onChange={(e) => update("description", e.target.value)} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Type" required>
                  <select className={selectClass} value={draft.resourceType} onChange={(e) => update("resourceType", e.target.value as ResourceType)}>
                    {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </Field>
                <Field label="Level" required>
                  <select className={selectClass} value={draft.difficulty} onChange={(e) => update("difficulty", e.target.value as Difficulty)}>
                    {DIFFICULTIES.map((d) => <option key={d} value={d}>{humanize(d)}</option>)}
                  </select>
                </Field>
                <Field label="Topic">
                  <input className={inputClass} value={draft.topic} maxLength={120} placeholder="Qubits" onChange={(e) => update("topic", e.target.value)} />
                </Field>
                <Field label="Curriculum chapter">
                  <select className={selectClass} value={draft.chapter} onChange={(e) => update("chapter", e.target.value)}>
                    <option value="">None</option>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={String(n)}>Chapter {n}</option>)}
                  </select>
                </Field>
              </div>
            </section>

            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-white">File and link</h3>

              <div className="rounded-xl bg-white/[.03] p-4">
                {file ? (
                  <div className="flex items-center gap-3">
                    {imagePreview ? (
                      // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
                      <img src={imagePreview} alt="" className="h-14 w-14 rounded-lg object-cover" />
                    ) : (
                      <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-white/[.06]"><FileText className="h-6 w-6 text-white/50" /></span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-white/85">{file.name}</p>
                      <p className="text-xs text-white/40">{(file.size / (1024 * 1024)).toFixed(2)} MB · uploads when you save{draft.fileUrl ? " and replaces the current file" : ""}</p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={clearFile} disabled={busy}><X className="h-3.5 w-3.5" />Remove</Button>
                  </div>
                ) : draft.fileUrl ? (
                  <div className="flex items-center gap-3">
                    <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-white/[.06]"><Paperclip className="h-6 w-6 text-white/50" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-white/85">{fileName(draft.fileUrl)}</p>
                      <a href={draft.fileUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-300 hover:text-blue-200">Open current file</a>
                    </div>
                    <Button size="sm" variant="default" onClick={() => fileInput.current?.click()} disabled={busy}><Upload className="h-3.5 w-3.5" />Replace</Button>
                    <Button size="sm" variant="ghost" onClick={() => update("fileUrl", "")} disabled={busy}>Detach</Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    className="flex w-full flex-col items-center gap-2 rounded-lg bg-white/[.03] px-4 py-8 text-center transition hover:bg-white/[.06]"
                  >
                    <Upload className="h-6 w-6 text-white/40" />
                    <span className="text-sm text-white/75">Choose a file to upload</span>
                    <span className="text-xs text-white/35">PDF, Word, PowerPoint, Excel, JPG, PNG, WEBP or GIF · up to 20 MB</span>
                  </button>
                )}
                <input
                  ref={fileInput}
                  type="file"
                  className="sr-only"
                  tabIndex={-1}
                  aria-label="Resource file"
                  accept={EXTENSIONS.map((e) => `.${e}`).join(",")}
                  onChange={chooseFile}
                />
                {fileError && <p className="mt-3 text-xs text-red-300">{fileError}</p>}
              </div>

              <Field label="Link" error={errors.resourceUrl} hint="A web page for this resource. Optional if you upload a file.">
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
                  <input className={`${inputClass} pl-9`} type="url" value={draft.resourceUrl} placeholder="https://" onChange={(e) => update("resourceUrl", e.target.value)} />
                </div>
              </Field>
              {!file && (
                <Field label="File link" error={errors.fileUrl} hint="Filled in for you after an upload. You can also paste a link to a file hosted elsewhere.">
                  <input className={inputClass} type="url" value={draft.fileUrl} placeholder="https://" onChange={(e) => update("fileUrl", e.target.value)} />
                </Field>
              )}
            </section>

            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-white">Source and tags</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Author">
                  <input className={inputClass} value={draft.author} maxLength={200} placeholder="Michael Nielsen" onChange={(e) => update("author", e.target.value)} />
                </Field>
                <Field label="Source or publisher">
                  <input className={inputClass} value={draft.sourceName} maxLength={200} placeholder="IBM Quantum" onChange={(e) => update("sourceName", e.target.value)} />
                </Field>
              </div>
              <Field label="Tags" error={errors.tags} hint="Separate with commas.">
                <input className={inputClass} value={draft.tags} placeholder="qubits, gates, beginner" onChange={(e) => update("tags", e.target.value)} />
              </Field>
            </section>

            <div className="rounded-xl bg-white/[.03] p-4">
              <Toggle checked={draft.isPublished} onChange={(value) => update("isPublished", value)} label="Published" description="Published resources appear in the learner library." />
            </div>
            <button type="submit" hidden aria-hidden tabIndex={-1} />
          </form>
        </Drawer>
      )}
    </AdminPage>
  );
}

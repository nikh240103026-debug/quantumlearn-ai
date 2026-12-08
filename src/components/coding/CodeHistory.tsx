"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  History,
  Play,
  Plus,
  Save,
  Search,
  SquareArrowOutUpRight,
  Trash2,
} from "lucide-react";
import {
  addCodeHistory,
  clearCodeHistory,
  deleteHistoryItem,
  deleteSavedCode,
  getCodeHistory,
  getSavedCode,
  restoreSavedCode,
  saveCode,
  setDraft,
  type CodeHistoryItem,
  type SavedCode,
} from "@/lib/coding-storage";
import CodeEditor, { CodeView } from "./CodeEditor";
import { CodingShell, Dialog, IconButton, Toast, downloadPython, timeAgo, useCodingAccount, useToast } from "./CodingShell";

type Tab = "saved" | "history";

interface Viewing {
  title: string;
  code: string;
  savedId: string | null;
}

export default function CodeHistory() {
  return (
    <main className="bg-[#05070d]">
      <CodingShell>
        <Library />
      </CodingShell>
    </main>
  );
}

function Library() {
  const router = useRouter();
  const account = useCodingAccount();
  const { toast, show, dismiss } = useToast();

  const [activeTab, setActiveTab] = useState<Tab>("saved");
  const [saved, setSaved] = useState<SavedCode[]>([]);
  const [history, setHistory] = useState<CodeHistoryItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [viewing, setViewing] = useState<Viewing | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (account === "loading") return;
    setSaved(getSavedCode());
    setHistory(getCodeHistory());
    setLoaded(true);
  }, [account]);

  const query = search.toLowerCase().trim();

  const filteredSaved = useMemo(
    () =>
      query
        ? saved.filter((item) => item.title.toLowerCase().includes(query) || item.code.toLowerCase().includes(query))
        : saved,
    [saved, query],
  );

  const filteredHistory = useMemo(
    () =>
      query
        ? history.filter((item) => item.title.toLowerCase().includes(query) || item.code.toLowerCase().includes(query))
        : history,
    [history, query],
  );

  /* ------------------------------------------------------------- actions */

  function handleCreate() {
    if (!code.trim()) return;

    let item;
    try {
      item = saveCode(title, code, "Python");
    } catch (error) {
      // e.g. browser storage full or blocked
      show(error instanceof Error ? error.message : "Couldn't save the program.");
      return;
    }

    addCodeHistory(item.title, item.code, "saved", "Python");
    setSaved(getSavedCode());
    setHistory(getCodeHistory());
    setTitle("");
    setCode("");
    setShowCreate(false);
    setActiveTab("saved");
    show(`Saved “${item.title}”`);
  }

  const openInPlayground = useCallback(
    (item: Viewing) => {
      if (!setDraft(item.title, item.code, item.savedId)) {
        show("Couldn't open it: this browser's storage is blocked.");
        return;
      }
      router.push("/coding");
    },
    [router, show],
  );

  const copy = useCallback(
    async (value: string) => {
      try {
        await navigator.clipboard.writeText(value);
        show("Code copied");
      } catch {
        show("Couldn't copy. Open it and select the code instead.");
      }
    },
    [show],
  );

  const removeSaved = useCallback(
    (item: SavedCode) => {
      const index = getSavedCode().findIndex((entry) => entry.id === item.id);
      deleteSavedCode(item.id);
      setSaved(getSavedCode());
      show(`Deleted “${item.title}”`, {
        label: "Undo",
        run: () => {
          restoreSavedCode(item, index);
          setSaved(getSavedCode());
        },
      });
    },
    [show],
  );

  const removeHistory = useCallback((id: string) => {
    deleteHistoryItem(id);
    setHistory(getCodeHistory());
  }, []);

  /* -------------------------------------------------------------- render */

  return (
    <>
      <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-8 sm:px-6 sm:pt-10">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">My code</h1>
            <p className="mt-2 max-w-xl text-[14.5px] leading-6 text-slate-400">
              Programs you saved and code you ran recently. Everything here stays in this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="qc-run inline-flex items-center justify-center gap-2 self-start rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_30px_-12px_rgba(124,58,237,.8)] sm:self-auto"
          >
            <Plus size={16} />
            New program
          </button>
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 rounded-xl bg-white/[.04] p-1" role="tablist" aria-label="View">
            {(
              [
                ["saved", "Saved", saved.length, FileCode2],
                ["history", "Recent runs", history.length, History],
              ] as const
            ).map(([key, label, count, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-[13.5px] font-medium transition ${
                  activeTab === key ? "bg-white/[.1] text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon size={15} />
                {label}
                <span className="text-slate-500">{count}</span>
              </button>
            ))}
          </div>

          <label className="relative w-full sm:max-w-xs">
            <span className="sr-only">Search your code</span>
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search names and code"
              className="w-full rounded-xl bg-white/[.05] py-2.5 pl-10 pr-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:bg-white/[.09]"
            />
          </label>
        </div>

        <div className="mt-6">
          {!loaded ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
              {[0, 1, 2].map((index) => (
                <div key={index} className="h-56 animate-pulse rounded-2xl bg-white/[.03]" />
              ))}
            </div>
          ) : activeTab === "saved" ? (
            filteredSaved.length ? (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {filteredSaved.map((item) => (
                  <SavedCard
                    key={item.id}
                    item={item}
                    onOpen={() => openInPlayground({ title: item.title, code: item.code, savedId: item.id })}
                    onView={() => setViewing({ title: item.title, code: item.code, savedId: item.id })}
                    onCopy={() => void copy(item.code)}
                    onDelete={() => removeSaved(item)}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                searching={Boolean(query)}
                title="No saved programs yet"
                description="Write something in the playground and press Save, or start one here."
                action={
                  <button
                    type="button"
                    onClick={() => setShowCreate(true)}
                    className="rounded-xl bg-white/[.08] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/[.13]"
                  >
                    Create a program
                  </button>
                }
              />
            )
          ) : filteredHistory.length ? (
            <>
              <div className="mb-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium text-slate-400 transition hover:bg-red-500/10 hover:text-red-300"
                >
                  <Trash2 size={14} />
                  Clear history
                </button>
              </div>
              <ul className="space-y-1.5">
                {filteredHistory.map((item) => (
                  <HistoryRow
                    key={item.id}
                    item={item}
                    onOpen={() => openInPlayground({ title: item.title, code: item.code, savedId: null })}
                    onView={() => setViewing({ title: item.title, code: item.code, savedId: null })}
                    onCopy={() => void copy(item.code)}
                    onDelete={() => removeHistory(item.id)}
                  />
                ))}
              </ul>
            </>
          ) : (
            <EmptyState
              searching={Boolean(query)}
              title="Nothing here yet"
              description="Each time you run code in the playground, a copy shows up here."
              action={
                <Link
                  href="/coding"
                  className="rounded-xl bg-white/[.08] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/[.13]"
                >
                  Open the playground
                </Link>
              }
            />
          )}
        </div>
      </div>

      {showCreate && (
        <Dialog title="New program" description="Saved to My code in this browser." onClose={() => setShowCreate(false)} wide>
          <label htmlFor="new-program-name" className="text-[12.5px] font-medium text-slate-400">
            Name
          </label>
          <input
            id="new-program-name"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={80}
            placeholder="Bell state experiment"
            className="mt-2 block w-full rounded-xl bg-white/[.07] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:bg-white/[.11]"
          />
          <p className="mb-2 mt-5 text-[12.5px] font-medium text-slate-400">Python code</p>
          <div className="relative flex h-[320px] flex-col overflow-hidden rounded-xl">
            <CodeEditor
              value={code}
              onChange={setCode}
              onSave={handleCreate}
              label="New program code"
              placeholder={"from qiskit import QuantumCircuit\n\nqc = QuantumCircuit(2)\nqc.h(0)\nqc.cx(0, 1)\n\nprint(qc)"}
            />
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/[.07]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreate}
              disabled={!code.trim()}
              className="qc-run inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              <Save size={15} />
              Save program
            </button>
          </div>
        </Dialog>
      )}

      {viewing && (
        <Dialog title={viewing.title} description="Python" onClose={() => setViewing(null)} wide>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openInPlayground(viewing)}
              className="qc-run inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white"
            >
              <Play size={13} fill="currentColor" />
              Open in playground
            </button>
            <button
              type="button"
              onClick={() => void copy(viewing.code)}
              className="inline-flex items-center gap-2 rounded-lg bg-white/[.07] px-3 py-2 text-sm text-slate-200 transition hover:bg-white/[.12]"
            >
              <Copy size={14} />
              Copy
            </button>
            <button
              type="button"
              onClick={() => downloadPython(viewing.title, viewing.code)}
              className="inline-flex items-center gap-2 rounded-lg bg-white/[.07] px-3 py-2 text-sm text-slate-200 transition hover:bg-white/[.12]"
            >
              <Download size={14} />
              Download .py
            </button>
          </div>
          <div className="mt-4 rounded-xl bg-[#060a13]">
            <CodeView code={viewing.code} className="max-h-[60vh] p-5" />
          </div>
        </Dialog>
      )}

      {confirmClear && (
        <Dialog
          title="Clear your run history?"
          description="This removes every entry under Recent runs. Saved programs stay."
          onClose={() => setConfirmClear(false)}
        >
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/[.07]"
            >
              Keep it
            </button>
            <button
              type="button"
              onClick={() => {
                clearCodeHistory();
                setHistory([]);
                setConfirmClear(false);
                show("Run history cleared");
              }}
              className="rounded-lg bg-red-500/80 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500"
            >
              Clear history
            </button>
          </div>
        </Dialog>
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

/* ------------------------------------------------------------------ parts */

function SavedCard({
  item,
  onOpen,
  onView,
  onCopy,
  onDelete,
}: {
  item: SavedCode;
  onOpen: () => void;
  onView: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const preview = useMemo(() => item.code.split("\n").slice(0, 8).join("\n"), [item.code]);
  const lines = useMemo(() => item.code.split("\n").length, [item.code]);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl bg-[#0a0f1b] transition hover:bg-[#0d1322]">
      <button
        type="button"
        onClick={onView}
        aria-label={`View ${item.title}`}
        className="relative h-40 overflow-hidden bg-[#060a13] text-left"
      >
        <CodeView code={preview} className="pointer-events-none !overflow-hidden px-4 py-3 text-[11.5px] !leading-5" />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#060a13] to-transparent" />
      </button>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="truncate text-[14.5px] font-semibold text-white" title={item.title}>
          {item.title}
        </h3>
        <p className="mt-0.5 text-[12px] text-slate-500">
          {lines} {lines === 1 ? "line" : "lines"} · edited {timeAgo(item.updatedAt)}
        </p>
        <div className="mt-4 flex items-center gap-1">
          <button
            type="button"
            onClick={onOpen}
            className="mr-auto inline-flex items-center gap-2 rounded-lg bg-white/[.07] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-indigo-400/20"
          >
            <SquareArrowOutUpRight size={13} />
            Open in playground
          </button>
          <IconButton label="Copy code" onClick={onCopy}>
            <Copy size={14} />
          </IconButton>
          <IconButton label="Download .py" onClick={() => downloadPython(item.title, item.code)}>
            <Download size={14} />
          </IconButton>
          <IconButton label="Delete program" onClick={onDelete}>
            <Trash2 size={14} />
          </IconButton>
        </div>
      </div>
    </article>
  );
}

function HistoryRow({
  item,
  onOpen,
  onView,
  onCopy,
  onDelete,
}: {
  item: CodeHistoryItem;
  onOpen: () => void;
  onView: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const ran = item.action === "run";

  return (
    <li className="flex items-center gap-3 rounded-xl bg-[#0a0f1b] p-3 pl-4 transition hover:bg-[#0d1322]">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
          ran ? "bg-indigo-400/[.12] text-indigo-300" : "bg-emerald-400/[.12] text-emerald-300"
        }`}
        aria-hidden="true"
      >
        {ran ? <Play size={13} fill="currentColor" /> : <Save size={14} />}
      </span>
      <button type="button" onClick={onView} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[14px] font-medium text-white">{item.title}</span>
        <span className="block text-[12px] text-slate-500">
          {ran ? "Ran" : "Saved"} {timeAgo(item.createdAt)} ·{" "}
          {new Date(item.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onOpen}
          className="hidden rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-slate-300 transition hover:bg-white/[.07] hover:text-white sm:block"
        >
          Open
        </button>
        <IconButton
          label={copied ? "Copied" : "Copy code"}
          onClick={() => {
            onCopy();
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1400);
          }}
        >
          {copied ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
        </IconButton>
        <IconButton label="Remove from history" onClick={onDelete}>
          <Trash2 size={14} />
        </IconButton>
      </div>
    </li>
  );
}

function EmptyState({
  title,
  description,
  action,
  searching,
}: {
  title: string;
  description: string;
  action: React.ReactNode;
  searching: boolean;
}) {
  return (
    <div className="rounded-2xl bg-white/[.025] px-6 py-16 text-center">
      <span className="qc-brand mx-auto flex h-11 w-11 items-center justify-center rounded-xl font-mono text-[13px] font-bold text-white">
        {"</>"}
      </span>
      <h2 className="mt-4 text-[15px] font-semibold text-white">{searching ? "No matches" : title}</h2>
      <p className="mx-auto mt-1.5 max-w-sm text-[13.5px] leading-6 text-slate-400">
        {searching ? "Try a different word, or clear the search." : description}
      </p>
      {!searching && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

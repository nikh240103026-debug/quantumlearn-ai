"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AArrowDown,
  AArrowUp,
  Bot,
  Copy,
  Download,
  Keyboard,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Square,
} from "lucide-react";
import CodeEditor, { type CursorPosition } from "./CodeEditor";
import CodeExamples, { codeExamples, DEFAULT_EXAMPLE, type CodeExample } from "./CodeExamples";
import { OutputConsole } from "./OutputConsole";
import {
  CodingShell,
  Dialog,
  IconButton,
  Kbd,
  Toast,
  downloadPython,
  useCodingAccount,
  useModKey,
  useToast,
} from "./CodingShell";
import {
  addCodeHistory,
  getDraft,
  getSavedCode,
  saveCode,
  setAssistantHandoff,
  setDraft,
  updateSavedCode,
} from "@/lib/coding-storage";
import { runPython, type RunResult } from "@/lib/coding-run";
import { useRunnerStatus } from "@/lib/use-runner-status";

const DEFAULT_TITLE = "My Quantum Program";
const PREFS_KEY = "quantumlearn_editor_prefs";

interface Prefs {
  fontSize: number;
  consoleHeight: number;
}

function readPrefs(): Prefs {
  try {
    const value = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}");
    return {
      fontSize: Math.min(18, Math.max(11, Number(value.fontSize) || 13)),
      consoleHeight: Math.min(600, Math.max(120, Number(value.consoleHeight) || 230)),
    };
  } catch {
    return { fontSize: 13, consoleHeight: 230 };
  }
}

export default function CodingPlayground() {
  return (
    <CodingShell fill>
      <Workspace />
    </CodingShell>
  );
}

function Workspace() {
  const router = useRouter();
  const account = useCodingAccount();
  const mod = useModKey();
  const { toast, show, dismiss } = useToast();

  const [code, setCode] = useState(DEFAULT_EXAMPLE.code);
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [selectedExample, setSelectedExample] = useState<string | null>(DEFAULT_EXAMPLE.id);
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const runner = useRunnerStatus();
  const [cursor, setCursor] = useState<CursorPosition>({ line: 0, column: 0, selected: 0 });
  const [prefs, setPrefs] = useState<Prefs>({ fontSize: 13, consoleHeight: 230 });
  const [showSave, setShowSave] = useState(false);
  const [showKeys, setShowKeys] = useState(false);
  const [saveName, setSaveName] = useState(DEFAULT_TITLE);
  const [restored, setRestored] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const columnRef = useRef<HTMLDivElement>(null);

  /* ---------------------------------------------------- restore + autosave */

  useEffect(() => {
    setPrefs(readPrefs());
  }, []);

  useEffect(() => {
    if (account === "loading" || restored) return;
    const draft = getDraft();
    if (draft) {
      setCode(draft.code);
      setTitle(draft.title || DEFAULT_TITLE);
      setSavedId(draft.savedId ?? null);
      setSelectedExample(codeExamples.find((example) => example.code === draft.code)?.id ?? null);
    }
    setRestored(true);
  }, [account, restored]);

  useEffect(() => {
    if (!restored) return;
    const timer = window.setTimeout(() => setDraft(title, code, savedId), 400);
    return () => window.clearTimeout(timer);
  }, [code, title, savedId, restored]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function updatePrefs(next: Partial<Prefs>) {
    setPrefs((current) => {
      const merged = { ...current, ...next };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
      } catch {
        // Preferences are a convenience; ignore blocked storage.
      }
      return merged;
    });
  }

  /* ------------------------------------------------------------------ run */

  const run = useCallback(async () => {
    if (running) return;

    if (!code.trim()) {
      setResult({ status: "error", output: "", error: "Write some Python code before running it.", time: 0 });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);

    const next = await runPython(code, controller.signal);

    if (abortRef.current === controller) abortRef.current = null;
    setRunning(false);
    setResult(next);

    if (next.status === "success" || next.status === "error") {
      addCodeHistory(title, code, "run", "Python");
    }
  }, [code, running, title]);

  function stop() {
    abortRef.current?.abort();
  }

  // Ctrl/Cmd + Enter also works when the editor isn't focused.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !showSave) {
        if ((event.target as HTMLElement)?.tagName === "TEXTAREA") return;
        event.preventDefault();
        void run();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, showSave]);

  /* ----------------------------------------------------------------- save */

  function requestSave() {
    // Already saved once: update that program in place.
    if (savedId && getSavedCode().some((item) => item.id === savedId)) {
      updateSavedCode(savedId, title, code);
      show("Saved to My code");
      return;
    }
    setSaveName(title);
    setShowSave(true);
  }

  function confirmSave() {
    const name = saveName.trim();
    if (!name) return;

    try {
      const item = saveCode(name, code, "Python");
      setSavedId(item.id);
      setTitle(item.title);
      setShowSave(false);
      show("Saved to My code", { label: "Open", run: () => router.push("/coding/history") });
    } catch (error) {
      // e.g. browser storage full or blocked
      show(error instanceof Error ? error.message : "Couldn't save the program.");
    }
  }

  /* -------------------------------------------------------------- actions */

  function remember() {
    const previous = { code, title, savedId, selectedExample };
    return () => {
      setCode(previous.code);
      setTitle(previous.title);
      setSavedId(previous.savedId);
      setSelectedExample(previous.selectedExample);
    };
  }

  function loadExample(example: CodeExample) {
    if (example.code === code) return;
    const undo = remember();
    setCode(example.code);
    setTitle(example.title);
    setSavedId(null);
    setSelectedExample(example.id);
    setResult(null);
    show(`Opened “${example.title}”`, { label: "Undo", run: undo });
  }

  function reset() {
    const undo = remember();
    setCode(DEFAULT_EXAMPLE.code);
    setTitle(DEFAULT_TITLE);
    setSavedId(null);
    setSelectedExample(DEFAULT_EXAMPLE.id);
    setResult(null);
    show("Back to the starter code", { label: "Undo", run: undo });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      show("Code copied");
    } catch {
      show("Couldn't copy. Select the code and press Ctrl+C.");
    }
  }

  function askAssistant(question?: string) {
    setAssistantHandoff({ code, question });
    router.push("/coding/assistant");
  }

  /* ------------------------------------------------------- console resize */

  function startResize(event: ReactPointerEvent<HTMLDivElement>) {
    const startY = event.clientY;
    const startHeight = prefs.consoleHeight;
    const max = Math.max(160, (columnRef.current?.clientHeight ?? 700) - 160);
    let latest = startHeight;
    event.currentTarget.setPointerCapture(event.pointerId);

    function move(moveEvent: PointerEvent) {
      latest = Math.min(max, Math.max(96, startHeight + startY - moveEvent.clientY));
      setPrefs((current) => ({ ...current, consoleHeight: latest }));
    }
    function up() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      updatePrefs({ consoleHeight: latest });
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  /* --------------------------------------------------------------- render */

  return (
    <>
      <div className="mx-auto flex w-full max-w-[1680px] min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4 lg:flex-row">
        {/* Examples */}
        <aside className="hidden w-[232px] shrink-0 flex-col overflow-hidden rounded-2xl bg-[#0a0f1b] lg:flex">
          <div className="px-4 pb-2 pt-4">
            <p className="text-[13px] font-semibold text-white">Examples</p>
            <p className="mt-0.5 text-[12px] text-slate-500">Open one, then change it.</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3 pt-2">
            <CodeExamples selectedExample={selectedExample} onSelect={loadExample} />
          </div>
          <button
            type="button"
            onClick={() => askAssistant()}
            className="m-2 flex items-center gap-3 rounded-xl bg-white/[.04] p-3 text-left transition hover:bg-white/[.07]"
          >
            <span className="qc-brand flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white">
              <Sparkles size={15} />
            </span>
            <span>
              <span className="block text-[13px] font-medium text-white">Stuck?</span>
              <span className="block text-[11.5px] text-slate-400">Open this code in the assistant</span>
            </span>
          </button>
        </aside>

        {/* Editor + console */}
        <div ref={columnRef} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-[#060a13]">
          {/* Toolbar */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 bg-[#0a0f1b] px-2 py-2 sm:px-3">
            <div className="flex min-w-0 items-center gap-2 rounded-lg bg-[#060a13] py-1.5 pl-3 pr-2">
              <span className="font-mono text-[10.5px] font-semibold text-sky-300">PY</span>
              <input
                aria-label="Program name"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={80}
                size={Math.min(28, Math.max(10, title.length + 1))}
                className="min-w-0 bg-transparent text-[13px] text-slate-200 outline-none"
              />
              <span
                title={savedId ? "Saved to My code" : "Autosaved in this browser"}
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${savedId ? "bg-emerald-400" : "bg-slate-600"}`}
              />
            </div>

            <div className="ml-auto flex items-center gap-0.5">
              <IconButton
                label="Smaller text"
                onClick={() => updatePrefs({ fontSize: Math.max(11, prefs.fontSize - 1) })}
                disabled={prefs.fontSize <= 11}
              >
                <AArrowDown size={16} />
              </IconButton>
              <IconButton
                label="Larger text"
                onClick={() => updatePrefs({ fontSize: Math.min(18, prefs.fontSize + 1) })}
                disabled={prefs.fontSize >= 18}
              >
                <AArrowUp size={16} />
              </IconButton>
              <IconButton label="Keyboard shortcuts" onClick={() => setShowKeys(true)}>
                <Keyboard size={15} />
              </IconButton>
              <span className="w-2" aria-hidden="true" />
              <IconButton label="Copy code" onClick={() => void copy()}>
                <Copy size={15} />
              </IconButton>
              <IconButton label="Download as .py" onClick={() => downloadPython(title, code)}>
                <Download size={15} />
              </IconButton>
              <IconButton label="Reset to starter code" onClick={reset}>
                <RotateCcw size={15} />
              </IconButton>
              <IconButton label="Ask the assistant" onClick={() => askAssistant()}>
                <Bot size={16} />
              </IconButton>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={requestSave}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-white/[.07] px-3 text-[13px] font-medium text-slate-200 transition hover:bg-white/[.12]"
              >
                <Save size={15} />
                Save
              </button>

              {running ? (
                <button
                  type="button"
                  onClick={stop}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-white/[.1] px-4 text-[13px] font-semibold text-white transition hover:bg-white/[.16]"
                >
                  <Square size={12} fill="currentColor" />
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void run()}
                  disabled={runner.paused}
                  title={runner.paused ? "Running code is paused right now" : undefined}
                  className="qc-run inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg pl-3.5 pr-2.5 text-[13px] font-semibold text-white shadow-[0_8px_24px_-10px_rgba(124,58,237,.8)] disabled:cursor-not-allowed disabled:opacity-40 disabled:grayscale"
                >
                  <Play size={13} fill="currentColor" />
                  Run
                  <span className="hidden rounded bg-black/20 px-1.5 py-0.5 font-mono sm:inline text-[10.5px] font-medium text-white/85">
                    {mod}↵
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Examples on small screens */}
          <div className="shrink-0 bg-[#0a0f1b] lg:hidden">
            <CodeExamples selectedExample={selectedExample} onSelect={loadExample} layout="chips" />
          </div>

          <div className="relative flex min-h-[380px] flex-1 flex-col lg:min-h-0">
            <CodeEditor
              value={code}
              onChange={setCode}
              onRun={() => void run()}
              onSave={requestSave}
              onCursorChange={setCursor}
              fontSize={prefs.fontSize}
              label="Python code editor"
            />
          </div>

          {/* Drag to resize the console (desktop) */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize output"
            onPointerDown={startResize}
            onDoubleClick={() => updatePrefs({ consoleHeight: 230 })}
            className="group hidden h-2.5 shrink-0 cursor-row-resize items-center justify-center bg-[#0a0f1b] lg:flex"
          >
            <span className="h-1 w-10 rounded-full bg-white/10 transition group-hover:bg-indigo-300/60" />
          </div>

          <OutputConsole
            running={running}
            result={result}
            onClear={() => setResult(null)}
            className="h-[260px] shrink-0 lg:h-[var(--console-h)]"
            style={{ "--console-h": `${prefs.consoleHeight}px` } as CSSProperties}
            empty={
              <span>
                Press <Kbd>{mod}</Kbd> <Kbd>Enter</Kbd> to run. Output from <code className="text-slate-400">print()</code>{" "}
                shows up here.
              </span>
            }
            extra={
              result?.status === "error" ? (
                <button
                  type="button"
                  onClick={() =>
                    askAssistant(
                      `My program failed with this error:\n\n${result.error.slice(0, 1500)}\n\nWhy did it fail, and how do I fix it?`,
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-400/[.12] px-3 py-1.5 text-[12.5px] font-medium text-indigo-200 transition hover:bg-indigo-400/20"
                >
                  <Sparkles size={13} />
                  Ask the assistant why
                </button>
              ) : null
            }
          />

          {/* Status bar */}
          <div className="flex h-7 shrink-0 items-center gap-4 bg-[#0a0f1b] px-4 text-[11px] text-slate-500">
            <span>
              Ln {cursor.line + 1}, Col {cursor.column + 1}
              {cursor.selected > 0 && ` · ${cursor.selected} selected`}
            </span>
            <span className="hidden sm:inline">Python 3 · Qiskit</span>
            <span className="hidden sm:inline">Spaces: 4</span>
            <span className="ml-auto flex items-center gap-1.5">
              {running && <Loader2 size={11} className="animate-spin text-indigo-300" />}
              {savedId ? "Saved to My code · autosaving" : "Autosaved in this browser"}
            </span>
          </div>
        </div>
      </div>

      {showSave && (
        <Dialog
          title="Save program"
          description="It goes to My code, in this browser."
          onClose={() => setShowSave(false)}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              confirmSave();
            }}
          >
            <label htmlFor="program-name" className="text-[12.5px] font-medium text-slate-400">
              Name
            </label>
            <input
              id="program-name"
              value={saveName}
              onChange={(event) => setSaveName(event.target.value)}
              maxLength={80}
              placeholder={DEFAULT_TITLE}
              className="mt-2 block w-full rounded-xl bg-white/[.07] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:bg-white/[.11]"
            />
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSave(false)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/[.07]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!saveName.trim()}
                className="qc-run rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Save program
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {showKeys && (
        <Dialog title="Keyboard shortcuts" onClose={() => setShowKeys(false)}>
          <dl className="space-y-1 text-sm">
            {[
              ["Run", [mod, "Enter"]],
              ["Save", [mod, "S"]],
              ["Comment / uncomment lines", [mod, "/"]],
              ["Indent / outdent", ["Tab", "Shift Tab"]],
              ["Undo / redo", [mod, "Z"]],
              ["Leave the editor", ["Esc", "Tab"]],
            ].map(([label, keys]) => (
              <div key={label as string} className="flex items-center justify-between rounded-lg px-3 py-2 odd:bg-white/[.03]">
                <dt className="text-slate-300">{label}</dt>
                <dd className="flex gap-1">
                  {(keys as string[]).map((key) => (
                    <Kbd key={key}>{key}</Kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[12.5px] leading-5 text-slate-500">
            Brackets close themselves, Enter keeps your indentation, and a line ending in a colon indents the next one.
          </p>
        </Dialog>
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

"use client";

import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { ArrowUp, Check, Copy, CornerDownLeft, Play, RotateCcw, Sparkles, Square } from "lucide-react";
import { ReportAiReply } from "@/components/ai/ReportAiReply";
import { notePremium } from "@/components/premium/premium-client";
import { takeAssistantHandoff } from "@/lib/coding-storage";
import { runPython, type RunResult } from "@/lib/coding-run";
import { useRunnerStatus } from "@/lib/use-runner-status";
import CodeEditor, { CodeView } from "./CodeEditor";
import { OutputConsole } from "./OutputConsole";
import { CodingShell, IconButton, Kbd, SignInNotice, Toast, useCodingAccount, useModKey, useToast } from "./CodingShell";

interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  failed?: boolean;
  signedOut?: boolean;
}

const defaultCode = `from qiskit import QuantumCircuit

qc = QuantumCircuit(2)

qc.h(0)
qc.cx(0, 1)

print(qc)`;

const suggestions = [
  "Explain this code line by line",
  "Find errors in my code",
  "What will this print?",
  "How can I improve this circuit?",
  "How does the Hadamard gate work?",
];

let nextId = 1;

export default function AICodingAssistant() {
  return (
    <CodingShell fill>
      <AssistantWorkspace />
    </CodingShell>
  );
}

function AssistantWorkspace() {
  const account = useCodingAccount();
  const mod = useModKey();
  const { toast, show, dismiss } = useToast();

  const [code, setCode] = useState(defaultCode);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [running, setRunning] = useState(false);
  const runner = useRunnerStatus();
  const [result, setResult] = useState<RunResult | null>(null);

  const chatRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const askAbort = useRef<AbortController | null>(null);
  const runAbort = useRef<AbortController | null>(null);
  const handoffRead = useRef(false);

  /* ----------------------------------------------------------------- ask */

  const askAssistant = useCallback(
    async (text: string, codeOverride?: string) => {
      const prompt = text.trim();
      if (!prompt || loading) return;

      setQuestion("");
      setLoading(true);
      setMessages((current) => [...current, { id: nextId++, role: "user", content: prompt }]);

      const controller = new AbortController();
      askAbort.current = controller;

      try {
        // The Quantum Tutor endpoint takes a question plus the learner's code.
        const response = await fetch("/api/quantum-tutor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: prompt, code: codeOverride ?? code }),
          signal: controller.signal,
        });

        const data = await response.json().catch(() => ({}));

        if (response.status === 401) {
          setMessages((current) => [
            ...current,
            { id: nextId++, role: "assistant", content: "", failed: true, signedOut: true },
          ]);
          return;
        }

        if (!response.ok) {
          notePremium(data);
          throw new Error(data?.error || "Unable to contact the AI assistant.");
        }

        const answer =
          data?.answer || data?.response || data?.message || "The AI assistant returned an empty response.";

        setMessages((current) => [...current, { id: nextId++, role: "assistant", content: answer }]);
      } catch (error) {
        if (controller.signal.aborted) {
          setMessages((current) => [
            ...current,
            { id: nextId++, role: "assistant", content: "Stopped. Ask again whenever you're ready.", failed: true },
          ]);
          return;
        }
        const message =
          error instanceof Error ? error.message : "Something went wrong while contacting the AI assistant.";
        setMessages((current) => [...current, { id: nextId++, role: "assistant", content: message, failed: true }]);
      } finally {
        if (askAbort.current === controller) askAbort.current = null;
        setLoading(false);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    },
    [code, loading],
  );

  // Code (and maybe a question) sent here from another coding page.
  useEffect(() => {
    if (account === "loading" || handoffRead.current) return;
    handoffRead.current = true;
    const handoff = takeAssistantHandoff();
    if (!handoff) return;
    setCode(handoff.code);
    if (handoff.question) void askAssistant(handoff.question, handoff.code);
    else show("Your code is loaded. Ask anything about it.");
  }, [account, askAssistant, show]);

  useEffect(() => {
    const box = chatRef.current;
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  useEffect(
    () => () => {
      askAbort.current?.abort();
      runAbort.current?.abort();
    },
    [],
  );

  /* ----------------------------------------------------------------- run */

  const run = useCallback(async () => {
    if (running) return;
    const controller = new AbortController();
    runAbort.current = controller;
    setRunning(true);
    const next = await runPython(code, controller.signal);
    if (runAbort.current === controller) runAbort.current = null;
    setRunning(false);
    setResult(next);
  }, [code, running]);

  const codeRef = useRef(code);
  useEffect(() => {
    codeRef.current = code;
  }, [code]);

  // Stable, so finished chat messages don't re-render while you type.
  const placeInEditor = useCallback(
    (snippet: string) => {
      const previous = codeRef.current;
      setCode(snippet);
      show("Code placed in the editor", { label: "Undo", run: () => setCode(previous) });
    },
    [show],
  );

  function resetCode() {
    const previous = code;
    setCode(defaultCode);
    setResult(null);
    show("Editor reset", { label: "Undo", run: () => setCode(previous) });
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      show("Code copied");
    } catch {
      show("Couldn't copy. Select the code and press Ctrl+C.");
    }
  }

  const failedRun = result?.status === "error" ? result : null;
  const chips = failedRun ? ["Why did my code fail?", ...suggestions.slice(0, 3)] : suggestions;

  function sendChip(chip: string) {
    if (chip === "Why did my code fail?" && failedRun) {
      void askAssistant(`My code failed with this error:\n\n${failedRun.error.slice(0, 1500)}\n\nWhy, and how do I fix it?`);
      return;
    }
    void askAssistant(chip);
  }

  /* -------------------------------------------------------------- render */

  return (
    <>
      <div className="mx-auto flex w-full max-w-[1680px] min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4 lg:flex-row">
        {/* Code */}
        <section className="flex min-h-[560px] min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-[#060a13] lg:min-h-0">
          <div className="flex shrink-0 items-center gap-2 bg-[#0a0f1b] px-3 py-2">
            <span className="flex items-center gap-2 rounded-lg bg-[#060a13] px-3 py-1.5 text-[13px] text-slate-200">
              <span className="font-mono text-[10.5px] font-semibold text-sky-300">PY</span>
              main.py
            </span>
            <span className="hidden text-[12px] text-slate-500 md:inline">The assistant reads this code with every question</span>
            <div className="ml-auto flex items-center gap-1">
              <IconButton label="Copy code" onClick={() => void copyCode()}>
                <Copy size={15} />
              </IconButton>
              <IconButton label="Reset code" onClick={resetCode}>
                <RotateCcw size={15} />
              </IconButton>
              {running ? (
                <button
                  type="button"
                  onClick={() => runAbort.current?.abort()}
                  className="ml-1 inline-flex h-9 items-center gap-2 rounded-lg bg-white/[.1] px-4 text-[13px] font-semibold text-white transition hover:bg-white/[.16]"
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
                  className="ml-1 inline-flex h-9 items-center gap-2 rounded-lg bg-white/[.08] pl-3.5 pr-2.5 text-[13px] font-semibold text-white transition hover:bg-white/[.13] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Play size={13} fill="currentColor" />
                  Run
                  <span className="hidden rounded bg-black/25 px-1.5 py-0.5 font-mono sm:inline text-[10.5px] text-white/75">{mod}↵</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative flex min-h-[300px] flex-1 flex-col">
            <CodeEditor value={code} onChange={setCode} onRun={() => void run()} label="Code for the assistant" />
          </div>

          <OutputConsole
            running={running}
            result={result}
            onClear={() => setResult(null)}
            className="h-[200px] shrink-0"
            empty="Run the code to see what it prints. If it fails, the assistant can explain why."
            extra={
              failedRun ? (
                <button
                  type="button"
                  onClick={() => sendChip("Why did my code fail?")}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-400/[.12] px-3 py-1.5 text-[12.5px] font-medium text-indigo-200 transition hover:bg-indigo-400/20 disabled:opacity-50"
                >
                  <Sparkles size={13} />
                  Explain this error
                </button>
              ) : null
            }
          />
        </section>

        {/* Chat */}
        <section
          aria-label="Assistant"
          className="flex min-h-[560px] shrink-0 flex-col overflow-hidden rounded-2xl bg-[#0a0f1b] lg:min-h-0 lg:w-[460px]"
        >
          <div className="flex shrink-0 items-center gap-3 px-5 py-4">
            <span className="qc-brand flex h-9 w-9 items-center justify-center rounded-xl text-white">
              <Sparkles size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-white">Coding assistant</p>
              <p className="text-[12px] text-slate-500">Explains, debugs and improves quantum code</p>
            </div>
          </div>

          <div ref={chatRef} className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
            {messages.length === 0 && !loading ? (
              <div className="pt-6">
                <p className="text-[15px] font-medium leading-7 text-slate-200">What would you like to know?</p>
                <p className="mt-1 text-[13.5px] leading-6 text-slate-400">
                  Ask about the code on the left: what a line does, why it fails, or how to take it further. Each question
                  is answered with your current code.
                </p>
                <div className="mt-5 space-y-1.5">
                  {chips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => sendChip(chip)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl bg-white/[.04] px-4 py-3 text-left text-[13.5px] text-slate-200 transition hover:bg-white/[.08]"
                    >
                      {chip}
                      <CornerDownLeft size={13} className="shrink-0 text-slate-500" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-5 pt-1">
                {messages.map((message) => (
                  <ChatMessage key={message.id} message={message} onUseCode={placeInEditor} />
                ))}
                {loading && (
                  <div className="flex items-center gap-2.5 text-[13px] text-slate-400">
                    <span className="flex gap-1" aria-hidden="true">
                      {[0, 1, 2].map((dot) => (
                        <span
                          key={dot}
                          className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-300"
                          style={{ animationDelay: `${dot * 120}ms` }}
                        />
                      ))}
                    </span>
                    Reading your code…
                  </div>
                )}
              </div>
            )}
          </div>

          {messages.length > 0 && !loading && (
            <div className="flex shrink-0 gap-1.5 overflow-x-auto px-4 pb-2">
              {chips.slice(0, 4).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => sendChip(chip)}
                  className="shrink-0 rounded-full bg-white/[.05] px-3 py-1.5 text-[12px] text-slate-300 transition hover:bg-white/[.1]"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          <form
            className="shrink-0 p-3 pt-1"
            onSubmit={(event) => {
              event.preventDefault();
              void askAssistant(question);
            }}
          >
            <div className="rounded-2xl bg-[#060a13] p-2 transition focus-within:bg-[#070c17]">
              <textarea
                ref={inputRef}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void askAssistant(question);
                  }
                }}
                rows={Math.min(6, Math.max(2, question.split("\n").length))}
                maxLength={4000}
                placeholder="Ask about your code…"
                aria-label="Question for the assistant"
                className="block w-full resize-none bg-transparent px-2 py-1.5 text-[14px] leading-6 text-slate-100 outline-none placeholder:text-slate-500"
              />
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[11.5px] text-slate-500">
                  <Kbd>Enter</Kbd> to send · <Kbd>Shift Enter</Kbd> new line
                </span>
                {loading ? (
                  <button
                    type="button"
                    onClick={() => askAbort.current?.abort()}
                    aria-label="Stop"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[.1] text-white transition hover:bg-white/[.16]"
                  >
                    <Square size={11} fill="currentColor" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!question.trim()}
                    aria-label="Send question"
                    className="qc-run flex h-8 w-8 items-center justify-center rounded-lg text-white disabled:opacity-30"
                  >
                    <ArrowUp size={15} strokeWidth={2.5} />
                  </button>
                )}
              </div>
            </div>
          </form>
        </section>
      </div>

      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

/* ------------------------------------------------------------- messages */

const ChatMessage = memo(function ChatMessage({
  message,
  onUseCode,
}: {
  message: Message;
  onUseCode: (code: string) => void;
}) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-indigo-500/[.16] px-4 py-2.5 text-[13.5px] leading-6 text-slate-100">
          {message.content}
        </p>
      </div>
    );
  }

  if (message.signedOut) return <SignInNotice what="ask the assistant" />;

  if (message.failed) {
    return <p className="rounded-xl bg-red-500/[.08] px-4 py-3 text-[13px] leading-6 text-red-200">{message.content}</p>;
  }

  return (
    <div className="qc-toast">
      <Answer content={message.content} onUseCode={onUseCode} />
      <div className="text-slate-500">
        <ReportAiReply content={message.content} page="Coding assistant" />
      </div>
    </div>
  );
});

function Answer({ content, onUseCode }: { content: string; onUseCode: (code: string) => void }) {
  const components: Components = {
    pre: ({ children }) => <>{children}</>,
    code: ({ className, children }) => {
      const text = String(children ?? "").replace(/\n$/, "");
      const block = /language-/.test(className ?? "") || text.includes("\n");
      if (!block) {
        return <code className="rounded bg-white/[.08] px-1.5 py-0.5 font-mono text-[0.88em] text-indigo-100">{children}</code>;
      }
      const python = !className || /language-(python|py)\b/.test(className);
      return <AnswerCode code={text} python={python} onUseCode={onUseCode} />;
    },
  };

  return (
    <div className="ql-prose text-[14px] leading-7 text-slate-200 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2">
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  );
}

function AnswerCode({ code, python, onUseCode }: { code: string; python: boolean; onUseCode: (code: string) => void }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="my-3 overflow-hidden rounded-xl bg-[#060a13]">
      <div className="flex items-center gap-1 bg-white/[.03] px-2 py-1">
        <span className="px-2 font-mono text-[10.5px] text-slate-500">{python ? "python" : "code"}</span>
        <span className="ml-auto" />
        <SmallAction
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1400);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check size={12} className="text-emerald-300" /> : <Copy size={12} />}
          {copied ? "Copied" : "Copy"}
        </SmallAction>
        {python && (
          <SmallAction onClick={() => onUseCode(code)}>
            <CornerDownLeft size={12} />
            Use in editor
          </SmallAction>
        )}
      </div>
      {python ? (
        <CodeView code={code} className="px-4 py-3" />
      ) : (
        <pre className="overflow-auto px-4 py-3 font-mono text-[12.5px] leading-6 text-slate-200">{code}</pre>
      )}
    </div>
  );
}

function SmallAction({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-medium text-slate-400 transition hover:bg-white/[.07] hover:text-white"
    >
      {children}
    </button>
  );
}

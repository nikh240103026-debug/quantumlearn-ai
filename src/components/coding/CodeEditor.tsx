"use client";

import {
  memo,
  useDeferredValue,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { tokenizePython, type TokenKind } from "@/lib/python-highlight";

/*
 * The coding editor: a plain <textarea> laid over a highlighted <pre>.
 * The textarea keeps native typing, selection, IME, spellcheck-off and
 * undo; the <pre> underneath only paints colours. Edits made by the
 * editor (indent, comment, brackets) go through execCommand so Ctrl+Z
 * still works.
 */

const TOKEN_CLASS: Record<TokenKind, string | undefined> = {
  plain: undefined,
  comment: "qc-com",
  string: "qc-str",
  number: "qc-num",
  keyword: "qc-kw",
  constant: "qc-const",
  builtin: "qc-builtin",
  function: "qc-fn",
  attribute: "qc-attr",
  decorator: "qc-dec",
  class: "qc-cls",
  operator: "qc-op",
};

const INDENT = "    ";
const PAD_Y = 16;
const PAD_X = 16;
const OPENERS: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
const CLOSERS = new Set([")", "]", "}"]);

/** Coloured Python, for read-only previews as well as the editor. */
export const Highlighted = memo(function Highlighted({ code }: { code: string }) {
  const tokens = useMemo(() => tokenizePython(code), [code]);

  return (
    <>
      {tokens.map((token, index) => {
        const className = TOKEN_CLASS[token.kind];
        return className ? (
          <span key={index} className={className}>
            {token.text}
          </span>
        ) : (
          token.text
        );
      })}
    </>
  );
});

/** Read-only highlighted block. */
export function CodeView({ code, className = "" }: { code: string; className?: string }) {
  return (
    <pre className={`overflow-auto whitespace-pre font-mono text-[12.5px] leading-6 text-slate-200 ${className}`}>
      <code>
        <Highlighted code={code} />
      </code>
    </pre>
  );
}

export interface CursorPosition {
  line: number;
  column: number;
  selected: number;
}

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  /** Ctrl/Cmd + Enter */
  onRun?: () => void;
  /** Ctrl/Cmd + S */
  onSave?: () => void;
  onCursorChange?: (position: CursorPosition) => void;
  label?: string;
  placeholder?: string;
  readOnly?: boolean;
  fontSize?: number;
  className?: string;
}

function lineStartOf(text: string, index: number) {
  return text.lastIndexOf("\n", index - 1) + 1;
}

function lineEndOf(text: string, index: number) {
  const end = text.indexOf("\n", index);
  return end === -1 ? text.length : end;
}

export default function CodeEditor({
  value,
  onChange,
  onRun,
  onSave,
  onCursorChange,
  label = "Python code editor",
  placeholder = "# Start writing your quantum program…",
  readOnly = false,
  fontSize = 13,
  className = "",
}: CodeEditorProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLPreElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const charWidth = useRef(7.8);
  const tabEscapes = useRef(false);

  const [cursor, setCursor] = useState<CursorPosition>({ line: 0, column: 0, selected: 0 });
  const [focused, setFocused] = useState(false);

  const lineHeight = Math.round(fontSize * 1.85);

  // Large files: let typing stay instant and repaint colours just after.
  const deferred = useDeferredValue(value);
  const painted = value.length > 8000 ? deferred : value;

  const lineCount = useMemo(() => {
    let count = 1;
    for (let i = 0; i < value.length; i++) if (value.charCodeAt(i) === 10) count++;
    return count;
  }, [value]);

  const gutter = useMemo(
    () => Array.from({ length: lineCount }, (_, index) => index + 1).join("\n"),
    [lineCount],
  );

  useLayoutEffect(() => {
    function measure() {
      if (measureRef.current) charWidth.current = measureRef.current.getBoundingClientRect().width / 20;
    }
    measure();
    void document.fonts?.ready.then(measure);
  }, [fontSize]);

  function updateCursor(textarea: HTMLTextAreaElement) {
    const position = textarea.selectionDirection === "backward" ? textarea.selectionStart : textarea.selectionEnd;
    const before = textarea.value.slice(0, position);
    let line = 0;
    for (let i = 0; i < before.length; i++) if (before.charCodeAt(i) === 10) line++;
    const column = position - (before.lastIndexOf("\n") + 1);
    const next = { line, column, selected: Math.abs(textarea.selectionEnd - textarea.selectionStart) };

    setCursor((current) =>
      current.line === next.line && current.column === next.column && current.selected === next.selected
        ? current
        : next,
    );
    onCursorChange?.(next);
    reveal(line, column);
  }

  // The textarea never scrolls itself; keep the caret inside the view.
  function reveal(line: number, column: number) {
    const box = scrollRef.current;
    if (!box) return;

    const top = PAD_Y + line * lineHeight;
    if (top < box.scrollTop) box.scrollTop = Math.max(0, top - lineHeight);
    else if (top + lineHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = top + lineHeight * 2 - box.clientHeight;

    const gutterWidth = gutterRef.current?.offsetWidth ?? 0;
    const x = PAD_X + column * charWidth.current;
    const visible = box.clientWidth - gutterWidth;
    if (x < box.scrollLeft + PAD_X) box.scrollLeft = Math.max(0, x - PAD_X * 2);
    else if (x > box.scrollLeft + visible - PAD_X * 2) box.scrollLeft = x - visible + PAD_X * 3;
  }

  /** Replace a range so the browser's undo history keeps the change. */
  function edit(
    textarea: HTMLTextAreaElement,
    start: number,
    end: number,
    text: string,
    selectionStart = start + text.length,
    selectionEnd = selectionStart,
  ) {
    textarea.focus();
    textarea.setSelectionRange(start, end);

    let done = false;
    try {
      done =
        text.length > 0
          ? document.execCommand("insertText", false, text)
          : start !== end && document.execCommand("delete");
    } catch {
      done = false;
    }

    if (!done) {
      onChange(textarea.value.slice(0, start) + text + textarea.value.slice(end));
      requestAnimationFrame(() => {
        textarea.setSelectionRange(selectionStart, selectionEnd);
        updateCursor(textarea);
      });
      return;
    }

    textarea.setSelectionRange(selectionStart, selectionEnd);
  }

  function selectedLines(textarea: HTMLTextAreaElement) {
    const text = textarea.value;
    const { selectionStart, selectionEnd } = textarea;
    const from = lineStartOf(text, selectionStart);
    // A selection ending at the start of a line doesn't include that line.
    const endIndex =
      selectionEnd > selectionStart && text[selectionEnd - 1] === "\n" ? selectionEnd - 1 : selectionEnd;
    const to = lineEndOf(text, endIndex);
    return { from, to, lines: text.slice(from, to).split("\n") };
  }

  function indent(textarea: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd, value: text } = textarea;
    const sameLine = !text.slice(selectionStart, selectionEnd).includes("\n");

    if (sameLine) {
      const column = selectionStart - lineStartOf(text, selectionStart);
      edit(textarea, selectionStart, selectionEnd, " ".repeat(4 - (column % 4)));
      return;
    }

    const { from, to, lines } = selectedLines(textarea);
    const next = lines.map((line) => (line.length ? INDENT + line : line));
    const added = next.join("\n").length - lines.join("\n").length;
    edit(textarea, from, to, next.join("\n"), selectionStart + (lines[0].length ? 4 : 0), selectionEnd + added);
  }

  function outdent(textarea: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd } = textarea;
    const { from, to, lines } = selectedLines(textarea);
    let firstRemoved = 0;
    let removed = 0;

    const next = lines.map((line, index) => {
      const cut = line.startsWith("\t") ? 1 : (line.match(/^ {1,4}/)?.[0].length ?? 0);
      if (index === 0) firstRemoved = cut;
      removed += cut;
      return line.slice(cut);
    });

    if (!removed) return;
    edit(
      textarea,
      from,
      to,
      next.join("\n"),
      Math.max(from, selectionStart - firstRemoved),
      Math.max(from, selectionEnd - removed),
    );
  }

  function toggleComment(textarea: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd } = textarea;
    const { from, to, lines } = selectedLines(textarea);
    const filled = lines.filter((line) => line.trim());
    if (!filled.length) return;

    const uncomment = filled.every((line) => line.trimStart().startsWith("#"));
    const minIndent = Math.min(...filled.map((line) => line.length - line.trimStart().length));
    let firstDelta = 0;

    const next = lines.map((line, index) => {
      if (!line.trim()) return line;
      let changed: string;
      if (uncomment) {
        changed = line.replace(/^(\s*)# ?/, "$1");
      } else {
        changed = line.slice(0, minIndent) + "# " + line.slice(minIndent);
      }
      if (index === 0) firstDelta = changed.length - line.length;
      return changed;
    });

    const delta = next.join("\n").length - lines.join("\n").length;
    const collapsed = selectionStart === selectionEnd;
    const start = Math.max(from, selectionStart + firstDelta);
    edit(textarea, from, to, next.join("\n"), start, collapsed ? start : selectionEnd + delta);
  }

  function newline(textarea: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd, value: text } = textarea;
    const lineStart = lineStartOf(text, selectionStart);
    const before = text.slice(lineStart, selectionStart);
    const indentation = before.match(/^[ \t]*/)?.[0] ?? "";
    const opensBlock = /[:([{]\s*$/.test(before.replace(/#.*$/, ""));
    const inner = opensBlock ? indentation + INDENT : indentation;
    const previous = text[selectionStart - 1];
    const following = text[selectionEnd];

    if (previous && following && OPENERS[previous] === following) {
      const insert = `\n${inner}\n${indentation}`;
      edit(textarea, selectionStart, selectionEnd, insert, selectionStart + 1 + inner.length);
      return;
    }

    edit(textarea, selectionStart, selectionEnd, `\n${inner}`);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;

    const textarea = event.currentTarget;
    const mod = event.ctrlKey || event.metaKey;
    const { selectionStart, selectionEnd, value: text } = textarea;

    if (mod && event.key === "Enter") {
      event.preventDefault();
      onRun?.();
      return;
    }

    if (mod && event.key.toLowerCase() === "s") {
      if (onSave) {
        event.preventDefault();
        onSave();
      }
      return;
    }

    if (readOnly) return;

    if (mod && event.key === "/") {
      event.preventDefault();
      toggleComment(textarea);
      return;
    }

    // Esc, then Tab, leaves the editor (keyboard users aren't trapped).
    if (event.key === "Escape") {
      tabEscapes.current = true;
      return;
    }

    if (event.key === "Tab") {
      if (tabEscapes.current) {
        tabEscapes.current = false;
        return;
      }
      event.preventDefault();
      if (event.shiftKey) outdent(textarea);
      else indent(textarea);
      return;
    }

    tabEscapes.current = false;
    if (mod || event.altKey) return;

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      newline(textarea);
      return;
    }

    const collapsed = selectionStart === selectionEnd;
    const previous = text[selectionStart - 1];
    const following = text[selectionEnd];

    if (event.key === "Backspace" && collapsed && selectionStart > 0) {
      // Delete an empty bracket pair together.
      if (previous && following && OPENERS[previous] === following) {
        event.preventDefault();
        edit(textarea, selectionStart - 1, selectionStart + 1, "", selectionStart - 1);
        return;
      }

      // In leading spaces, step back one indent level.
      const lineStart = lineStartOf(text, selectionStart);
      const before = text.slice(lineStart, selectionStart);
      if (before.length >= 2 && /^ +$/.test(before)) {
        event.preventDefault();
        const cut = ((before.length - 1) % 4) + 1;
        edit(textarea, selectionStart - cut, selectionStart, "", selectionStart - cut);
      }
      return;
    }

    if (OPENERS[event.key]) {
      const close = OPENERS[event.key];
      if (!collapsed) {
        event.preventDefault();
        const inside = text.slice(selectionStart, selectionEnd);
        edit(textarea, selectionStart, selectionEnd, event.key + inside + close, selectionStart + 1, selectionEnd + 1);
        return;
      }
      if (!following || /[\s)\]},:]/.test(following)) {
        event.preventDefault();
        edit(textarea, selectionStart, selectionEnd, event.key + close, selectionStart + 1);
      }
      return;
    }

    if (collapsed && (CLOSERS.has(event.key) || event.key === '"' || event.key === "'") && following === event.key) {
      event.preventDefault();
      textarea.setSelectionRange(selectionStart + 1, selectionStart + 1);
      updateCursor(textarea);
      return;
    }

    if ((event.key === '"' || event.key === "'") && !collapsed) {
      event.preventDefault();
      const inside = text.slice(selectionStart, selectionEnd);
      edit(textarea, selectionStart, selectionEnd, event.key + inside + event.key, selectionStart + 1, selectionEnd + 1);
    }
  }

  const style = {
    "--qc-fs": `${fontSize}px`,
    "--qc-lh": `${lineHeight}px`,
  } as CSSProperties;

  return (
    <div className={`qc-editor relative min-h-0 flex-1 bg-[#060a13] ${className}`} style={style}>
      <span ref={measureRef} aria-hidden="true" className="pointer-events-none invisible absolute font-mono">
        00000000000000000000
      </span>

      <div ref={scrollRef} className="absolute inset-0 overflow-auto overscroll-contain">
        <div className="relative flex min-h-full w-max min-w-full">
          <pre
            ref={gutterRef}
            aria-hidden="true"
            className="sticky left-0 z-[2] m-0 shrink-0 select-none bg-[#060a13] py-4 pl-4 pr-3 text-right font-mono text-slate-600"
          >
            {gutter}
          </pre>

          <div className="relative min-w-0 flex-1">
            {focused && !cursor.selected && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bg-white/[.035]"
                style={{ top: PAD_Y + cursor.line * lineHeight, height: lineHeight }}
              />
            )}

            <pre aria-hidden="true" className="relative m-0 whitespace-pre py-4 pl-4 pr-12 font-mono text-slate-200">
              <Highlighted code={painted} />
              {"\n"}
            </pre>

            <textarea
              ref={textareaRef}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={handleKeyDown}
              onSelect={(event) => updateCursor(event.currentTarget)}
              onFocus={(event) => {
                setFocused(true);
                updateCursor(event.currentTarget);
              }}
              onBlur={() => setFocused(false)}
              readOnly={readOnly}
              wrap="off"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              data-gramm="false"
              placeholder={placeholder}
              aria-label={label}
              aria-multiline="true"
              className="absolute inset-0 h-full w-full resize-none overflow-hidden whitespace-pre border-0 bg-transparent py-4 pl-4 pr-12 font-mono outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

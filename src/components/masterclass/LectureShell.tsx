"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { ClipboardCheck, FlaskConical, ListVideo, MessagesSquare, NotebookPen, PlayCircle, Target, X, type LucideIcon } from "lucide-react";

import type { SectionId } from "@/lib/masterclass-sections";

/*
 * The lecture page around the video. It owns full screen and the narrow bar
 * on the right. On the page, a bar button scrolls to its section. In full
 * screen, it pauses the video and drops that same section down on the right
 * as a panel: the section is restyled in place (globals.css, .mc-shell), not
 * copied, so a half-typed comment or quiz answer is never lost.
 */


export type PlayerHandle = {
  getTime(): number | null;
  seek(seconds: number, play?: boolean): void;
  play(): void;
  pause(): void;
};

const ICONS: Record<SectionId, LucideIcon> = {
  video: PlayCircle,
  chapters: ListVideo,
  comments: MessagesSquare,
  notes: NotebookPen,
  quiz: ClipboardCheck,
  lab: FlaskConical,
  about: Target,
};

type ShellValue = {
  full: boolean;
  toggleFull(): void;
  panel: SectionId | null;
  openSection(id: SectionId): void;
  closePanel(): void;
  playerRef: RefObject<PlayerHandle | null>;
};

const noPlayer = { current: null };
const ShellContext = createContext<ShellValue>({
  full: false,
  toggleFull() {},
  panel: null,
  openSection() {},
  closePanel() {},
  playerRef: noPlayer,
});

export const useLectureShell = () => useContext(ShellContext);


export function LectureShell({
  sections,
  style,
  children,
}: {
  sections: { id: SectionId; label: string }[];
  style: CSSProperties;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const playerRef = useRef<PlayerHandle | null>(null);
  const [full, setFull] = useState(false);
  // Full screen drawn by the page itself, where the browser can't do it for an element (iPhone).
  const [pseudo, setPseudo] = useState(false);
  const [panel, setPanel] = useState<SectionId | null>(null);
  const [inView, setInView] = useState<SectionId | null>(null);

  const leave = useCallback(() => {
    setFull(false);
    setPseudo(false);
    setPanel(null);
  }, []);

  const toggleFull = useCallback(() => {
    const element = root.current;
    if (!element) return;
    if (full) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      leave();
      return;
    }
    if (element.requestFullscreen && document.fullscreenEnabled) {
      element
        .requestFullscreen({ navigationUI: "hide" })
        .then(() => {
          setFull(true);
          // Phones turn sideways for the video, where they allow it.
          const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
          orientation.lock?.("landscape").catch(() => {});
        })
        .catch(() => {
          setFull(true);
          setPseudo(true);
        });
    } else {
      setFull(true);
      setPseudo(true);
    }
  }, [full, leave]);

  // Esc or the browser's own controls leave full screen.
  useEffect(() => {
    function changed() {
      if (!document.fullscreenElement && !pseudo) leave();
    }
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, [leave, pseudo]);

  useEffect(() => {
    if (!pseudo) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [pseudo]);

  // Which section is on screen, to light up its button.
  useEffect(() => {
    const targets = sections.map((section) => document.getElementById(`mc-${section.id}`)).filter((el): el is HTMLElement => Boolean(el));
    if (!targets.length || typeof IntersectionObserver === "undefined") return;
    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) visible.set(entry.target.getAttribute("data-rail") ?? "", entry.intersectionRatio);
        const best = [...visible.entries()].sort((a, b) => b[1] - a[1])[0];
        setInView(best && best[1] > 0 ? (best[0] as SectionId) : null);
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1], rootMargin: "-80px 0px -30% 0px" },
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [sections]);

  const openSection = useCallback(
    (id: SectionId) => {
      if (full) {
        if (id === "video" || panel === id) {
          setPanel(null);
          return;
        }
        playerRef.current?.pause();
        setPanel(id);
        return;
      }
      const target = document.getElementById(`mc-${id}`);
      if (!target) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
      // A short glow, so the eye finds where the page stopped.
      target.classList.remove("mc-flash");
      void target.offsetWidth;
      target.classList.add("mc-flash");
    },
    [full, panel],
  );

  const closePanel = useCallback(() => setPanel(null), []);

  // Esc closes an open panel first, then leaves full screen. (In the
  // browser's own full screen, Esc may leave it straight away instead.)
  useEffect(() => {
    if (!full) return;
    function key(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (panel) setPanel(null);
      else toggleFull();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [full, panel, toggleFull]);

  const value = useMemo(() => ({ full, toggleFull, panel, openSection, closePanel, playerRef }), [full, toggleFull, panel, openSection, closePanel]);
  const shown = full ? sections.filter((section) => section.id !== "video") : sections;
  const open = sections.find((section) => section.id === panel);
  const OpenIcon = open ? ICONS[open.id] : null;

  return (
    <ShellContext.Provider value={value}>
      <div
        ref={root}
        className="mc-shell"
        style={style}
        data-full={full ? "" : undefined}
        data-pseudo={pseudo ? "" : undefined}
        data-panel={panel ?? undefined}
      >
        {children}

        {open && OpenIcon && (
          <div className="mc-panel-head flex items-center justify-between gap-3 px-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-white">
              <OpenIcon size={16} className="text-[var(--tier)]" /> {open.label}
            </p>
            <button
              type="button"
              onClick={closePanel}
              aria-label={`Close ${open.label}`}
              className="grid h-8 w-8 place-items-center rounded-full text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <nav
          aria-label="Lecture sections"
          className={`mc-rail fixed right-2 top-1/2 z-40 -translate-y-1/2 flex-col gap-1 rounded-full bg-black/45 p-1.5 opacity-35 backdrop-blur transition duration-300 hover:scale-110 hover:bg-black/70 hover:opacity-100 focus-within:opacity-100 ${full ? "flex" : "hidden md:flex"}`}
        >
          {shown.map((section) => {
            const Icon = ICONS[section.id];
            const active = full ? panel === section.id : inView === section.id;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => openSection(section.id)}
                aria-label={section.label}
                aria-pressed={full ? panel === section.id : undefined}
                className={`group/rail relative grid h-9 w-9 place-items-center rounded-full transition ${
                  active ? "bg-[var(--tier)] text-[var(--tier-ink)]" : "text-white/85 hover:bg-[rgb(var(--tier-rgb)/.25)] hover:text-white"
                }`}
              >
                <Icon size={17} />
                <span className="pointer-events-none absolute right-full mr-3 whitespace-nowrap rounded-lg bg-black/85 px-2.5 py-1 text-xs font-medium text-white opacity-0 transition group-hover/rail:opacity-100 group-focus-visible/rail:opacity-100">
                  {section.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </ShellContext.Provider>
  );
}

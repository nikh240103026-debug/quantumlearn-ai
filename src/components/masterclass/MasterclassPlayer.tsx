"use client";

/* eslint-disable @next/next/no-img-element -- the video's own YouTube thumbnail */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import {
  Captions,
  Gauge,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";

import { useLectureShell } from "@/components/masterclass/LectureShell";
import { clock, type Chapter } from "@/lib/masterclass";
import { loadYouTubeApi, type YTPlayer } from "@/lib/youtube-player";

/*
 * The lecture video with QuantumLearn's own controls in the batch's metal.
 * YouTube still plays it (its iframe player API, with YouTube's controls
 * turned off), so it stays on YouTube's terms: the video, its captions and
 * its quality are YouTube's.
 */

const ENDED = 0;
const PLAYING = 1;
const BUFFERING = 3;
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const IDLE_MS = 2600;

export type Marker = { t: number; kind: "comment" | "doubt" };

type Props = {
  youtubeId: string;
  title: string;
  chapters: Chapter[];
  /** Length known ahead, until YouTube says. */
  durationHint: number | null;
  markers: Marker[];
  nextHref?: string;
  nextTitle?: string;
  /** Called once a second while the video moves. */
  onSecond(seconds: number, length: number): void;
  onEnded(): void;
};

const editable = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

export function MasterclassPlayer({ youtubeId, title, chapters, durationHint, markers, nextHref, nextTitle, onSecond, onEnded }: Props) {
  const { full, toggleFull, playerRef } = useLectureShell();
  const mount = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const yt = useRef<YTPlayer | null>(null);
  const callbacks = useRef({ onSecond, onEnded });
  const lastSecond = useRef(-1);
  const idle = useRef<number | undefined>(undefined);
  const wantPlay = useRef(false);

  const [ready, setReady] = useState(false);
  const [state, setState] = useState(-1);
  const [started, setStarted] = useState(false);
  // YouTube wouldn't start from our button (some phones): let its own button through.
  const [fallback, setFallback] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(durationHint ?? 0);
  const [loaded, setLoaded] = useState(0);
  const [volume, setVolume] = useState(100);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [rates, setRates] = useState<number[]>(RATES);
  const [hasCaptions, setHasCaptions] = useState(false);
  const [captions, setCaptions] = useState(false);
  const [menu, setMenu] = useState(false);
  const [awake, setAwake] = useState(true);
  const [poster, setPoster] = useState(`https://i.ytimg.com/vi/${youtubeId}/maxresdefault.jpg`);

  useEffect(() => {
    callbacks.current = { onSecond, onEnded };
  });

  const playing = state === PLAYING || state === BUFFERING;

  useEffect(() => {
    const box = mount.current;
    if (!box) return;
    let active = true;
    let poll: number | undefined;
    setReady(false);
    setStarted(false);
    setFallback(false);
    setState(-1);

    const frame = document.createElement("iframe");
    frame.src = `https://www.youtube-nocookie.com/embed/${youtubeId}?${new URLSearchParams({
      enablejsapi: "1",
      controls: "0",
      disablekb: "1",
      fs: "0",
      rel: "0",
      iv_load_policy: "3",
      playsinline: "1",
      cc_load_policy: "0",
      origin: window.location.origin,
    })}`;
    frame.title = `Video: ${title}`;
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.className = "h-full w-full";
    frame.style.border = "0";
    // Our controls are the keyboard way in; the frame itself isn't a stop.
    frame.tabIndex = -1;
    box.replaceChildren(frame);

    loadYouTubeApi()
      .then((YT) => {
        if (!active) return;
        const created: YTPlayer = new YT.Player(frame, {
          events: {
            onReady: () => {
              if (!active) return;
              yt.current = created;
              setReady(true);
              setVolume(created.getVolume());
              setMuted(created.isMuted());
              const available = created.getAvailablePlaybackRates?.() ?? [];
              if (available.length > 1) setRates(available);
              const total = created.getDuration();
              if (total > 0) setLength(total);
              if (wantPlay.current) created.playVideo();
              poll = window.setInterval(() => {
                const now = created.getCurrentTime();
                const total = created.getDuration();
                setTime(now);
                if (total > 0) setLength(total);
                setLoaded(created.getVideoLoadedFraction());
                const second = Math.floor(now);
                if (second !== lastSecond.current) {
                  lastSecond.current = second;
                  callbacks.current.onSecond(now, total);
                }
              }, 250);
            },
            onApiChange: () => {
              if (active) setHasCaptions(Boolean(created.getOptions?.().includes("captions")));
            },
            onStateChange: (event) => {
              if (!active) return;
              setState(event.data);
              if (event.data === PLAYING || event.data === BUFFERING) setStarted(true);
              if (event.data === ENDED) callbacks.current.onEnded();
            },
          },
        });
      })
      // The frame still plays with YouTube's own button.
      .catch((error) => {
        console.warn(error);
        if (active) setFallback(true);
      });

    return () => {
      active = false;
      window.clearInterval(poll);
      yt.current = null;
      box.replaceChildren();
    };
  }, [youtubeId, title]);

  const play = useCallback(() => {
    wantPlay.current = true;
    const video = yt.current;
    if (!video) return;
    video.playVideo();
    // If YouTube ignored us (it can on phones), hand the tap to its own button.
    window.setTimeout(() => {
      const now = yt.current?.getPlayerState();
      if (now !== PLAYING && now !== BUFFERING && now !== ENDED) setFallback(true);
    }, 2500);
  }, []);

  const pause = useCallback(() => {
    wantPlay.current = false;
    yt.current?.pauseVideo();
  }, []);

  const seek = useCallback(
    (seconds: number, andPlay = true) => {
      const video = yt.current;
      if (!video) return;
      const end = video.getDuration() || length;
      const target = Math.max(0, Math.min(seconds, end ? end - 0.5 : seconds));
      video.seekTo(target, true);
      setTime(target);
      if (andPlay) play();
    },
    [length, play],
  );

  // The page (notes, chapters, comments, the bar) reaches the video through this.
  useEffect(() => {
    playerRef.current = {
      getTime: () => (yt.current ? yt.current.getCurrentTime() : null),
      seek,
      play,
      pause,
    };
    return () => {
      playerRef.current = null;
    };
  }, [playerRef, seek, play, pause]);

  const toggle = useCallback(() => (playing ? pause() : play()), [playing, pause, play]);

  const nudge = useCallback((delta: number) => seek((yt.current?.getCurrentTime() ?? time) + delta, playing), [seek, time, playing]);

  const changeVolume = useCallback((value: number) => {
    const video = yt.current;
    if (!video) return;
    const next = Math.max(0, Math.min(100, Math.round(value)));
    video.setVolume(next);
    setVolume(next);
    if (next > 0 && video.isMuted()) video.unMute();
    if (next === 0) video.mute();
    setMuted(next === 0);
  }, []);

  const toggleMute = useCallback(() => {
    const video = yt.current;
    if (!video) return;
    if (video.isMuted() || muted) {
      video.unMute();
      if (volume === 0) changeVolume(50);
      setMuted(false);
    } else {
      video.mute();
      setMuted(true);
    }
  }, [muted, volume, changeVolume]);

  const changeRate = useCallback((next: number) => {
    yt.current?.setPlaybackRate(next);
    setRate(next);
    setMenu(false);
  }, []);

  const toggleCaptions = useCallback(() => {
    const video = yt.current;
    if (!video) return;
    if (captions) video.unloadModule?.("captions");
    else video.loadModule?.("captions");
    setCaptions(!captions);
  }, [captions]);

  // Controls hide while the video plays and the pointer rests.
  const wake = useCallback(() => {
    setAwake(true);
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => setAwake(false), IDLE_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(idle.current), []);
  const showControls = !started || !playing || awake || menu;

  // Keyboard, as on YouTube: space/k, j/l, arrows, m, f, c, < and >.
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || editable(event.target)) return;
      const inStage = stage.current?.contains(document.activeElement) || document.activeElement === document.body;
      const target = event.target as HTMLElement | null;
      const onControl = target?.closest("button, a, summary, [role=slider]");
      let done = true;
      switch (event.key) {
        case " ":
          if (onControl) return;
          toggle();
          break;
        case "k":
          toggle();
          break;
        case "j":
          nudge(-10);
          break;
        case "l":
          nudge(10);
          break;
        case "ArrowLeft":
          if (!inStage && !full) return;
          nudge(-5);
          break;
        case "ArrowRight":
          if (!inStage && !full) return;
          nudge(5);
          break;
        case "m":
          toggleMute();
          break;
        case "f":
          toggleFull();
          break;
        case "c":
          if (hasCaptions) toggleCaptions();
          break;
        case ">":
          changeRate(rates.find((r) => r > rate) ?? rate);
          break;
        case "<":
          changeRate([...rates].reverse().find((r) => r < rate) ?? rate);
          break;
        default:
          done = false;
      }
      if (done) {
        event.preventDefault();
        wake();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [toggle, nudge, toggleMute, toggleFull, toggleCaptions, hasCaptions, changeRate, rates, rate, full, wake]);

  const chapterIndex = chapters.reduce((found, chapter, index) => (chapter.t <= time ? index : found), -1);
  const chapter = chapters[chapterIndex];
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2;
  const button = "grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/90 transition hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--tier)]";

  return (
    <div
      ref={stage}
      className={`mc-stage ql-always-dark text-white group/stage relative aspect-video min-h-[200px] w-full overflow-hidden rounded-2xl bg-black shadow-2xl shadow-[rgb(var(--tier-rgb)/.18)] ${
        full && !showControls ? "cursor-none" : ""
      }`}
      onPointerMove={wake}
      onPointerDown={wake}
    >
      <div ref={mount} className="absolute inset-0" />

      {/* Clicks on the picture play and pause; YouTube's own layer never shows. */}
      {!fallback && (
        <div
          aria-hidden="true"
          className="absolute inset-0"
          onPointerUp={(event) => {
            if (event.pointerType === "touch" && !showControls) return wake();
            if (started) toggle();
          }}
          onDoubleClick={toggleFull}
        />
      )}

      {state === BUFFERING && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <Loader2 size={44} className="animate-spin text-[var(--tier)]" aria-label="Loading" />
        </div>
      )}

      {!started && !fallback && (
        <button type="button" onClick={play} className="group/poster absolute inset-0 block text-left" aria-label={`Play ${title}`}>
          <img
            src={poster}
            alt=""
            onError={() => setPoster(`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`)}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/10" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-[var(--tier-light)] to-[var(--tier)] text-[var(--tier-ink)] shadow-2xl shadow-black/60 transition duration-300 group-hover/poster:scale-110 sm:h-20 sm:w-20">
              {ready ? <Play size={30} fill="currentColor" className="translate-x-0.5" /> : <Loader2 size={28} className="animate-spin" />}
            </span>
          </span>
          <span className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
            <span className="block text-xs font-semibold uppercase tracking-[.18em] text-[var(--tier)]">Quantum Lab Masterclass</span>
            <span className="mt-1 block text-lg font-bold text-white sm:text-2xl">{title}</span>
            {length > 0 && <span className="mt-1 block text-sm text-white/75">{clock(length)} · {chapters.length} chapters</span>}
          </span>
        </button>
      )}

      {state === ENDED && (
        <div className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center">
          <div>
            <p className="text-sm text-white/70">Lecture finished</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => seek(0)} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20">
                <RotateCcw size={16} /> Watch again
              </button>
              {nextHref && (
                <Link href={nextHref} className="inline-flex items-center gap-2 rounded-full bg-[var(--tier)] px-5 py-2.5 text-sm font-semibold text-[var(--tier-ink)] transition hover:brightness-110">
                  Next: {nextTitle} <SkipForward size={16} />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {started && !fallback && (
        <div
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-3 pb-2 pt-10 transition duration-300 sm:px-4 ${
            showControls ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          <Timeline time={time} length={length} loaded={loaded} chapters={chapters} markers={markers} onSeek={(t, done) => (done ? seek(t, playing) : yt.current?.seekTo(t, false))} />

          <div className="mt-1 flex items-center gap-1 text-white">
            <button type="button" onClick={toggle} className={button} aria-label={playing ? "Pause (k)" : "Play (k)"}>
              {playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
            </button>
            <button type="button" onClick={() => nudge(-10)} className={`${button} max-sm:hidden`} aria-label="Back 10 seconds (j)">
              <RotateCcw size={17} />
            </button>
            <button type="button" onClick={() => nudge(10)} className={`${button} max-sm:hidden`} aria-label="Forward 10 seconds (l)">
              <RotateCw size={17} />
            </button>
            {nextHref && (
              <Link href={nextHref} className={button} aria-label={`Next lecture: ${nextTitle}`}>
                <SkipForward size={17} fill="currentColor" />
              </Link>
            )}

            <div className="group/volume flex items-center">
              <button type="button" onClick={toggleMute} className={button} aria-label={muted ? "Unmute (m)" : "Mute (m)"}>
                <VolumeIcon size={19} />
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(event) => changeVolume(Number(event.target.value))}
                aria-label="Volume"
                className="h-1 w-0 cursor-pointer opacity-0 transition-all duration-200 [accent-color:var(--tier)] group-hover/volume:w-20 group-hover/volume:opacity-100 focus:w-20 focus:opacity-100 max-sm:hidden"
              />
            </div>

            <span className="ml-1 shrink-0 font-mono text-xs tabular-nums text-white/90">
              {clock(time)} <span className="text-white/50">/ {clock(length)}</span>
            </span>
            {chapter && <span className="ml-2 min-w-0 truncate text-xs text-white/70 max-md:hidden">· {chapter.title}</span>}

            <span className="flex-1" />

            {hasCaptions && (
              <button
                type="button"
                onClick={toggleCaptions}
                className={`${button} ${captions ? "text-[var(--tier)]" : ""}`}
                aria-label={captions ? "Turn captions off (c)" : "Turn captions on (c)"}
                aria-pressed={captions}
              >
                <Captions size={19} />
              </button>
            )}

            <div className="relative">
              <button type="button" onClick={() => setMenu(!menu)} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-white/90 transition hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--tier)]" aria-label="Playback speed" aria-expanded={menu}>
                <Gauge size={17} /> <span className="text-xs font-semibold tabular-nums">{rate}×</span>
              </button>
              {menu && (
                <div role="menu" aria-label="Playback speed" className="absolute bottom-full right-0 mb-2 w-32 rounded-xl bg-black/90 p-1 backdrop-blur" onKeyDown={(event) => event.key === "Escape" && setMenu(false)}>
                  {rates.map((value) => (
                    <button
                      key={value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={value === rate}
                      onClick={() => changeRate(value)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-sm transition ${value === rate ? "bg-[var(--tier)] text-[var(--tier-ink)]" : "text-white/85 hover:bg-white/10"}`}
                    >
                      {value === 1 ? "Normal" : `${value}×`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button type="button" onClick={toggleFull} className={button} aria-label={full ? "Exit full screen (f)" : "Full screen (f)"}>
              {full ? <Minimize size={19} /> : <Maximize size={19} />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The seek bar: chapter segments, what's loaded, comment marks, and a hover preview. */
function Timeline({
  time,
  length,
  loaded,
  chapters,
  markers,
  onSeek,
}: {
  time: number;
  length: number;
  loaded: number;
  chapters: Chapter[];
  markers: Marker[];
  onSeek(seconds: number, done: boolean): void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? time;
  const total = length || 1;

  const starts = [0, ...chapters.map((chapter) => chapter.t).filter((t) => t > 0 && t < total)].sort((a, b) => a - b);
  const segments = starts.map((start, index) => ({ start, end: starts[index + 1] ?? total }));
  const at = (event: ReactPointerEvent) => {
    const box = bar.current?.getBoundingClientRect();
    if (!box || !length) return 0;
    return Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * length;
  };
  const hoverChapter = hover === null ? null : chapters.reduce<Chapter | null>((found, chapter) => (chapter.t <= hover ? chapter : found), null);
  const marks = [...new Map(markers.filter((m) => m.t <= total).map((m) => [Math.round((m.t / total) * 200), m])).values()];

  function key(event: ReactKeyboardEvent) {
    const steps: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -60, PageUp: 60 };
    if (event.key in steps) onSeek(time + steps[event.key], true);
    else if (event.key === "Home") onSeek(0, true);
    else if (event.key === "End") onSeek(length - 1, true);
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div
      ref={bar}
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.round(length)}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={`${clock(shown)} of ${clock(length)}`}
      onKeyDown={key}
      onPointerMove={(event) => {
        const t = at(event);
        setHover(t);
        if (drag !== null) {
          setDrag(t);
          onSeek(t, false);
        }
      }}
      onPointerLeave={() => setHover(null)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        const t = at(event);
        setDrag(t);
        onSeek(t, false);
      }}
      onPointerUp={(event) => {
        if (drag === null) return;
        const t = at(event);
        setDrag(null);
        onSeek(t, true);
      }}
      className="group/timeline relative flex h-5 cursor-pointer touch-none items-center outline-none focus-visible:rounded focus-visible:ring-2 focus-visible:ring-[var(--tier)]"
    >
      {marks.map((mark) => (
        <span
          key={`${mark.t}-${mark.kind}`}
          aria-hidden="true"
          className={`pointer-events-none absolute -top-0.5 h-1.5 w-1.5 -translate-x-1/2 rounded-full ${mark.kind === "doubt" ? "bg-[var(--tier)]" : "bg-white/70"}`}
          style={{ left: `${(mark.t / total) * 100}%` }}
        />
      ))}

      {segments.map((segment) => {
        const span = segment.end - segment.start;
        const fill = Math.max(0, Math.min(1, (shown - segment.start) / span));
        const buffer = Math.max(0, Math.min(1, (loaded * total - segment.start) / span));
        const lit = hover !== null && hover >= segment.start && hover < segment.end;
        return (
          <span
            key={segment.start}
            className={`absolute overflow-hidden rounded-full bg-white/25 transition-[height] ${lit ? "h-2" : "h-1 group-hover/timeline:h-1.5"}`}
            style={{ left: `${(segment.start / total) * 100}%`, width: `calc(${(span / total) * 100}% - 2px)` }}
          >
            <span className="absolute inset-y-0 left-0 bg-white/35" style={{ width: `${buffer * 100}%` }} />
            <span className="absolute inset-y-0 left-0 bg-gradient-to-r from-[var(--tier-deep)] to-[var(--tier)]" style={{ width: `${fill * 100}%` }} />
          </span>
        );
      })}

      <span
        aria-hidden="true"
        className={`pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-[var(--tier-light)] shadow-[0_0_0_3px_rgb(var(--tier-rgb)/.55)] transition-transform ${drag !== null ? "scale-110" : "scale-0 group-hover/timeline:scale-100 group-focus-visible/timeline:scale-100"}`}
        style={{ left: `${(shown / total) * 100}%` }}
      />

      {hover !== null && length > 0 && (
        <span
          className="pointer-events-none absolute bottom-full mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-black/90 px-2.5 py-1 text-center text-xs text-white"
          style={{ left: `clamp(48px, ${(hover / total) * 100}%, calc(100% - 48px))` }}
        >
          <span className="block font-mono font-semibold tabular-nums text-[var(--tier-light)]">{clock(hover)}</span>
          {hoverChapter && <span className="block max-w-56 truncate text-white/80">{hoverChapter.title}</span>}
        </span>
      )}
    </div>
  );
}

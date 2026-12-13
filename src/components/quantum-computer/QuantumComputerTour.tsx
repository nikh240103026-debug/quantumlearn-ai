"use client";

import { useEffect, useRef, useState } from "react";
import { FridgeDrawing } from "./FridgeDrawing";
import { LABELS, OVERVIEW, STAGES, temperatureAt } from "./parts";

/*
 * The scroll-driven tour of a 3D dilution refrigerator.
 *
 * The section is several screens tall and the scene inside it stays pinned.
 * Scrolling moves the camera down the machine, about a fifth of it at a
 * time, and turns the machine one full turn between stages. At the end the
 * camera pulls back to show all of it, slowly turning. Dragging sideways
 * turns it by hand at any point.
 *
 * Smoothness: the model is built once (machine3d.ts) and only the camera and
 * one rotation change per frame. The camera glides towards the scroll
 * position, and nothing is redrawn when nothing has moved. Labels are plain
 * HTML moved with transforms.
 */

const NAV_HEIGHT = 73;
const FOV = 30;
const TAU = Math.PI * 2;

// Parts of the scroll, 0 to 1.
const INTRO_END = 0.05;
const PAN_END = 0.78;
const ZOOM_START = 0.8;
const ZOOM_END = 0.94;
const REST = 0.42; // share of each stage spent standing still before moving on

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/* Stars: the same on the server and in the browser, so no random(). */
function makeStars(count: number, seed: number, minR: number, maxR: number) {
  let state = seed;
  const next = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    x: Math.round(next() * 16000) / 10,
    y: Math.round(next() * 12000) / 10,
    r: Math.round((minR + next() * (maxR - minR)) * 100) / 100,
    o: Math.round((0.25 + next() * 0.7) * 100) / 100,
    tint: next(),
  }));
}

const FAR_STARS = makeStars(260, 7, 0.35, 1.05);
const NEAR_STARS = makeStars(46, 91, 1, 1.9);

function StarLayer({ stars, layerRef }: { stars: ReturnType<typeof makeStars>; layerRef: React.RefObject<SVGSVGElement | null> }) {
  return (
    <svg
      ref={layerRef}
      aria-hidden
      viewBox="0 0 1600 1200"
      preserveAspectRatio="xMidYMid slice"
      className="absolute left-0 top-0 h-[118%] w-full will-change-transform"
    >
      {stars.map((star, i) => (
        <circle
          key={i}
          cx={star.x}
          cy={star.y}
          r={star.r}
          fill={star.tint > 0.85 ? "#ffe3bd" : star.tint > 0.6 ? "#bcd3ff" : "#ffffff"}
          opacity={star.o}
        />
      ))}
    </svg>
  );
}

type Status = "loading" | "ready" | "fallback";

export function QuantumComputerTour() {
  const sectionRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const temperatureRef = useRef<HTMLSpanElement>(null);
  const farRef = useRef<SVGSVGElement>(null);
  const nearRef = useRef<SVGSVGElement>(null);
  const overviewRef = useRef<HTMLDivElement>(null);

  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const leaderRefs = useRef<(SVGGElement | null)[]>([]);
  const markerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const bracketRefs = useRef<(HTMLDivElement | null)[]>([]);
  const narrowRef = useRef(false);

  // 0–4 are the stages, 5 is the closing view of the whole machine.
  const [stage, setStage] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    let cancelled = false;
    let stop = () => {};

    const start = async () => {
      const [THREE, { buildMachine }] = await Promise.all([import("three"), import("./machine3d")]);
      const section = sectionRef.current;
      const scene = sceneRef.current;
      const frame = frameRef.current;
      const host = hostRef.current;
      if (cancelled || !section || !scene || !frame || !host) return;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      } catch {
        setStatus("fallback");
        return;
      }
      const fullRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      renderer.setPixelRatio(fullRatio);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);
      const canvas = renderer.domElement;
      canvas.style.cssText = "display:block;width:100%;height:100%";
      host.appendChild(canvas);

      const world = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 300);
      const machine = buildMachine(renderer, world);
      const point = new THREE.Vector3();
      const tanHalf = Math.tan((FOV / 2) * (Math.PI / 180));
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      let width = 0;
      let height = 0;
      let sceneHeight = 0;
      let aspect = 1;
      let dirty = true;
      let onScreen = true;

      let target = 0;
      let current = 0;
      let extra = 0; // turning beyond what scrolling does: by hand, or slowly at the end
      let dragging = false;
      let dragX = 0;
      let lastTime = performance.now();
      let lastKey = "";
      let lastStage = -1;
      let lastTemperature = "";
      let lastNarrow: boolean | null = null;
      let shown: boolean[] = [];
      // Sharpness: while the machine moves on a slow graphics chip it is drawn
      // at a lower resolution, then redrawn sharp as soon as it stops. What
      // counts as slow is measured against the screen's own refresh rate.
      let ratio = fullRatio;
      let quality = 1;
      let frameTime = 16;
      let refresh = 16.7;
      let lastMove = 0;
      let lastQualityCheck = 0;
      const setRatio = (next: number) => {
        if (Math.abs(next - ratio) < 0.01) return;
        ratio = next;
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height, false);
      };
      let sizes: ({ w: number; h: number } | undefined)[] = [];

      const measure = () => {
        width = frame.clientWidth;
        height = frame.clientHeight;
        sceneHeight = scene.clientHeight;
        if (!width || !height) return;
        aspect = width / height;
        const isNarrow = aspect < 1;
        narrowRef.current = isNarrow;
        setNarrow(isNarrow);
        renderer.setSize(width, height, false);
        sizes = [];
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        dirty = true;
      };

      const readScroll = () => {
        const box = section.getBoundingClientRect();
        return clamp((NAV_HEIGHT - box.top) / Math.max(1, box.height - sceneHeight));
      };

      /** How far back the camera stands to show `h` of height and `w` of width. */
      const distanceFor = (h: number, w: number) => {
        const share = narrowRef.current ? 1.1 : 0.5;
        return Math.max(h / 2 / tanHalf, w / share / 2 / tanHalf / aspect);
      };

      const project = (x: number, y: number, z: number, local: boolean) => {
        point.set(x, y, z);
        if (local) machine.root.localToWorld(point);
        point.project(camera);
        return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, front: point.z < 1 };
      };

      const updateLabels = (labelsOn: boolean, stageIndex: number) => {
        const isNarrow = narrowRef.current;
        if (isNarrow !== lastNarrow) {
          lastNarrow = isNarrow;
          shown = [];
          sizes = [];
        }
        const column = Math.min(width * 0.25, 340);
        const placed: { i: number; x: number; y: number; side: number }[] = [];

        LABELS.forEach((label, i) => {
          let visible = false;
          if (labelsOn && label.stage === stageIndex) {
            const a = machine.anchors[label.anchor];
            if (a) {
              const p = project(a.x, a.y, a.z, true);
              visible = p.front && p.x > 0 && p.x < width && p.y > 0 && p.y < height;
              if (visible) placed.push({ i, x: p.x, y: p.y, side: label.side });
            }
          }
          if (shown[i] !== visible) {
            shown[i] = visible;
            const opacity = visible ? "1" : "0";
            const text = labelRefs.current[i];
            const leader = leaderRefs.current[i];
            const marker = markerRefs.current[i];
            if (text) text.style.opacity = opacity;
            if (leader) leader.style.opacity = opacity;
            if (marker) marker.style.opacity = opacity;
          }
        });

        if (isNarrow) {
          for (const { i, x, y } of placed) {
            const marker = markerRefs.current[i];
            const left = clamp(x - 13, 4, width - 30);
            if (marker) marker.style.transform = `translate3d(${left.toFixed(1)}px, ${(y - 13).toFixed(1)}px, 0)`;
          }
          return;
        }

        // Sizes are read once, before anything is moved, so moving labels never forces a layout.
        for (const { i } of placed) {
          const text = labelRefs.current[i];
          if (text && !sizes[i]) sizes[i] = { w: text.offsetWidth, h: text.offsetHeight };
        }

        // Stack each side's labels in the order of their parts, without overlaps.
        // On the left they start below the card that says where you are.
        for (const side of [-1, 1]) {
          let floor = side < 0 ? 205 : 14;
          placed
            .filter((entry) => entry.side === side)
            .sort((a, b) => a.y - b.y)
            .forEach(({ i, x, y }) => {
              const text = labelRefs.current[i];
              const leader = leaderRefs.current[i];
              if (!text || !leader) return;
              const blockHeight = sizes[i]?.h || 70;
              const top = clamp(Math.max(y - 12, floor), 14, height - blockHeight - 14);
              floor = top + blockHeight + 14;
              const left = side < 0 ? column - (sizes[i]?.w || 240) : width - column;
              text.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
              const edge = side < 0 ? column + 8 : width - column - 8;
              const elbow = side < 0 ? column + 26 : width - column - 26;
              const line = leader.firstElementChild as SVGPathElement | null;
              line?.setAttribute("d", `M ${x.toFixed(1)} ${y.toFixed(1)} L ${elbow.toFixed(1)} ${(top + 11).toFixed(1)} H ${edge.toFixed(1)}`);
              (leader.lastElementChild as SVGGElement | null)?.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
            });
        }
      };

      const updateOverview = (opacity: number) => {
        const overview = overviewRef.current;
        if (!overview) return;
        overview.style.opacity = opacity.toFixed(3);
        overview.style.visibility = opacity > 0 ? "visible" : "hidden";
        if (opacity <= 0) return;
        STAGES.forEach((item, i) => {
          const element = bracketRefs.current[i];
          if (!element) return;
          const top = project(4.2, item.range[0], 0, false);
          const bottom = project(4.2, item.range[1], 0, false);
          element.style.transform = `translate3d(${top.x.toFixed(1)}px, ${top.y.toFixed(1)}px, 0)`;
          element.style.height = `${Math.max(8, bottom.y - top.y).toFixed(1)}px`;
        });
      };

      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        const elapsed = Math.min(64, now - lastTime);
        lastTime = now;
        if (!onScreen || !width || !height) return;

        current += (target - current) * (calm ? 1 : 1 - Math.exp(-elapsed / 110));
        if (Math.abs(target - current) < 0.00002) current = target;
        const progress = current;

        // Where along the machine: rest on each stage, then turn and move to the next.
        const travel = clamp((progress - INTRO_END) / (PAN_END - INTRO_END));
        const position = Math.min(travel * STAGES.length, STAGES.length - 0.0001);
        const index = Math.floor(position);
        const within = position - index;
        const moving = index < STAGES.length - 1 && within > REST;
        const turn = moving ? ease((within - REST) / (1 - REST)) : 0;
        const from = STAGES[index].view;
        const to = moving ? STAGES[index + 1].view : from;
        const viewY = mix(from.y, to.y, turn);
        const stageDistance = Math.exp(mix(Math.log(distanceFor(from.h, from.w)), Math.log(distanceFor(to.h, to.w)), turn));

        // Pull back to the whole machine.
        const zoom = ease(clamp((progress - ZOOM_START) / (ZOOM_END - ZOOM_START)));
        const overviewDistance = OVERVIEW.h / 2 / tanHalf;
        const distance = stageDistance * Math.pow(overviewDistance / stageDistance, zoom);
        const lookY = mix(viewY, OVERVIEW.y, zoom);
        const lookX = mix(0, narrowRef.current ? 3.5 : 4.4, zoom);

        // Turning: by hand, slowly by itself at the end, otherwise back to face the front.
        const home = Math.round(extra / TAU) * TAU;
        if (!dragging) {
          if (zoom > 0.5 && !calm) extra += elapsed * 0.00022 * zoom;
          else if (extra !== home) {
            extra += (home - extra) * (1 - Math.exp(-elapsed / 240));
            if (Math.abs(home - extra) < 0.0005) extra = home;
          }
        }
        const angle = (index + turn) * TAU + extra;

        // See-through shield near the chip, half see-through in the closing view.
        const reveal = clamp((-6.6 - viewY) / 2);
        const shieldOpacity = mix(1 - 0.86 * reveal, 0.42, zoom);
        const chipShowing = reveal > 0.05 || zoom > 0.2;

        const key = `${progress.toFixed(5)}|${angle.toFixed(5)}|${width}x${height}`;
        const moved = key !== lastKey;
        refresh = Math.min(refresh * 1.002, Math.max(4, elapsed));
        if (moved) {
          if (now - lastMove < 100) frameTime = frameTime * 0.8 + elapsed * 0.2;
          lastMove = now;
          if (now - lastQualityCheck > 300) {
            lastQualityCheck = now;
            if (frameTime > refresh * 1.45 && quality > 0.5) quality = Math.max(0.5, quality - 0.15);
            else if (frameTime < refresh * 1.12 && quality < 1) quality = Math.min(1, quality + 0.1);
          }
          setRatio(fullRatio * quality);
        } else if (ratio !== fullRatio && now - lastMove > 180) {
          setRatio(fullRatio);
          dirty = true;
        }
        if (!moved && !dirty && !chipShowing) return;
        lastKey = key;
        dirty = false;

        machine.root.rotation.y = angle;
        machine.shield.opacity = shieldOpacity;
        machine.shield.depthWrite = shieldOpacity > 0.97;
        machine.chip.emissiveIntensity = 0.85 + (calm ? 0 : 0.25 * Math.sin(now / 520));
        camera.position.set(lookX, lookY - distance * 0.06, distance);
        camera.lookAt(lookX, lookY, 0);
        camera.updateMatrixWorld();
        renderer.render(world, camera);

        const labelsOn = !moving && zoom < 0.04 && !dragging && Math.abs(extra - home) < 0.04;
        updateLabels(labelsOn, index);
        updateOverview(clamp((zoom - 0.55) / 0.45));

        if (introRef.current) introRef.current.style.opacity = (1 - clamp(progress / (INTRO_END * 0.9))).toFixed(3);
        if (farRef.current) farRef.current.style.transform = `translate3d(0, ${(-progress * 5).toFixed(3)}%, 0)`;
        if (nearRef.current) nearRef.current.style.transform = `translate3d(0, ${(-progress * 13).toFixed(3)}%, 0)`;

        const temperature = temperatureAt(viewY);
        if (temperature !== lastTemperature && temperatureRef.current) {
          lastTemperature = temperature;
          temperatureRef.current.textContent = temperature;
        }
        const nextStage = zoom > 0.5 ? STAGES.length : index + (turn > 0.5 ? 1 : 0);
        if (nextStage !== lastStage) {
          lastStage = nextStage;
          setStage(nextStage);
        }
      };

      const onScroll = () => {
        target = readScroll();
      };
      const onResize = () => {
        measure();
        target = readScroll();
      };
      const onDown = (event: PointerEvent) => {
        if (event.button !== 0) return;
        dragging = true;
        dragX = event.clientX;
        frame.setPointerCapture(event.pointerId);
      };
      const onMove = (event: PointerEvent) => {
        if (!dragging) return;
        extra += (event.clientX - dragX) * 0.0085;
        dragX = event.clientX;
        dirty = true;
      };
      const onUp = () => {
        dragging = false;
        dirty = true;
      };
      // The model's box changes size with the window, and on phones when the parts list comes and goes.
      const resizer = new ResizeObserver(onResize);
      const observer = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        lastTime = performance.now();
      });

      measure();
      target = current = readScroll();
      renderer.compile(world, camera);
      let raf = requestAnimationFrame(tick);
      setStatus("ready");

      observer.observe(section);
      resizer.observe(frame);
      window.addEventListener("scroll", onScroll, { passive: true });
      frame.addEventListener("pointerdown", onDown);
      frame.addEventListener("pointermove", onMove);
      frame.addEventListener("pointerup", onUp);
      frame.addEventListener("pointercancel", onUp);

      stop = () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        resizer.disconnect();
        window.removeEventListener("scroll", onScroll);
        frame.removeEventListener("pointerdown", onDown);
        frame.removeEventListener("pointermove", onMove);
        frame.removeEventListener("pointerup", onUp);
        frame.removeEventListener("pointercancel", onUp);
        machine.dispose();
        renderer.dispose();
        canvas.remove();
      };
    };

    start().catch(() => {
      if (!cancelled) setStatus("fallback");
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  const whole = stage >= STAGES.length;
  const current = STAGES[Math.min(stage, STAGES.length - 1)];

  return (
    <section ref={sectionRef} aria-label="A tour of a quantum computer, top to bottom" className="relative h-[900vh]">
      <style>{`
        @keyframes qc-pulse { 0%, 100% { opacity: .35 } 45% { opacity: 1 } }
        .qc-qubit { animation: qc-pulse 2.6s ease-in-out infinite; }
        .qc-fade { transition: opacity .45s ease; }
        @media (prefers-reduced-motion: reduce) {
          .qc-qubit { animation: none; }
          .qc-fade { transition: opacity .2s linear; }
        }
      `}</style>

      <div
        ref={sceneRef}
        className="sticky top-[73px] h-[calc(100svh-73px)] overflow-hidden"
        style={{
          background:
            "radial-gradient(ellipse 70% 55% at 14% 8%, rgba(72,58,170,.30), transparent 60%), radial-gradient(ellipse 60% 50% at 88% 86%, rgba(18,120,160,.22), transparent 62%), radial-gradient(ellipse 45% 40% at 70% 20%, rgba(150,60,140,.10), transparent 65%), #03040a",
        }}
      >
        <StarLayer stars={FAR_STARS} layerRef={farRef} />
        <StarLayer stars={NEAR_STARS} layerRef={nearRef} />
        {/* Warm light round the machine, like a lit chandelier */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(ellipse 34% 60% at 50% 50%, rgba(255,170,70,.13), transparent 70%)" }}
        />

        {/* The model's box. On phones it stops above the list of parts. */}
        <div
          ref={frameRef}
          role="img"
          aria-label="3D model of a superconducting quantum computer inside its dilution refrigerator. Drag sideways to turn it."
          className={`absolute inset-x-0 top-0 cursor-grab touch-pan-y select-none active:cursor-grabbing ${narrow && !whole ? "bottom-[6.75rem]" : "bottom-0"}`}
        >
          <div ref={hostRef} className="absolute inset-0" />

          {status === "fallback" && (
            <svg viewBox="-300 -120 600 3220" className="absolute inset-0 h-full w-full">
              <FridgeDrawing />
            </svg>
          )}

          {/* Leader lines and labels (wide screens), numbered markers (phones) */}
          {!narrow && (
            <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">
              {LABELS.map((label, i) => (
                <g
                  key={label.name}
                  ref={(element) => {
                    leaderRefs.current[i] = element;
                  }}
                  className="qc-fade"
                  style={{ opacity: 0 }}
                >
                  <path fill="none" stroke="#7fe7ff" strokeOpacity={0.75} strokeWidth={1.2} />
                  <g>
                    <circle r={9} fill="#7fe7ff" fillOpacity={0.2} />
                    <circle r={3.8} fill="#c4f6ff" />
                  </g>
                </g>
              ))}
            </svg>
          )}
          {LABELS.map((label, i) =>
            narrow ? (
              <div
                key={label.name}
                ref={(element) => {
                  markerRefs.current[i] = element;
                }}
                className="qc-fade pointer-events-none absolute left-0 top-0 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#04121c]/90 text-[12px] font-bold text-cyan-100 shadow-[0_0_0_2px_#7fe7ff]"
                style={{ opacity: 0 }}
              >
                {LABELS.slice(0, i).filter((other) => other.stage === label.stage).length + 1}
              </div>
            ) : (
              <div
                key={label.name}
                ref={(element) => {
                  labelRefs.current[i] = element;
                }}
                className="qc-fade pointer-events-none absolute left-0 top-0 w-[15rem]"
                style={{ opacity: 0, textAlign: label.side < 0 ? "right" : "left", textShadow: "0 1px 14px rgba(3,4,10,.95)" }}
              >
                <p className="text-[15.5px] font-semibold leading-5 text-white">{label.name}</p>
                <p className="mt-1 text-[12.5px] leading-[1.4] text-[#b3c0d4]">{label.note}</p>
              </div>
            ),
          )}

          {/* Stage names for the closing view of the whole machine */}
          <div ref={overviewRef} aria-hidden className="pointer-events-none absolute inset-0" style={{ opacity: 0, visibility: "hidden" }}>
            {STAGES.map((item, i) => (
              <div
                key={item.name}
                ref={(element) => {
                  bracketRefs.current[i] = element;
                }}
                className="absolute left-0 top-0 flex items-center"
              >
                <span className="h-full w-[3px] rounded-full bg-cyan-300/70" />
                <span className={narrow ? "ml-2" : "ml-4"}>
                  <span className={`block whitespace-nowrap font-semibold text-white ${narrow ? "text-[11.5px]" : "text-[15px]"}`}>
                    {i + 1}. {item.name}
                  </span>
                  <span className={`block font-mono text-cyan-200 ${narrow ? "text-[10.5px]" : "text-[12px]"}`}>{item.temperature}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Where you are */}
        <div className="pointer-events-none absolute left-4 top-4 max-w-[19rem] rounded-2xl bg-[#060913]/90 p-4 sm:left-6 sm:top-6 sm:p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-cyan-200/80">
            {whole ? "Complete view" : `Stage ${stage + 1} of ${STAGES.length}`}
          </p>
          <p className="mt-1.5 text-lg font-semibold tracking-[-0.02em] text-white sm:text-xl">
            {whole ? "The whole machine" : current.name}
          </p>
          <p className="mt-1 hidden text-[13px] leading-5 text-white/60 sm:block">
            {whole ? "From room temperature at the top to the qubit chip at the bottom. Drag to turn it." : current.about}
          </p>
          <p className={`mt-2.5 text-[13px] text-white/55 ${whole ? "hidden sm:invisible sm:block" : ""}`}>
            Temperature here{" "}
            <span ref={temperatureRef} className="ml-1 font-mono text-[15px] font-semibold text-cyan-200">
              300 K
            </span>
          </p>
        </div>

        {/* Progress down the machine */}
        <div aria-hidden className="pointer-events-none absolute right-3 top-1/2 flex -translate-y-1/2 flex-col gap-2 sm:right-5">
          {[...STAGES.map((item) => item.name), "Whole machine"].map((name, i) => (
            <span
              key={name}
              className={`block w-1.5 rounded-full transition-all duration-500 ${
                i === stage ? "h-8 bg-cyan-300" : i < stage ? "h-3 bg-cyan-300/45" : "h-3 bg-white/15"
              }`}
            />
          ))}
        </div>

        {status === "ready" && !narrow && !whole && (
          <p className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-[#060913]/80 px-4 py-2 text-[12.5px] text-white/60">
            Scroll to travel down · drag sideways to turn the machine
          </p>
        )}

        {/* On phones the numbered parts are named here */}
        {narrow && !whole && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl bg-[#060913]/92 p-4 pr-16">
            <ol className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              {LABELS.filter((label) => label.stage === stage).map((label, i) => (
                <li key={label.name} className="flex items-baseline gap-2 text-[12.5px] leading-4 text-white/85">
                  <span className="font-mono text-[11px] font-semibold text-cyan-200">{i + 1}</span>
                  {label.name}
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Opening title */}
        <div
          ref={introRef}
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
          style={{ background: "radial-gradient(ellipse 75% 65% at 50% 50%, rgba(3,4,10,.9), rgba(3,4,10,.5) 70%, transparent)" }}
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-cyan-200/80">A guided look, top to bottom</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-[-0.04em] text-white sm:text-6xl">
            Inside a quantum computer
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-white/70">
            Scroll down to travel from room temperature to the qubit chip, one cold stage at a time. At the end you will see the
            whole machine.
          </p>
          <p className="mt-6 h-5 text-[13px] text-cyan-100/70">{status === "loading" ? "Building the machine…" : ""}</p>
          <span className="mt-4 flex h-11 w-7 justify-center rounded-full bg-white/10 pt-2">
            <span className="h-2.5 w-1 animate-bounce rounded-full bg-cyan-200" />
          </span>
        </div>
      </div>
    </section>
  );
}

"use client";

import {
  type CSSProperties,
  type ElementType,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
} from "react";

/*
 * Dashboard motion primitives. The server renders everything visible;
 * after hydration, only elements that start BELOW the fold are hidden
 * and revealed on scroll, so nothing flashes and nothing is lost
 * without JavaScript. Styles live in app/dashboard/dashboard.css.
 */

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function belowFold(element: Element) {
  return element.getBoundingClientRect().top > window.innerHeight * 0.9;
}

function onFirstView(element: Element, callback: () => void) {
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        callback();
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
  );
  observer.observe(element);
  return () => observer.disconnect();
}

export function Reveal({
  children,
  className = "",
  delay = 0,
  as: Tag = "div",
  id,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: ElementType;
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (prefersReducedMotion() || !belowFold(element)) {
      element.dataset.state = "shown";
      return;
    }
    element.dataset.state = "hidden";
    return onFirstView(element, () => {
      element.dataset.state = "shown";
    });
  }, []);

  return (
    <Tag
      ref={ref}
      id={id}
      className={`qd-reveal ${className}`}
      style={{ "--qd-delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  );
}

function formatNumber(n: number, decimals: number, suffix: string) {
  return `${n.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`;
}

/*
 * A number that counts up the first time it scrolls into view.
 *
 * The real value is always on the page: it is only swapped for a running
 * count at the moment the animation starts, so a number that is never
 * "seen" by the observer (fast scrolling, jump links, a full-page capture,
 * a screen reader) can never be stuck at 0.
 */
export function CountUp({
  value,
  suffix = "",
  decimals = 0,
  className,
}: {
  value: number;
  suffix?: string;
  decimals?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || value === 0 || prefersReducedMotion() || !belowFold(element)) return;

    let frame = 0;

    const stop = onFirstView(element, () => {
      element.textContent = formatNumber(0, decimals, suffix);
      const start = performance.now();
      const duration = 1300;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(2, -10 * t);
        element.textContent = formatNumber(t >= 1 ? value : value * eased, decimals, suffix);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });

    return () => {
      stop();
      cancelAnimationFrame(frame);
      element.textContent = formatNumber(value, decimals, suffix);
    };
  }, [value, suffix, decimals]);

  return (
    <span ref={ref} className={className}>
      {formatNumber(value, decimals, suffix)}
    </span>
  );
}

// Moves the glow of the card under the pointer (one listener for all).
export function SpotlightArea({ children, className = "" }: { children: ReactNode; className?: string }) {
  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const card = (event.target as Element).closest<HTMLElement>(".qd-spot");
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--qd-x", `${event.clientX - rect.left}px`);
    card.style.setProperty("--qd-y", `${event.clientY - rect.top}px`);
  }

  return (
    <div className={className} onPointerMove={move}>
      {children}
    </div>
  );
}

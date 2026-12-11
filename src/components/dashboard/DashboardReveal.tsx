import type { CSSProperties, ReactNode } from "react";

/*
 * Entrance animation for the dashboard hero. Pure CSS (qd-enter in
 * app/dashboard/dashboard.css): it plays on first paint, so the hero is
 * never stuck invisible while scripts load.
 */
export function DashboardReveal({
  children,
  className = "",
  delay = 0,
  direction = "up",
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  direction?: "up" | "left" | "right";
}) {
  return (
    <div
      className={`qd-enter ${className}`}
      data-from={direction}
      style={{ animationDelay: `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  );
}

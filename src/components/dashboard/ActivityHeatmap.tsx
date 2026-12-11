"use client";

import { type CSSProperties, Fragment, useEffect, useRef, useState } from "react";

import type { HeatDay } from "@/lib/dashboard/insights";

const LEVEL_CLASS = [
  "bg-white/[.05]",
  "bg-blue-500/30",
  "bg-blue-500/55",
  "bg-blue-400/85",
  "bg-cyan-300",
];

const DAY_LABELS = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

function label(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/*
 * GitHub-style calendar of the last 12 months. Hover (or tap) a day to
 * see what happened. Dates are the learner's calendar days.
 */
export function ActivityHeatmap({ weeks, todayKey }: { weeks: HeatDay[][]; todayKey: string }) {
  const [picked, setPicked] = useState<HeatDay | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // On narrow screens the calendar scrolls; start at the latest weeks.
  useEffect(() => {
    const element = scroller.current;
    // Only when it really overflows (the today ring alone adds a few px).
    if (element && element.scrollWidth - element.clientWidth > 24) {
      element.scrollLeft = element.scrollWidth;
    }
  }, []);
  const today = weeks.flat().find((day) => day.date === todayKey) ?? null;
  const shown = picked ?? today;

  // Month labels above the first week that starts in a new month.
  const months = weeks.map((week, index) => {
    const month = week[0].date.slice(0, 7);
    const previous = index > 0 ? weeks[index - 1][0].date.slice(0, 7) : "";
    return month !== previous
      ? new Date(`${week[0].date}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })
      : "";
  });

  return (
    <div>
      <div ref={scroller} className="qd-scroll overflow-x-auto p-1 pb-2">
        <div
          className="grid min-w-[640px] gap-[4px]"
          style={{ gridTemplateColumns: `2rem repeat(${weeks.length}, minmax(9px, 1fr))` }}
        >
          <span aria-hidden />
          {months.map((month, index) => (
            <span key={`m${index}`} className="overflow-visible whitespace-nowrap text-[10px] font-semibold leading-4 text-white/35" aria-hidden>
              {month}
            </span>
          ))}

          {DAY_LABELS.map((dayLabel, d) => (
            <Fragment key={`row${d}`}>
              <span className="flex items-center text-[10px] font-semibold text-white/30" aria-hidden>
                {dayLabel}
              </span>
              {weeks.map((week, w) => {
                const day = week[d];
                return (
                  <button
                    key={day.date}
                    type="button"
                    disabled={day.future}
                    tabIndex={day.date === todayKey ? 0 : -1}
                    onMouseEnter={() => setPicked(day)}
                    onFocus={() => setPicked(day)}
                    onClick={() => setPicked(day)}
                    onMouseLeave={() => setPicked(null)}
                    aria-label={`${label(day.date)}: ${day.count ? `${day.count} activities, about ${day.minutes} minutes` : "no activity"}`}
                    className={`qd-cell aspect-square w-full rounded-[3px] transition-transform duration-150 hover:scale-125 focus-visible:scale-125 focus-visible:outline-none disabled:invisible ${
                      LEVEL_CLASS[day.level]
                    } ${day.date === todayKey ? "ring-2 ring-blue-300/70" : ""}`}
                    style={{ "--i": w + d * 3 } as CSSProperties}
                  />
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <p className="min-h-5 text-sm text-white/60" aria-live="polite">
          {shown ? (
            <>
              <span className="font-semibold text-white">{shown.date === todayKey ? "Today" : label(shown.date)}</span>
              {" · "}
              {shown.count
                ? `${shown.count} ${shown.count === 1 ? "activity" : "activities"}, about ${shown.minutes} min`
                : "No activity"}
            </>
          ) : (
            "Hover a day to see what you did."
          )}
        </p>
        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-white/35" aria-hidden>
          Less
          {LEVEL_CLASS.map((level) => (
            <span key={level} className={`h-[11px] w-[11px] rounded-[3px] ${level}`} />
          ))}
          More
        </div>
      </div>
    </div>
  );
}

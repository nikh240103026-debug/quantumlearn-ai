import type { CSSProperties } from "react";

import type { HeatDay, WeekMetric } from "@/lib/dashboard/insights";

import { CountUp, Reveal } from "./motion";
import { Card, Delta, SectionHeading } from "./ui";

export function WeekReport({ metrics, days }: { metrics: WeekMetric[]; days: HeatDay[] }) {
  const [time, ...rest] = metrics;
  const recent = days.filter((day) => !day.future).slice(-14);
  const max = Math.max(1, ...recent.map((day) => day.minutes));

  return (
    <section id="progress" aria-labelledby="progress-title" className="scroll-mt-44">
      <Reveal>
        <SectionHeading
          index="01"
          eyebrow="This week"
          title="Your week at a glance."
          intro="The last 7 days compared with the 7 before. Study time is estimated from what you finished."
        />
      </Reveal>

      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-[1.3fr_1fr_1fr]">
        <Reveal className="col-span-2 lg:col-span-1 lg:row-span-2">
          <Card className="flex h-full flex-col">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">{time.label}</p>
            <p className="mt-4 text-6xl font-medium tracking-[-0.06em] text-white">
              <CountUp value={time.now} />
              <span className="ml-2 text-xl tracking-normal text-white/40">min</span>
            </p>
            <div className="mt-2">
              <Delta now={time.now} before={time.before} unit="min" />
            </div>

            <div className="mt-auto pt-10">
              <div className="flex h-36 items-end gap-1.5" aria-hidden>
                {recent.map((day, index) => (
                  <div key={day.date} className="group relative flex h-full flex-1 items-end">
                    <div
                      className={`qd-bar w-full rounded-t-md ${
                        index >= recent.length - 7 ? "bg-gradient-to-t from-blue-500 to-cyan-300" : "bg-white/[.14]"
                      }`}
                      style={{ height: `${Math.max(4, (day.minutes / max) * 100)}%`, "--i": index } as CSSProperties}
                    />
                    <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-black opacity-0 transition-opacity group-hover:opacity-100">
                      {day.minutes} min
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex justify-between text-[10px] font-semibold uppercase tracking-[0.16em] text-white/35">
                <span>Week before</span>
                <span className="text-blue-300">Last 7 days</span>
              </div>
              <p className="sr-only">
                Minutes per day over the last 14 days:{" "}
                {recent.map((day) => `${day.date} ${day.minutes} minutes`).join(", ")}.
              </p>
            </div>
          </Card>
        </Reveal>

        {rest.map((metric, index) => (
          <Reveal key={metric.label} delay={80 * (index + 1)}>
            <Card className="h-full">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">{metric.label}</p>
              <p className="mt-4 text-4xl font-medium tracking-[-0.06em] text-white sm:text-5xl">
                <CountUp value={metric.now} />
                {metric.label === "Active days" && <span className="ml-1.5 text-lg tracking-normal text-white/40">/ 7</span>}
              </p>
              <div className="mt-2">
                <Delta now={metric.now} before={metric.before} />
              </div>
            </Card>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

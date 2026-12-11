import Link from "next/link";
import { ArrowRight, Check, ChevronDown, Compass, Lock } from "lucide-react";

import type { CourseStage, CourseSummary } from "@/lib/dashboard/insights";

import { Reveal } from "./motion";
import { Card, Chip, Empty, Ring, SectionHeading, type Tone } from "./ui";

const STAGE: Record<CourseStage, { label: string; tone: Tone }> = {
  "not-started": { label: "Not started", tone: "info" },
  learning: { label: "In progress", tone: "attention" },
  "final-test": { label: "Final test due", tone: "urgent" },
  claim: { label: "Certificate ready", tone: "success" },
  certified: { label: "Certified", tone: "success" },
};

type Recommended = {
  topicId: string;
  moduleId: string;
  title: string;
  moduleTitle: string | null;
  moduleProgress: number;
  reason: string | null;
} | null;

export function CoursesSection({
  courses,
  focus,
  curriculumProgress,
  recommended,
  showCompleted,
}: {
  courses: CourseSummary[];
  focus: CourseSummary | null;
  curriculumProgress: number;
  recommended: Recommended;
  showCompleted: boolean;
}) {
  return (
    <section id="courses" aria-labelledby="courses-title" className="scroll-mt-44">
      <Reveal>
        <SectionHeading
          index="03"
          eyebrow="Courses"
          title="Every course, one view."
          intro="Progress, the next lesson and how close each certificate is."
          action={
            <Link
              href="/courses"
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white/[.07] px-5 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/[.12] hover:text-white"
            >
              Browse courses <ArrowRight size={15} aria-hidden />
            </Link>
          }
        />
      </Reveal>

      {recommended && (
        <Reveal className="mb-5">
          <div className="qd-spot flex flex-col gap-6 rounded-[28px] bg-gradient-to-r from-violet-500/15 via-blue-500/10 to-white/[.03] p-6 sm:p-8 lg:flex-row lg:items-center">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-400/15 text-violet-300">
              <Compass size={22} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-300">
                Recommended next topic{recommended.moduleTitle && ` · ${recommended.moduleTitle}`}
              </p>
              <p className="mt-2 text-2xl font-medium tracking-[-0.03em] text-white">{recommended.title}</p>
              {recommended.reason && <p className="mt-2 max-w-3xl text-sm leading-6 text-white/55">{recommended.reason}</p>}
              <p className="mt-3 text-xs text-white/40">
                Module {recommended.moduleProgress}% · curriculum {curriculumProgress}%
              </p>
            </div>
            <Link
              href={`/practice?topicId=${encodeURIComponent(recommended.topicId)}&moduleId=${encodeURIComponent(recommended.moduleId)}`}
              className="inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-violet-500 lg:self-center"
            >
              Practise this topic <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
        </Reveal>
      )}

      {courses.length === 0 ? (
        <Reveal>
          <Empty
            title="No courses are published yet."
            action={
              <Link href="/roadmap" className="text-sm font-semibold text-blue-300">
                See the roadmap
              </Link>
            }
          />
        </Reveal>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {courses.map((course, index) => (
            <Reveal key={course.id} delay={Math.min(index, 5) * 70}>
              <CourseCard course={course} isFocus={course.id === focus?.id} />
            </Reveal>
          ))}
        </div>
      )}

      {focus && (
        <Reveal className="mt-5">
          <details className="group rounded-[28px] bg-white/[.03]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-6 sm:p-8 [&::-webkit-details-marker]:hidden">
              <span>
                <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">Lesson outline</span>
                <span className="mt-2 block text-xl font-medium tracking-tight text-white">{focus.title}</span>
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[.06] text-white/60 transition-transform group-open:rotate-180">
                <ChevronDown size={18} aria-hidden />
              </span>
            </summary>
            <ol className="grid grid-cols-1 gap-2 px-4 pb-6 sm:px-6 md:grid-cols-2">
              {focus.lessons.map((lesson) =>
                lesson.done && !showCompleted ? null : (
                  <li key={lesson.id}>
                    <Link
                      href={`/learn/${lesson.slug}`}
                      className={`group/lesson flex items-center gap-4 rounded-2xl p-3.5 transition-colors hover:bg-white/[.06] ${
                        lesson.slug === focus.next?.slug ? "bg-blue-400/[.08]" : ""
                      }`}
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                          lesson.done ? "bg-blue-500 text-white" : "bg-white/[.06] text-white/50"
                        }`}
                      >
                        {lesson.done ? <Check size={15} aria-hidden /> : String(lesson.number).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-white/85 group-hover/lesson:text-blue-300">
                          {lesson.title}
                        </span>
                        <span className="text-xs text-white/40">
                          {lesson.done
                            ? "Done · review"
                            : lesson.progress > 0
                              ? `${lesson.progress}% · resume`
                              : lesson.minutes
                                ? `${lesson.minutes} min`
                                : "Start"}
                        </span>
                      </span>
                    </Link>
                  </li>
                ),
              )}
              {focus.finalTest && (
                <li>
                  <FinalTestRow
                    title={focus.finalTest.title}
                    passed={focus.finalTest.passed}
                    unlocked={focus.stage !== "learning" && focus.stage !== "not-started"}
                    href={`/practice/assessment/${focus.finalTest.id}`}
                  />
                </li>
              )}
            </ol>
            {!showCompleted && focus.done > 0 && (
              <p className="px-6 pb-6 text-xs text-white/40 sm:px-8">
                {focus.done} completed {focus.done === 1 ? "lesson is" : "lessons are"} hidden by your{" "}
                <Link href="/settings" className="font-semibold text-blue-300">
                  learning settings
                </Link>
                .
              </p>
            )}
          </details>
        </Reveal>
      )}
    </section>
  );
}

function CourseCard({ course, isFocus }: { course: CourseSummary; isFocus: boolean }) {
  const stage = STAGE[course.stage];
  const action =
    course.stage === "claim"
      ? { href: "/certificates", label: "Claim certificate" }
      : course.stage === "final-test" && course.finalTest
        ? { href: `/practice/assessment/${course.finalTest.id}`, label: "Take final test" }
        : course.stage === "certified"
          ? { href: "/certificates", label: "View certificate" }
          : course.next
            ? { href: `/learn/${course.next.slug}`, label: course.done > 0 || course.next.progress > 0 ? "Continue" : "Start" }
            : { href: "/courses", label: "Open" };

  return (
    <Card className={`flex h-full flex-col ${isFocus ? "bg-blue-400/[.07]" : ""}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={stage.tone}>{stage.label}</Chip>
            {isFocus && <Chip tone="attention">Current</Chip>}
          </div>
          <h3 className="mt-4 text-xl font-medium leading-snug tracking-[-0.02em] text-white">{course.title}</h3>
          <p className="mt-1 text-xs text-white/40">
            {[course.level, `${course.total} lessons`, course.enrolled && "Enrolled"].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Ring
          value={course.percent}
          size={64}
          stroke={6}
          barClass={course.stage === "certified" || course.stage === "claim" ? "stroke-emerald-400" : "stroke-blue-400"}
          label={`${course.percent}% complete`}
        >
          <span className="text-sm font-semibold text-white">{course.percent}%</span>
        </Ring>
      </div>

      <div className="mt-6 flex gap-[3px]" aria-hidden>
        {course.lessons.map((lesson) => (
          <span
            key={lesson.id}
            className={`h-1.5 flex-1 rounded-full ${
              lesson.done ? "bg-blue-400" : lesson.progress > 0 ? "bg-blue-400/45" : "bg-white/[.08]"
            }`}
          />
        ))}
      </div>

      <p className="mt-4 text-sm text-white/55">
        {course.stage === "certified"
          ? "Every lesson done and certified."
          : course.next
            ? `Next: ${course.next.title}`
            : course.stage === "final-test"
              ? "All lessons done. Final test next."
              : "All lessons done."}
      </p>

      <Link
        href={action.href}
        className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-semibold text-blue-300 transition-colors hover:text-blue-200"
      >
        {action.label} <ArrowRight size={14} aria-hidden />
      </Link>
    </Card>
  );
}

function FinalTestRow({ title, passed, unlocked, href }: { title: string; passed: boolean; unlocked: boolean; href: string }) {
  const body = (
    <>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
          passed ? "bg-emerald-600 text-white" : "bg-white/[.06] text-white/50"
        }`}
      >
        {passed ? <Check size={15} aria-hidden /> : <Lock size={14} aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-white/85">{title}</span>
        <span className="text-xs text-white/40">
          {passed ? "Passed" : unlocked ? "Unlocked · take it now" : "Unlocks when every lesson is done"}
        </span>
      </span>
    </>
  );

  return unlocked ? (
    <Link href={href} className="flex items-center gap-4 rounded-2xl p-3.5 transition-colors hover:bg-white/[.06]">
      {body}
    </Link>
  ) : (
    <div className="flex items-center gap-4 rounded-2xl p-3.5 opacity-70">{body}</div>
  );
}

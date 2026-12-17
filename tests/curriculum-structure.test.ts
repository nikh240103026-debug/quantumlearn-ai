import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { curriculumModules } from "@/data/quantumCurriculum";
import {
  combineTopicProgress,
  moduleProgressOf,
  topicProgress,
  TOPIC_COMPLETE_PERCENT,
} from "@/lib/curriculum/topic-progress";
import {
  CHAPTER_MODULES,
  DEFAULT_PRACTICE_MODULE,
  initialPracticeScope,
  moduleForChapter,
  moduleOfTopic,
} from "@/lib/practice/practice-scope";
import { platformFacts } from "@/lib/platform-facts";

// The practice form reads the link with useSearchParams; each test sets it.
let search = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push() {}, replace() {}, prefetch() {} }),
  usePathname: () => "/practice",
}));

const { default: PracticeQuiz, PracticeSyllabus } = await import("@/components/practice/PracticeQuiz");

/* ------------------------------------------------------------------ */
/* One syllabus: 6 modules, 33 topics                                   */
/* ------------------------------------------------------------------ */

describe("one learning structure", () => {
  it("counts modules and topics from the curriculum data", () => {
    expect(platformFacts.modules).toBe(curriculumModules.length);
    expect(platformFacts.modules).toBe(6);
    expect(platformFacts.topics).toBe(33);
    expect("chapters" in platformFacts).toBe(false);
  });

  it("finds each database topic's module (ids are the curriculum ids with a topic- prefix)", () => {
    expect(moduleOfTopic("topic-grover")).toBe("module-2");
    expect(moduleOfTopic("topic-capstone")).toBe("module-6");
    expect(moduleOfTopic("topic-unknown")).toBeUndefined();
  });
});

/* ------------------------------------------------------------------ */
/* Topic progress: lessons and practice                                 */
/* ------------------------------------------------------------------ */

describe("topic progress rule", () => {
  it("practice only, when the topic has no linked lessons (as before)", () => {
    expect(topicProgress({ practicePercent: 64, linkedLessons: 0, completedLessons: 0 })).toMatchObject({ percent: 64, completed: false });
    expect(topicProgress({ practicePercent: TOPIC_COMPLETE_PERCENT, linkedLessons: 0, completedLessons: 0 })).toMatchObject({ percent: 80, completed: true });
    expect(topicProgress({ practicePercent: null, linkedLessons: 0, completedLessons: 0 })).toMatchObject({ percent: 0, completed: false });
  });

  it("lessons only: half the bar, never completed without practice", () => {
    const state = topicProgress({ practicePercent: 0, linkedLessons: 2, completedLessons: 2 });
    expect(state).toMatchObject({ percent: 50, completed: false });
    expect(topicProgress({ practicePercent: 0, linkedLessons: 4, completedLessons: 1 }).percent).toBe(13); // 12.5 rounds up
  });

  it("practice only on a topic that has lessons counts half", () => {
    expect(topicProgress({ practicePercent: 90, linkedLessons: 3, completedLessons: 0 })).toMatchObject({ percent: 45, completed: false });
  });

  it("both: 50% lessons + 50% practice; completed only with every lesson and the practice bar", () => {
    expect(topicProgress({ practicePercent: 80, linkedLessons: 2, completedLessons: 2 })).toMatchObject({ percent: 90, completed: true });
    expect(topicProgress({ practicePercent: 100, linkedLessons: 2, completedLessons: 1 })).toMatchObject({ percent: 75, completed: false });
    expect(topicProgress({ practicePercent: 79, linkedLessons: 2, completedLessons: 2 })).toMatchObject({ percent: 90, completed: false });
    expect(topicProgress({ practicePercent: 100, linkedLessons: 1, completedLessons: 1 })).toMatchObject({ percent: 100, completed: true });
  });

  it("never goes outside 0-100 or counts more lessons than are linked", () => {
    expect(topicProgress({ practicePercent: 140, linkedLessons: 1, completedLessons: 5 })).toMatchObject({ percent: 100, completedLessons: 1 });
    expect(topicProgress({ practicePercent: -20, linkedLessons: 1, completedLessons: 0 }).percent).toBe(0);
  });

  it("ignores links to unpublished lessons", () => {
    const progress = combineTopicProgress({
      topicIds: ["topic-qubits", "topic-qft"],
      practice: [{ topic_id: "topic-qft", progress_percent: 70 }],
      links: [
        { lesson_id: "published-1", topic_id: "topic-qubits" },
        { lesson_id: "draft-1", topic_id: "topic-qubits" },
        { lesson_id: "draft-2", topic_id: "topic-qft" },
      ],
      publishedLessonIds: new Set(["published-1"]),
      completedLessonIds: new Set(["published-1", "draft-2"]),
    });

    // One published lesson, done; the draft lesson doesn't count.
    expect(progress.get("topic-qubits")).toMatchObject({ linkedLessons: 1, completedLessons: 1, percent: 50 });
    // Its only lesson is unpublished: practice only, exactly as before.
    expect(progress.get("topic-qft")).toMatchObject({ linkedLessons: 0, percent: 70, completed: false });
  });

  it("gives every asked-for topic a value, even with no rows at all", () => {
    const progress = combineTopicProgress({
      topicIds: ["topic-shor"],
      practice: [],
      links: [],
      publishedLessonIds: new Set(),
      completedLessonIds: new Set(),
    });
    expect(progress.get("topic-shor")).toMatchObject({ percent: 0, completed: false });
  });

  it("module progress is the average of its topics", () => {
    const parts = [
      topicProgress({ practicePercent: 100, linkedLessons: 0, completedLessons: 0 }),
      topicProgress({ practicePercent: 0, linkedLessons: 2, completedLessons: 1 }),
    ];
    expect(moduleProgressOf(parts)).toBe(63); // (100 + 25) / 2 = 62.5
    expect(moduleProgressOf([])).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* Practice form: modules and topics, never chapters                    */
/* ------------------------------------------------------------------ */

const MODULES = curriculumModules.map((module) => ({
  id: module.id,
  moduleNumber: module.moduleNumber,
  title: module.title,
  slug: module.slug,
  description: module.description,
  topics: module.topics.map((topic, index) => ({
    id: `topic-${topic.id}`,
    moduleId: module.id,
    title: topic.title,
    description: topic.description,
    orderIndex: index + 1,
  })),
}));

function syllabus(moduleId: string, topicId?: string) {
  return renderToStaticMarkup(
    createElement(PracticeSyllabus, {
      modules: MODULES,
      loading: false,
      error: "",
      moduleId,
      topicId,
      onModule: () => {},
      onTopic: () => {},
    }),
  );
}

function form(link: string, props: Record<string, unknown> = {}) {
  search = link;
  return renderToStaticMarkup(createElement(PracticeQuiz, { isSignedIn: true, ...props }));
}

describe("practice form", () => {
  it("lists the 6 modules and the chosen module's topics, with no chapter row or chapter bubbles", () => {
    const html = syllabus("module-2");

    expect(html).not.toMatch(/Whole chapter/i);
    expect(html).not.toMatch(/aria-label="Chapter"/);
    expect(html).not.toMatch(/Chapters 1/);
    expect(html.match(/role="radio"/g)).toHaveLength(6);
    expect(html).toContain('aria-label="Module"');
    expect(html).toContain("All topics");
    expect(html).toContain("Grover");
  });

  it("renders the whole form without any chapter bubbles", () => {
    const html = form("");
    expect(html).not.toMatch(/aria-label="Chapter"/);
    expect(html).not.toMatch(/Whole chapter/i);
    expect(html).not.toMatch(/>Chapter /);
  });

  it("starts on Module 1 with all topics when nothing is named", () => {
    expect(initialPracticeScope({})).toEqual({ moduleId: DEFAULT_PRACTICE_MODULE });
    expect(form("")).toContain("Module 1");
  });

  it("starts on the learner's recommended topic when there is one", () => {
    expect(initialPracticeScope({ recommendedTopicId: "topic-qaoa" })).toEqual({ moduleId: "module-4", topicId: "topic-qaoa" });
    const html = form("", { recommendedTopicId: "topic-qaoa", recommendedModuleId: "module-4" });
    expect(html).toMatch(/<dt[^>]*>Topic<\/dt><dd[^>]*>QAOA<\/dd>/);
  });

  it("a topic or module in the link wins over the recommendation", () => {
    expect(initialPracticeScope({ moduleId: "module-3", recommendedTopicId: "topic-qaoa" })).toEqual({ moduleId: "module-3" });
    expect(initialPracticeScope({ topicId: "topic-shor", recommendedTopicId: "topic-qaoa" })).toEqual({ moduleId: "module-2", topicId: "topic-shor" });
  });
});

describe("old ?chapterNumber= links", () => {
  it("open the module the chapter's questions belong to", () => {
    expect(moduleForChapter("1")).toBe("module-1");
    expect(moduleForChapter(7)).toBe("module-2");
    expect(moduleForChapter("8")).toBe("module-5");
    expect(moduleForChapter("10")).toBe("module-6");
    expect(initialPracticeScope({ chapterNumber: "4" })).toEqual({ moduleId: "module-5" });
  });

  it("open Module 1, without an error, when the chapter has no match", () => {
    for (const value of ["2", "0", "11", "-3", "abc", "3.5", " "]) {
      expect(moduleForChapter(value), value).toBe(DEFAULT_PRACTICE_MODULE);
    }
    expect(initialPracticeScope({ chapterNumber: "99" })).toEqual({ moduleId: "module-1" });
  });

  it("only point at modules that exist", () => {
    const ids = new Set(curriculumModules.map((module) => module.id));
    for (const moduleId of Object.values(CHAPTER_MODULES)) expect(ids.has(moduleId), moduleId).toBe(true);
  });

  it("open a module in the practice form itself", () => {
    const html = form("chapterNumber=8");
    expect(html).toContain("Module 5");
    expect(html).not.toMatch(/Chapter 8/);
  });
});

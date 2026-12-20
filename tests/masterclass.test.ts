import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

import { MASTERCLASS_CONTENT } from "@/data/masterclassContent";
import { MASTERCLASS_MODULES } from "@/data/masterclassSyllabus";
import {
  ALL_LECTURES,
  findLecture,
  formatChapters,
  isComplete,
  isFreeLecture,
  lecturesOfLevel,
  parseChapters,
  youtubeIdFrom,
} from "@/lib/masterclass";
import { getLab, getQuiz, gradeLab, gradeQuiz, passMark } from "@/lib/masterclass-grading";
import { QUANTUM_TEMPLATES } from "@/lib/quantum/templates";
import { shuffledOptions } from "@/lib/seeded";

describe("Masterclass syllabus", () => {
  it("has 150 lectures in order, 14 modules and 3 levels", () => {
    expect(ALL_LECTURES).toHaveLength(150);
    expect(ALL_LECTURES.map((l) => l.code)).toEqual(Array.from({ length: 150 }, (_, i) => `L${String(i + 1).padStart(3, "0")}`));
    expect(MASTERCLASS_MODULES.map((m) => m.number)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(lecturesOfLevel("beginner").map((l) => l.code).at(-1)).toBe("L055");
    expect(lecturesOfLevel("intermediate")[0].code).toBe("L056");
    expect(lecturesOfLevel("advanced")[0].code).toBe("L109");
  });

  // The source lives in the sibling quantumlearn-youtube folder, so only where it is checked out.
  it.skipIf(!existsSync("../quantumlearn-youtube/lectures/00-shared/06-syllabus.md"))("matches the course syllabus file", () => {
    expect(() => execFileSync("node", ["scripts/masterclass-syllabus.mjs", "check"], { stdio: "pipe" })).not.toThrow();
  });

  it("keeps production notes out of learner text", () => {
    for (const lecture of ALL_LECTURES) {
      expect(`${lecture.title} ${lecture.goals} ${lecture.lab}`).not.toMatch(/\*\*|already written|model lecture|`/);
    }
  });

  it("finds neighbours and the free sample", () => {
    expect(findLecture("L001")?.previous).toBeNull();
    expect(findLecture("L002")?.next?.code).toBe("L003");
    expect(findLecture("L999")).toBeNull();
    expect(isFreeLecture("L010")).toBe(true);
    expect(isFreeLecture("L011")).toBe(false);
  });
});

describe("Masterclass content", () => {
  it("is well formed for every lecture it covers", () => {
    const templates = new Set(QUANTUM_TEMPLATES.map((t) => t.id));
    for (const [code, { quiz, lab }] of Object.entries(MASTERCLASS_CONTENT)) {
      expect(findLecture(code), code).not.toBeNull();
      expect(quiz, code).toHaveLength(5);
      for (const [question, options, answer, explanation] of quiz) {
        expect(question.trim()).not.toBe("");
        expect(new Set(options).size, question).toBe(4);
        expect(answer).toBeGreaterThanOrEqual(0);
        expect(answer).toBeLessThan(4);
        expect(explanation.trim()).not.toBe("");
      }
      // The right answer isn't always in the same place.
      expect(new Set(quiz.map((item) => item[2])).size, code).toBeGreaterThan(1);
      expect(new Set(lab.options).size, code).toBe(4);
      if (lab.template) expect(templates.has(lab.template), `${code} template ${lab.template}`).toBe(true);
    }
  });

  it("covers every lecture of Modules 01 and 02", () => {
    const codes = MASTERCLASS_MODULES.slice(0, 2).flatMap((module) => module.lectures.map((lecture) => lecture.code));
    expect(codes).toHaveLength(22);
    expect(Object.keys(MASTERCLASS_CONTENT)).toEqual(expect.arrayContaining(codes));
    for (const code of codes) {
      expect(getQuiz(code), code).toHaveLength(5);
      expect(getLab(code)?.options, code).toHaveLength(4);
    }
  });
});

describe("Masterclass grading", () => {
  const key = (code: string) =>
    Object.fromEntries(
      MASTERCLASS_CONTENT[code].quiz.map(([, options, answer], index) => {
        const id = `${code}-q${index + 1}`;
        return [id, shuffledOptions(id, options, answer).correct];
      }),
    );

  it("sends questions without answers", () => {
    const quiz = getQuiz("L001");
    expect(quiz).toHaveLength(5);
    expect(JSON.stringify(quiz)).not.toMatch(/"(correct|explanation|answer)":/);
    const lab = getLab("L001");
    expect(lab && Object.keys(lab).sort()).toEqual(["options", "question", "task", "template"]);
    expect(getQuiz("L150")).toEqual([]);
    expect(getLab("L150")).toBeNull();
  });

  it("passes at 4 of 5 and only then reveals the key", () => {
    const answers = key("L002");
    const all = gradeQuiz("L002", answers);
    expect(all).toMatchObject({ score: 5, total: 5, passed: true, needed: 4 });
    expect(all.results.every((r) => r.correct && r.explanation)).toBe(true);

    const ids = Object.keys(answers);
    const four = gradeQuiz("L002", { ...answers, [ids[0]]: "Z" });
    expect(four).toMatchObject({ score: 4, passed: true });

    const three = gradeQuiz("L002", { ...answers, [ids[0]]: "Z", [ids[1]]: "Z" });
    expect(three).toMatchObject({ score: 3, passed: false });
    expect(three.results.some((r) => "correct" in r || "explanation" in r)).toBe(false);
    expect(three.results.map((r) => r.right)).toEqual([false, false, true, true, true]);
    expect(passMark(10)).toBe(8);
  });

  it("checks the lab result", () => {
    const { options, answer } = MASTERCLASS_CONTENT.L003.lab;
    const right = shuffledOptions("L003-lab", options, answer).correct;
    expect(gradeLab("L003", right)).toMatchObject({ right: true });
    expect(gradeLab("L003", right)?.explanation).toBeTruthy();
    expect(gradeLab("L003", right === "A" ? "B" : "A")).toEqual({ right: false });
    expect(gradeLab("L150", "A")).toBeNull();
  });

  it("counts a lecture complete only with quiz and lab", () => {
    const base = { code: "L001", watched: true, quizBest: 5, quizTotal: 5, quizPassed: true, labPassed: false };
    expect(isComplete(base)).toBe(false);
    expect(isComplete({ ...base, labPassed: true })).toBe(true);
    expect(isComplete(undefined)).toBe(false);
  });
});

describe("YouTube links and chapters", () => {
  it("reads every link form", () => {
    for (const link of [
      "MOCKVIDEO01",
      "https://youtu.be/MOCKVIDEO01",
      "https://www.youtube.com/watch?v=MOCKVIDEO01&list=PLWso827Lsw6U",
      "https://m.youtube.com/watch?v=MOCKVIDEO01",
      "https://www.youtube.com/embed/MOCKVIDEO01",
      "https://www.youtube.com/shorts/MOCKVIDEO01",
      "https://studio.youtube.com/video/MOCKVIDEO01/edit",
    ]) {
      expect(youtubeIdFrom(link), link).toBe("MOCKVIDEO01");
    }
    expect(youtubeIdFrom("https://www.youtube.com/playlist?list=PLWso827Lsw6U")).toBeNull();
    expect(youtubeIdFrom("https://evil.example/watch?v=MOCKVIDEO01")).toBeNull();
    expect(youtubeIdFrom("not a link")).toBeNull();
  });

  it("parses description chapters and writes them back", () => {
    const text = "Chapters\n0:00 A new kind of computer\n0:50 Feynman's problem: simulating nature\n1:02:03 – Long one\nnot a chapter";
    const chapters = parseChapters(text);
    expect(chapters).toEqual([
      { t: 0, title: "A new kind of computer" },
      { t: 50, title: "Feynman's problem: simulating nature" },
      { t: 3723, title: "Long one" },
    ]);
    expect(parseChapters(formatChapters(chapters))).toEqual(chapters);
  });
});

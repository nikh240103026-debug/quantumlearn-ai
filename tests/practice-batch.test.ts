import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { auditBank, structuralProblems, templateStem, type BankQuestion } from "@/lib/practice/question-quality";

// Practice question batches are migrations (the bank lives in the database).
// Each one carries its questions as one JSON list between $batch$ markers,
// so the same checks the admin editor runs can be run here before it ships.

type BatchRow = {
  id: string;
  topic_id: string;
  chapter_number: number;
  chapter_slug: string;
  chapter_title: string;
  topic: string;
  difficulty: string;
  question: string;
  options: string[];
  correct_answer: number;
  explanation: string;
};

const MIGRATION = join(process.cwd(), "supabase", "migrations", "20261216000000_practice_m2_questions.sql");
const sql = readFileSync(MIGRATION, "utf8");
const parts = sql.split("$batch$");
const rows = JSON.parse(parts[1]) as BatchRow[];

// Ids in the "retire" step: every quoted uuid after the payload.
const retired = [...parts[2].matchAll(/'([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'/g)].map((m) => m[1]);

const MODULE_2_TOPICS = [
  "topic-quantum-circuits",
  "topic-deutsch-jozsa",
  "topic-grover",
  "topic-qft",
  "topic-phase-estimation",
  "topic-shor",
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const asBank = (row: BatchRow): BankQuestion => ({
  id: row.id,
  question: row.question,
  options: row.options,
  correctAnswer: row.correct_answer,
  explanation: row.explanation,
});

describe("practice batch 1 (Module 2)", () => {
  it("has 3 easy, 3 medium and 3 difficult questions for each Module 2 topic", () => {
    expect(parts).toHaveLength(3);
    expect(rows).toHaveLength(54);
    for (const topic of MODULE_2_TOPICS) {
      for (const difficulty of ["easy", "medium", "difficult"]) {
        expect(rows.filter((row) => row.topic_id === topic && row.difficulty === difficulty), `${topic} ${difficulty}`).toHaveLength(3);
      }
    }
  });

  it("uses unique, fixed ids that the retire step never touches", () => {
    const ids = rows.map((row) => row.id);
    expect(ids.every((id) => UUID.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(retired).toHaveLength(12);
    expect(retired.filter((id) => ids.includes(id))).toEqual([]);
  });

  it("files each question under one consistent chapter per topic", () => {
    for (const topic of MODULE_2_TOPICS) {
      const chapters = new Set(rows.filter((row) => row.topic_id === topic).map((row) => `${row.chapter_number}|${row.chapter_slug}|${row.chapter_title}`));
      expect(chapters.size, topic).toBe(1);
    }
  });

  it("every question is well formed and asks about one idea", () => {
    for (const row of rows) {
      expect(structuralProblems(asBank(row)), row.question).toEqual([]);
      expect(templateStem(row.question), row.question).toBeNull();
      expect(row.topic.trim(), row.question).not.toBe("");
    }
  });

  it("never offers one question's right answer as another's wrong answer", () => {
    const findings = auditBank(rows.map(asBank));
    for (const finding of findings) {
      expect(finding.trueDistractors, finding.id).toEqual([]);
      expect(finding.sameOptionsAs, finding.id).toEqual([]);
      expect(finding.unfair, finding.id).toBe(false);
    }
  });

  it("spreads the right answer over all four positions", () => {
    const counts = [0, 1, 2, 3].map((position) => rows.filter((row) => row.correct_answer === position).length);
    for (const count of counts) expect(count).toBeGreaterThanOrEqual(12);
  });

  it("is safe to run twice", () => {
    expect(sql).toMatch(/on conflict \(id\) do nothing/);
    expect(sql).toMatch(/on conflict \(question_id, topic_id\) do nothing/);
    expect(sql).toMatch(/and status = 'published'/);
  });
});

// Read-only audit of the practice question bank.
//
//   npm run audit:practice -- --file export.json [--json report.json] [--list]
//
// The question bank lives only in the database (it is not in this repo), so
// the audit reads an EXPORT of it. To make one, run this in the Supabase SQL
// editor, copy the single cell it returns, and save it as export.json
// (anywhere outside git: it contains the answer key):
//
//   select json_build_object(
//     'questions', (select json_agg(q) from (
//        select id, chapter_number, chapter_title, topic, difficulty, status,
//               question, options, correct_answer, explanation
//        from practice_questions order by chapter_number, id) q),
//     'modules',  (select json_agg(m) from (select id, module_number, title from curriculum_modules) m),
//     'topics',   (select json_agg(t) from (select id, module_id, title from curriculum_topics) t),
//     'mappings', (select json_agg(x) from (select question_id, topic_id from curriculum_question_topics) x)
//   );
//
// A plain array of practice_questions rows also works (no module columns then).
// Without correct_answer the audit still runs, with weaker evidence.
//
// It never writes to the database and never connects to it.
// Needs Node 23.6 or newer (it imports the TypeScript checks directly).

import { readFileSync, writeFileSync } from "node:fs";

import { auditBank } from "../src/lib/practice/question-quality.ts";

const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index === -1 ? null : (args[index + 1] ?? "");
};

const file = flag("--file");
if (!file) {
  console.error("Give the export to read:  node scripts/audit-practice-questions.mjs --file export.json");
  console.error("The comment at the top of this script has the SQL that makes the export.");
  process.exit(1);
}

let raw = JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, ""));
// The SQL editor's "copy as JSON" wraps the cell: [{ "json_build_object": {...} }]
if (Array.isArray(raw) && raw.length === 1 && raw[0]?.json_build_object) raw = raw[0].json_build_object;

const rows = Array.isArray(raw) ? raw : (raw.questions ?? []);
const modules = new Map((raw.modules ?? []).map((row) => [row.id, row]));
const topics = new Map((raw.topics ?? []).map((topic) => [topic.id, topic]));

/** question id -> "M2 Quantum Algorithms" labels (a question can sit in several). */
const modulesOf = new Map();
for (const mapping of raw.mappings ?? []) {
  const owner = modules.get(topics.get(mapping.topic_id)?.module_id);
  if (!owner) continue;
  const label = `M${owner.module_number} ${owner.title}`;
  const key = String(mapping.question_id);
  if (!modulesOf.has(key)) modulesOf.set(key, new Set());
  modulesOf.get(key).add(label);
}

const bank = rows.map((row) => ({
  id: String(row.id),
  question: String(row.question ?? ""),
  options: Array.isArray(row.options) ? row.options.map(String) : [],
  correctAnswer: typeof row.correct_answer === "number" ? row.correct_answer : null,
  explanation: row.explanation ?? null,
  difficulty: row.difficulty ?? "?",
  topic: row.topic ?? "?",
  chapterNumber: row.chapter_number ?? null,
  status: row.status ?? "published",
}));

if (bank.length === 0) {
  console.error("The export has no questions in it.");
  process.exit(1);
}

const findings = new Map(auditBank(bank).map((finding) => [finding.id, finding]));
const hasAnswers = bank.some((question) => question.correctAnswer !== null);

/* ------------------------------------------------------------- grouping */

const groups = new Map();
function count(key, question, finding) {
  if (!groups.has(key)) groups.set(key, { total: 0, published: 0, template: 0, unfair: 0, malformed: 0, reworded: 0 });
  const group = groups.get(key);
  group.total += 1;
  if (question.status === "published") group.published += 1;
  if (finding.template) group.template += 1;
  if (finding.unfair) group.unfair += 1;
  if (finding.problems.length) group.malformed += 1;
  if (finding.sameOptionsAs.length) group.reworded += 1;
}

for (const question of bank) {
  const finding = findings.get(question.id);
  const scopes = modulesOf.size
    ? [...(modulesOf.get(question.id) ?? ["(no module)"])]
    : [`Chapter ${String(question.chapterNumber ?? "?").padStart(2, "0")}`];
  for (const scope of scopes) count([scope, question.topic, question.difficulty].join("\t"), question, finding);
}

/* --------------------------------------------------------------- report */

const pad = (value, width) => String(value).padEnd(width).slice(0, width);
const num = (value) => String(value).padStart(5);

console.log(`Practice question audit: ${bank.length} questions${hasAnswers ? "" : " (no answer key in the export: weaker evidence)"}\n`);
console.log(`${pad("Module / chapter", 30)} ${pad("Topic", 34)} ${pad("Level", 10)} total  publ  tmpl unfair malf  dup`);

let lastScope = "";
for (const [key, group] of [...groups].sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }))) {
  const [scope, topic, difficulty] = key.split("\t");
  console.log(
    `${pad(scope === lastScope ? "" : scope, 30)} ${pad(topic, 34)} ${pad(difficulty, 10)}` +
      `${num(group.total)} ${num(group.published)} ${num(group.template)} ${num(group.unfair)} ${num(group.malformed)} ${num(group.reworded)}`,
  );
  lastScope = scope;
}

const all = [...findings.values()];
const total = (test) => all.filter(test).length;

console.log(`
Totals
  questions ................................ ${bank.length}
  template stems ........................... ${total((f) => f.template)}
  likely more than one true option ......... ${total((f) => f.unfair)}
    of these, certain (a wrong option is the
    correct answer of another question) .... ${total((f) => f.trueDistractors.length)}
  same four options as another question .... ${total((f) => f.sameOptionsAs.length)}
  malformed (options, answer, explanation) . ${total((f) => f.problems.length)}

Columns: tmpl = template stem, unfair = likely more than one true option,
malf = malformed, dup = same four options as another question (reworded).`);

if (args.includes("--list")) {
  console.log("\nQuestions to retire or rewrite");
  for (const question of bank) {
    const finding = findings.get(question.id);
    if (!finding.unfair && !finding.template && !finding.problems.length) continue;
    const reasons = [
      finding.template && `template:${finding.template}`,
      finding.trueDistractors.length && `${finding.trueDistractors.length} true distractor(s)`,
      ...finding.problems,
    ].filter(Boolean);
    console.log(`  ${question.id}  [${question.difficulty}] ${question.question.slice(0, 70)}…  → ${reasons.join("; ")}`);
  }
}

const out = flag("--json");
if (out) {
  writeFileSync(out, JSON.stringify({ groups: Object.fromEntries(groups), findings: all }, null, 2));
  console.log(`\nFull detail written to ${out}`);
}

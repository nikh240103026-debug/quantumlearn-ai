/**
 * Which Quantum Lab templates go with a lesson, matched on words in its
 * slug and title (lesson slugs live in the database and vary by course).
 */

import { QUANTUM_TEMPLATES } from "./templates";

const RULES: Array<{ words: string[]; templates: string[] }> = [
  { words: ["bloch"], templates: ["bloch-rotations", "superposition"] },
  { words: ["superposition", "qubit", "measurement", "measure"], templates: ["superposition", "bloch-rotations"] },
  { words: ["gate", "circuit"], templates: ["bell-state", "phase-kickback"] },
  { words: ["entangle", "bell"], templates: ["bell-state", "ghz-state", "entanglement-swapping"] },
  { words: ["teleport"], templates: ["teleportation", "entanglement-swapping"] },
  { words: ["superdense", "dense-coding"], templates: ["superdense-coding"] },
  { words: ["kickback", "oracle"], templates: ["phase-kickback", "deutsch-jozsa"] },
  { words: ["deutsch", "jozsa"], templates: ["deutsch-jozsa", "bernstein-vazirani"] },
  { words: ["bernstein", "vazirani"], templates: ["bernstein-vazirani"] },
  { words: ["simon"], templates: ["simon"] },
  { words: ["grover", "search", "amplitude-amplification"], templates: ["grover-2", "grover-3"] },
  { words: ["fourier", "qft"], templates: ["qft-3", "qft-roundtrip"] },
  { words: ["phase-estimation", "qpe"], templates: ["phase-estimation"] },
  { words: ["shor", "factor"], templates: ["shor-15", "phase-estimation"] },
  { words: ["swap-test", "fidelity"], templates: ["swap-test"] },
  { words: ["vqe", "variational", "eigensolver", "chemistry"], templates: ["vqe-h2"] },
  { words: ["qaoa", "optimization", "optimisation", "maxcut"], templates: ["qaoa-maxcut"] },
  { words: ["error-correction", "error correction", "fault", "stabilizer", "code"], templates: ["bit-flip-code", "phase-flip-code", "shor-9"] },
  { words: ["noise", "decoherence", "nisq", "hardware"], templates: ["ramsey-dephasing", "noisy-ghz"] },
  { words: ["information", "cryptograph", "key-distribution"], templates: ["bell-state", "superdense-coding"] },
];

export type LessonLabLink = { id: string; name: string; href: string };

export function labLinksForLesson(slug: string, title = "", limit = 3): LessonLabLink[] {
  const text = `${slug} ${title}`.toLowerCase();
  const ids: string[] = [];

  for (const rule of RULES) {
    if (rule.words.some((word) => text.includes(word))) {
      for (const id of rule.templates) if (!ids.includes(id)) ids.push(id);
    }
  }

  return ids
    .slice(0, limit)
    .map((id) => QUANTUM_TEMPLATES.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t))
    .map((t) => ({ id: t.id, name: t.name, href: `/quantum-lab?template=${t.id}` }));
}

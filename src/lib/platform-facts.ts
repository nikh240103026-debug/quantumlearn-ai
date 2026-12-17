import { curriculumModules } from "@/data/quantumCurriculum";
import { QUANTUM_TEMPLATES } from "@/lib/quantum/templates";

/**
 * Numbers shown in marketing copy, derived from the real data so they
 * stay accurate as the curriculum grows. Learners see one syllabus: the
 * modules and their topics (the old chapter numbers are internal).
 */
export const platformFacts = {
  modules: curriculumModules.length,
  topics: curriculumModules.reduce((sum, module) => sum + module.topics.length, 0),
  algorithmTemplates: QUANTUM_TEMPLATES.length,
  sdks: ["Qiskit", "PennyLane", "Cirq"],
} as const;

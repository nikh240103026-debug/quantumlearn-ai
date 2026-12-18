import { describe, expect, it } from "vitest";

import { CIRCUIT_CATEGORIES, CIRCUITS, circuitPage, circuitTitle } from "@/lib/circuit-library";
import { GLOSSARY } from "@/data/glossary";

describe("circuit library pages", () => {
  it("every lab template has a full public page", () => {
    expect(CIRCUITS.length).toBeGreaterThanOrEqual(20);
    for (const template of CIRCUITS) {
      const page = circuitPage(template.id)!;
      expect(page, template.id).not.toBeNull();
      expect(page.svg.startsWith("<svg"), template.id).toBe(true);
      expect(page.code.map((item) => item.id), template.id).toEqual(["qiskit", "cirq", "pennylane", "qasm"]);
      expect(page.outcomes.length, template.id).toBeGreaterThan(0);
      expect(page.outcomes[0].bits, template.id).toHaveLength(template.qubits);
      const shown = page.outcomes.reduce((sum, outcome) => sum + outcome.probability, 0);
      expect(shown, template.id).toBeLessThanOrEqual(1 + 1e-9);
      expect(page.related.length, template.id).toBeGreaterThan(0);
    }
  });

  it("shows the right answer for known circuits", () => {
    const bell = circuitPage("bell-state")!;
    expect(bell.outcomes.map((outcome) => outcome.bits).sort()).toEqual(["00", "11"]);
    expect(bell.outcomes[0].probability).toBeCloseTo(0.5, 9);

    const grover = circuitPage("grover-2")!;
    expect(grover.outcomes[0]).toMatchObject({ bits: "11" });
    expect(grover.outcomes[0].probability).toBeCloseTo(1, 9);
  });

  it("links concepts only to glossary terms that exist", () => {
    const slugs = new Set(GLOSSARY.map((term) => `/glossary/${term.slug}`));
    for (const template of CIRCUITS) {
      for (const concept of circuitPage(template.id)!.concepts) {
        if (concept.href) expect(slugs.has(concept.href), concept.href).toBe(true);
      }
    }
  });

  it("files every template under a listed category, with a title under 80 characters", () => {
    const names = new Set(CIRCUIT_CATEGORIES.map((category) => category.name));
    for (const template of CIRCUITS) {
      expect(names.has(template.category), template.id).toBe(true);
      expect(circuitTitle(template).length, template.id).toBeLessThan(80);
    }
  });
});

import type { Metadata } from "next";
import Link from "next/link";

import { JsonLd } from "@/components/seo/JsonLd";
import { PlainPage, primary } from "@/components/ui/Plain";
import { CIRCUIT_CATEGORIES, CIRCUITS, circuitPath } from "@/lib/circuit-library";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Quantum circuit examples: Grover, Shor, teleportation and more",
  description: `${CIRCUITS.length} quantum circuits explained, with diagrams, simulated results and Qiskit, Cirq, PennyLane and OpenQASM code: Bell and GHZ states, teleportation, Deutsch–Jozsa, Grover's search, the quantum Fourier transform, Shor's algorithm, VQE, QAOA and error-correcting codes.`,
  alternates: { canonical: "/quantum-lab/circuits" },
};

const slug = (name: string) => `c-${name.toLowerCase().replace(/[^a-z]+/g, "-")}`;

export default function CircuitLibraryPage() {
  return (
    <PlainPage
      title="Quantum circuit library"
      intro={`${CIRCUITS.length} famous quantum circuits and algorithms, each with its diagram, simulated results and code in Qiskit, Cirq, PennyLane and OpenQASM. Open any of them in the Quantum Lab to run and change it, free and without an account.`}
    >
      <JsonLd
        data={{
          "@type": "CollectionPage",
          name: "Quantum circuit library",
          url: `${site.url}/quantum-lab/circuits`,
          inLanguage: "en",
          isPartOf: { "@type": "WebSite", name: site.name, url: site.url },
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: CIRCUITS.length,
            itemListElement: CIRCUITS.map((template, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: template.name,
              url: `${site.url}${circuitPath(template.id)}`,
            })),
          },
        }}
      />

      <div>
        <Link href="/quantum-lab" className={primary}>Open the Quantum Lab</Link>
      </div>

      {CIRCUIT_CATEGORIES.map((category) => {
        const items = CIRCUITS.filter((template) => template.category === category.name);
        if (!items.length) return null;
        return (
          <section key={category.name} aria-labelledby={slug(category.name)}>
            <h2 id={slug(category.name)} className="text-xl font-semibold">{category.name}</h2>
            <p className="mt-1 text-sm text-white/60">{category.blurb}</p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {items.map((template) => (
                <li key={template.id}>
                  <Link href={circuitPath(template.id)} className="block h-full rounded-2xl bg-white/[.04] p-5 transition hover:bg-white/[.08]">
                    <span className="font-semibold">{template.name}</span>
                    <span className="mt-1 block text-xs text-white/55">
                      {template.level} · {template.qubits} {template.qubits === 1 ? "qubit" : "qubits"}
                    </span>
                    <span className="mt-2 block text-sm leading-6 text-white/70">{template.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </PlainPage>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/seo/JsonLd";
import { card, primary, secondary } from "@/components/ui/Plain";
import { CIRCUITS, circuitPage, circuitPath, circuitTitle, labPath } from "@/lib/circuit-library";
import { site } from "@/lib/site";

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return CIRCUITS.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = circuitPage((await params).id);
  if (!page) return {};
  const { template } = page;
  return {
    title: circuitTitle(template),
    description: `${template.description} Circuit diagram, simulated results and ready-to-run Qiskit, Cirq, PennyLane and OpenQASM code. Open it in the free online simulator.`,
    alternates: { canonical: circuitPath(template.id) },
  };
}

const percent = (p: number) => `${(p * 100).toFixed(p >= 0.995 || p < 0.1 ? 1 : 0).replace(/\.0$/, "")}%`;

export default async function CircuitPage({ params }: Props) {
  const page = circuitPage((await params).id);
  if (!page) notFound();
  const { template, outcomes, code, concepts, related } = page;
  const url = `${site.url}${circuitPath(template.id)}`;
  const more = page.possible - outcomes.length;

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <JsonLd
        data={{
          "@graph": [
            {
              "@type": "LearningResource",
              name: circuitTitle(template),
              description: template.description,
              url,
              inLanguage: "en",
              isAccessibleForFree: true,
              learningResourceType: "Interactive quantum circuit",
              educationalLevel: template.level,
              teaches: template.concepts,
              about: template.category,
              provider: { "@type": "Organization", name: site.name, url: site.url },
              hasPart: code.map((item) => ({
                "@type": "SoftwareSourceCode",
                name: `${template.name} in ${item.label}`,
                programmingLanguage: item.language === "qasm" ? "OpenQASM" : "Python",
                runtimePlatform: item.label,
                text: item.source,
              })),
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Quantum Lab", item: `${site.url}/quantum-lab` },
                { "@type": "ListItem", position: 2, name: "Circuit library", item: `${site.url}/quantum-lab/circuits` },
                { "@type": "ListItem", position: 3, name: template.name, item: url },
              ],
            },
          ],
        }}
      />

      <div className="mx-auto max-w-4xl px-4 pb-24 pt-28 sm:px-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap gap-x-2 text-sm text-white/60">
          <Link href="/quantum-lab" className="hover:text-white">Quantum Lab</Link>
          <span aria-hidden>/</span>
          <Link href="/quantum-lab/circuits" className="hover:text-white">Circuit library</Link>
        </nav>

        <h1 className="mt-4 text-4xl font-semibold tracking-[-0.04em]">{template.name}</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-white/70">{template.description}</p>

        <ul className="mt-5 flex flex-wrap gap-2 text-xs text-white/75">
          {[template.category, template.level, `${template.qubits} ${template.qubits === 1 ? "qubit" : "qubits"}`, `${page.operations} operations`].map((fact) => (
            <li key={fact} className="rounded-full bg-white/[.07] px-3 py-1.5">{fact}</li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={labPath(template.id)} className={primary}>Open in the Quantum Lab</Link>
          <Link href="/quantum-lab/circuits" className={secondary}>All circuits</Link>
        </div>

        <div className="mt-10 space-y-6">
          <section aria-labelledby="diagram">
            <h2 id="diagram" className="text-xl font-semibold">Circuit diagram</h2>
            <div
              role="img"
              aria-label={`Circuit diagram of ${template.name}`}
              className="ql-always-dark mt-3 overflow-x-auto rounded-2xl bg-[#050b14] p-3 [&>svg]:max-w-none"
              // Our own SVG, drawn from the template on the server.
              dangerouslySetInnerHTML={{ __html: page.svg }}
            />
            <p className="mt-2 text-xs text-white/55">Qubit q0 is the top wire. Open it in the Quantum Lab to step through it gate by gate.</p>
          </section>

          <section className={card} aria-labelledby="observe">
            <h2 id="observe" className="text-xl font-semibold">What to look for</h2>
            <p className="mt-2 leading-7 text-white/75">{template.observe}</p>
          </section>

          <section className={card} aria-labelledby="results">
            <h2 id="results" className="text-xl font-semibold">Simulated results</h2>
            <p className="mt-2 text-sm leading-6 text-white/65">
              The chance of each result when every qubit is measured at the end, from an exact simulation
              {page.noisy ? " with this circuit's noise model" : ""}. Bits are written q0 first.
            </p>
            <ul className="mt-4 space-y-2">
              {outcomes.map((outcome) => (
                <li key={outcome.bits} className="flex items-center gap-3 text-sm">
                  <code className="w-28 shrink-0 font-mono text-white/85">|{outcome.bits}⟩</code>
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/[.07]">
                    <span className="block h-full rounded-full bg-blue-500" style={{ width: `${Math.max(1, outcome.probability * 100)}%` }} />
                  </span>
                  <span className="w-14 shrink-0 text-right tabular-nums text-white/75">{percent(outcome.probability)}</span>
                </li>
              ))}
            </ul>
            {more > 0 && <p className="mt-3 text-xs text-white/55">And {more} less likely results.</p>}
          </section>

          <section aria-labelledby="code">
            <h2 id="code" className="text-xl font-semibold">Code</h2>
            <p className="mt-2 text-sm leading-6 text-white/65">
              The same circuit, ready to run. Qiskit numbers qubits the other way round, so its printed bitstrings read q0 last.
            </p>
            <div className="mt-3 space-y-3">
              {code.map((item, index) => (
                <details key={item.id} open={index === 0} className="rounded-2xl bg-white/[.04] [&[open]>summary]:text-white">
                  <summary className="cursor-pointer px-5 py-3 text-sm font-semibold text-white/75">
                    {template.name} in {item.label}
                  </summary>
                  <pre className="ql-always-dark mx-3 mb-3 overflow-x-auto rounded-xl bg-[#050b14] p-4 font-mono text-[12.5px] leading-6 text-slate-200">
                    <code>{item.source}</code>
                  </pre>
                </details>
              ))}
            </div>
          </section>

          {concepts.length > 0 && (
            <section className={card} aria-labelledby="concepts">
              <h2 id="concepts" className="text-xl font-semibold">Concepts</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {concepts.map((concept) => (
                  <li key={concept.name}>
                    {concept.href ? (
                      <Link href={concept.href} className="block rounded-lg bg-white/[.07] px-4 py-2 text-sm transition hover:bg-white/[.14]">{concept.name}</Link>
                    ) : (
                      <span className="block rounded-lg bg-white/[.04] px-4 py-2 text-sm text-white/70">{concept.name}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="related">
            <h2 id="related" className="text-xl font-semibold">More circuits</h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {related.map((other) => (
                <li key={other.id}>
                  <Link href={circuitPath(other.id)} className="block h-full rounded-2xl bg-white/[.04] p-5 transition hover:bg-white/[.08]">
                    <span className="font-semibold">{other.name}</span>
                    <span className="mt-1 block text-sm leading-6 text-white/65">{other.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}

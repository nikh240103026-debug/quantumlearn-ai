import type { Metadata } from "next";
import Link from "next/link";

import { Footer } from "@/components/layout/Footer";
import { QuantumComputerTour } from "@/components/quantum-computer/QuantumComputerTour";
import { STAGES } from "@/components/quantum-computer/parts";
import { primary, secondary } from "@/components/ui/Plain";

export const metadata: Metadata = {
  title: "Inside a quantum computer",
  description:
    "A labelled 3D model of a superconducting quantum computer. Scroll from the room-temperature top plate down through each cold stage to the qubit chip, turn it to see every side, then see the whole machine.",
  alternates: { canonical: "/quantum-computer" },
};

export default function QuantumComputerPage() {
  return (
    <main className="ql-always-dark text-white" style={{ background: "#03040a" }}>
      <QuantumComputerTour />

      <section className="mx-auto max-w-5xl px-4 pb-24 pt-20 sm:px-6">
        <h2 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Why it looks like this</h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-white/65">
          Almost all of the machine is a refrigerator. Qubits lose their quantum state when anything warm or noisy reaches them,
          so each plate is colder than the one above it, and every cable is filtered on the way down.
        </p>

        <ol className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STAGES.map((stage, i) => (
            <li key={stage.name} className="rounded-2xl bg-white/[.04] p-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-200/80">
                Stage {i + 1} · {stage.temperature}
              </p>
              <p className="mt-2 text-lg font-semibold">{stage.name}</p>
              <p className="mt-1.5 text-sm leading-6 text-white/60">{stage.about}</p>
            </li>
          ))}
        </ol>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/courses" className={primary}>
            Start learning
          </Link>
          <Link href="/quantum-lab" className={secondary}>
            Build a circuit in the Quantum Lab
          </Link>
        </div>
      </section>

      <Footer />
    </main>
  );
}

"use client";

import { Atom, BarChart3, CircleDot, GitBranch, Hash, Layers, Sigma, Waypoints, Zap } from "lucide-react";

export interface CodeExample {
  id: string;
  title: string;
  description: string;
  category: "Basics" | "Gates" | "Circuits" | "Simulate";
  icon: keyof typeof iconMap;
  code: string;
}

const iconMap = {
  atom: Atom,
  zap: Zap,
  circle: CircleDot,
  branch: GitBranch,
  layers: Layers,
  hash: Hash,
  chart: BarChart3,
  sigma: Sigma,
  ghz: Waypoints,
};

export const codeExamples: CodeExample[] = [
  {
    id: "hello-qubit",
    title: "Hello qubit",
    description: "A circuit with a single qubit",
    category: "Basics",
    icon: "atom",
    code: `from qiskit import QuantumCircuit

qc = QuantumCircuit(1)

print(qc)
`,
  },
  {
    id: "measurement",
    title: "Measurement",
    description: "Read a qubit into a classical bit",
    category: "Basics",
    icon: "hash",
    code: `from qiskit import QuantumCircuit

qc = QuantumCircuit(1, 1)

qc.h(0)
qc.measure(0, 0)

print(qc)
`,
  },
  {
    id: "hadamard",
    title: "Hadamard",
    description: "Put a qubit in superposition",
    category: "Gates",
    icon: "zap",
    code: `from qiskit import QuantumCircuit

qc = QuantumCircuit(1)

qc.h(0)

print(qc)
`,
  },
  {
    id: "pauli-x",
    title: "Pauli-X",
    description: "Flip |0⟩ to |1⟩",
    category: "Gates",
    icon: "circle",
    code: `from qiskit import QuantumCircuit

qc = QuantumCircuit(1)

qc.x(0)

print(qc)
`,
  },
  {
    id: "bell-state",
    title: "Bell state",
    description: "Entangle two qubits",
    category: "Circuits",
    icon: "branch",
    code: `from qiskit import QuantumCircuit

# Create a quantum circuit with 2 qubits
qc = QuantumCircuit(2)

# Create a Bell state
qc.h(0)
qc.cx(0, 1)

# Display the circuit
print(qc)
`,
  },
  {
    id: "three-qubit",
    title: "Three qubits",
    description: "Gates on a 3-qubit register",
    category: "Circuits",
    icon: "layers",
    code: `from qiskit import QuantumCircuit

qc = QuantumCircuit(3)

qc.h(0)
qc.h(1)
qc.x(2)

print(qc)
`,
  },
  {
    id: "ghz",
    title: "GHZ state",
    description: "Three qubits, all entangled",
    category: "Circuits",
    icon: "ghz",
    code: `from qiskit import QuantumCircuit

qc = QuantumCircuit(3)

qc.h(0)
qc.cx(0, 1)
qc.cx(1, 2)

print(qc)
`,
  },
  {
    id: "bell-counts",
    title: "Count outcomes",
    description: "Run 1024 shots on Aer",
    category: "Simulate",
    icon: "chart",
    code: `from qiskit import QuantumCircuit, transpile
from qiskit_aer import AerSimulator

qc = QuantumCircuit(2, 2)
qc.h(0)
qc.cx(0, 1)
qc.measure([0, 1], [0, 1])

simulator = AerSimulator()
result = simulator.run(transpile(qc, simulator), shots=1024).result()

# Expect roughly half '00' and half '11'
print(result.get_counts())
`,
  },
  {
    id: "statevector",
    title: "Statevector",
    description: "Exact probabilities, no sampling",
    category: "Simulate",
    icon: "sigma",
    code: `from qiskit import QuantumCircuit
from qiskit.quantum_info import Statevector

qc = QuantumCircuit(2)
qc.h(0)
qc.cx(0, 1)

state = Statevector.from_instruction(qc)

print(state.probabilities_dict())
`,
  },
];

export const DEFAULT_EXAMPLE = codeExamples.find((example) => example.id === "bell-state")!;

const categories = ["Basics", "Gates", "Circuits", "Simulate"] as const;

/** Grouped list on wide screens, a scrolling row of chips on phones. */
export default function CodeExamples({
  selectedExample,
  onSelect,
  layout = "list",
}: {
  selectedExample: string | null;
  onSelect: (example: CodeExample) => void;
  layout?: "list" | "chips";
}) {
  if (layout === "chips") {
    return (
      <div className="flex gap-1.5 overflow-x-auto px-3 py-2">
        {codeExamples.map((example) => {
          const Icon = iconMap[example.icon];
          const active = selectedExample === example.id;
          return (
            <button
              key={example.id}
              type="button"
              onClick={() => onSelect(example)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                active ? "bg-indigo-400/15 text-indigo-200" : "bg-white/[.05] text-slate-300 hover:bg-white/[.09]"
              }`}
            >
              <Icon size={13} />
              {example.title}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {categories.map((category) => (
        <div key={category}>
          <p className="px-3 pb-1.5 text-[11px] font-medium text-slate-500">{category}</p>
          {codeExamples
            .filter((example) => example.category === category)
            .map((example) => {
              const Icon = iconMap[example.icon];
              const active = selectedExample === example.id;
              return (
                <button
                  key={example.id}
                  type="button"
                  onClick={() => onSelect(example)}
                  aria-pressed={active}
                  className={`group flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition ${
                    active ? "bg-indigo-400/[.12]" : "hover:bg-white/[.04]"
                  }`}
                >
                  <Icon
                    size={15}
                    className={`mt-0.5 shrink-0 ${active ? "text-indigo-300" : "text-slate-500 group-hover:text-slate-300"}`}
                  />
                  <span className="min-w-0">
                    <span className={`block text-[13px] font-medium ${active ? "text-white" : "text-slate-300"}`}>
                      {example.title}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-4 text-slate-500">{example.description}</span>
                  </span>
                </button>
              );
            })}
        </div>
      ))}
    </div>
  );
}

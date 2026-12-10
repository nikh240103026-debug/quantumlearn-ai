# QuantumLearn circuit wire format (v2)

This is the JSON the web app sends to `POST /execute` (via the Next.js route
`/api/quantum-lab/execute`). The browser simulator (`src/lib/quantum/engine.ts`)
and the Python engine (`quantum-api/engine.py`) must give the same results for
the same payload.

## Request

```json
{
  "backend": "qiskit-aer" | "pennylane" | "cirq" | "qbraid",
  "qubits": 1..12,
  "shots": 1..100000,
  "circuit": [Operation, ...],
  "noise": NoiseModel | null        // optional
}
```

The client always sends a **flattened** circuit: custom blocks are expanded,
symbolic parameters are resolved to numbers, and every operation has its own
`column` in execution order. Engines sort by `(column, qubit)`; operations in
the same column never share a qubit.

## Operation

```json
{
  "id": "string",
  "gate": "H",
  "qubit": 0,            // first target qubit
  "column": 0,
  "controls": [1, 2],    // optional, control qubits (all must be |1>)
  "target2": 3,          // required for two-target gates
  "params": [1.5708],    // radians, required for parameterised gates
  "condition": { "qubit": 0, "value": 1 }   // optional classical control
}
```

Legacy form, still accepted: `"gate": "CNOT" | "CZ"` with `"controlQubit": c`
means X / Z with `controls: [c]`; `"gate": "SWAP"` with `"controlQubit": c`
means SWAP with `target2: c`.

### Gates

| gate  | targets | params      | matrix / meaning |
|-------|---------|-------------|------------------|
| I X Y Z H | 1 | – | standard |
| S, SDG | 1 | – | diag(1, i), diag(1, -i) |
| T, TDG | 1 | – | diag(1, e^{iπ/4}), diag(1, e^{-iπ/4}) |
| SX, SXDG | 1 | – | √X = ½[[1+i, 1-i],[1-i, 1+i]] and its inverse |
| RX, RY | 1 | θ | exp(-iθX/2), exp(-iθY/2) |
| RZ | 1 | θ | diag(e^{-iθ/2}, e^{iθ/2}) (Qiskit convention, phase matters when controlled) |
| P | 1 | λ | diag(1, e^{iλ}) |
| U | 1 | θ, φ, λ | Qiskit `U`: [[cos(θ/2), -e^{iλ}sin(θ/2)], [e^{iφ}sin(θ/2), e^{i(φ+λ)}cos(θ/2)]] |
| SWAP | 2 (`qubit`, `target2`) | – | swap |
| RXX, RYY, RZZ | 2 | θ | exp(-iθ/2 · P⊗P) |
| ISWAP | 2 | – | [[1,0,0,0],[0,0,i,0],[0,i,0,0],[0,0,0,1]] (same as Qiskit `iswap`) |
| ECR | 2 | – | (1/√2)(X_a·I_b − Y_a·X_b) with a = `qubit`, b = `target2`; equals Qiskit `qc.ecr(a, b)` |
| GPHASE | 1 | θ | e^{iθ}·I on `qubit` (a global phase). The client never sends it with controls (it rewrites controlled GPHASE as P on a control). |
| MATRIX | 1 | – | arbitrary 2×2 unitary from `matrix` |
| MATRIX2 | 2 | – | arbitrary 4×4 unitary from `matrix`, basis index = 2·bit(`qubit`) + bit(`target2`) |
| M | 1 | – | measure `qubit` in Z; result stored in classical bit `qubit` |
| RESET | 1 | – | reset `qubit` to \|0⟩ (non-unitary) |
| BARRIER | – | – | visual only, ignore |

Any unitary gate may carry `controls` (so CNOT = X with one control, Toffoli =
X with two, Fredkin = SWAP with one, CP = P with one, etc.). `M`, `RESET` and
`BARRIER` never have controls.

### Arbitrary matrices

`MATRIX` / `MATRIX2` carry `"matrix": [[re, im], ...]`, row-major, length 4 or 16.
The engine must check it is unitary (‖U†U − I‖∞ < 1e-6) and reject it otherwise.
They may have controls like any unitary gate.

### Things the client rewrites before sending

Negative (|0⟩) controls, X- and Y-basis measurements and controlled GPHASE are
expanded by the client into ordinary gates, so the engine never sees them.

### Classical bits and conditions

There is one classical bit per qubit, initially 0. `M` on qubit q writes the
outcome into bit q. An operation with `condition: {qubit: q, value: v}` is
applied only when bit q currently equals v. Conditions only reference bits
written by an `M` in an earlier column.

Multi-bit form: `condition: {qubits: [q0, q1, ...], value: v}` applies the
operation only when the listed bits, read as a binary number with the FIRST
listed qubit as the most significant bit, equal v (0 ≤ v < 2^len). At most 12
bits, all distinct.

### Bit order

Qubit 0 is the **leftmost** character of every basis label and the most
significant bit of every statevector index (`|q0 q1 … q(n-1)⟩`).

## Noise model

```json
{
  "depolarizing1q": 0.001,   // λ for 1-qubit gates
  "depolarizing2q": 0.01,    // λ for gates touching ≥2 qubits
  "amplitudeDamping": 0.0,   // γ
  "phaseDamping": 0.0,       // λ
  "readout": 0.0             // probability a measured bit is recorded flipped
}
```

After every unitary operation, on **each qubit it touches** (controls and
targets) independently, apply in this order:

1. single-qubit depolarizing with parameter `p = depolarizing1q` if the
   operation touches one qubit, else `depolarizing2q`:
   ρ → (1-p)ρ + p·I/2  (Qiskit `depolarizing_error(p, 1)`),
2. amplitude damping γ (Qiskit `amplitude_damping_error(γ)`),
3. phase damping λ (Qiskit `phase_damping_error(λ)`).

`I` DOES get noise (it models an idle time step). `BARRIER` gets no noise.
`RESET` and `M` get no gate noise.
Readout error flips each recorded measurement bit (mid-circuit `M` and the
final readout used for `counts`) with probability `readout`; the quantum state
collapses according to the true outcome.

Noise runs on `local`, `qiskit-aer`, `cirq` and `pennylane`; `qbraid` must reject a
non-null noise model with a clear message.

## Response

```json
{
  "success": true,
  "backend": "qiskit-aer",
  "statevector": [{"re": 0.7071, "im": 0}, ...] | null,   // null when mixed
  "probabilities": [...],          // exact populations of the final state (no readout error)
  "probabilityMap": {"00": 0.5, ...},
  "counts": {"00": 497, "11": 503},  // sampled, includes readout error
  "shots": 1000,
  "measurementCollapse": true,     // when M/RESET/conditions were simulated
  "noisy": true,                   // when a noise model was applied
  "approximateProbabilities": false // true if probabilities were estimated from shots
}
```

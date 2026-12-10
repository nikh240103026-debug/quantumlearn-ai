"""
Engine tests against an independent numpy reference.

Run:  .venv/Scripts/python.exe test_engine.py      (from quantum-api/)
Also collected by pytest if it is installed.

The reference builds full 2^n x 2^n matrices with np.kron (qubit 0 is
the most significant bit) from the matrices written in
CIRCUIT_FORMAT.md, independent of Qiskit / Cirq / PennyLane.
"""

import math
import sys
import traceback
import warnings
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

warnings.filterwarnings("ignore")

import engine  # noqa: E402
from engine import EngineInputError  # noqa: E402

BACKENDS = ["qiskit-aer", "cirq", "pennylane"]
TOL = 1e-6

# ------------------------------------------------------------------
# Reference simulator
# ------------------------------------------------------------------

I2 = np.eye(2, dtype=complex)
X = np.array([[0, 1], [1, 0]], dtype=complex)
Y = np.array([[0, -1j], [1j, 0]], dtype=complex)
Z = np.array([[1, 0], [0, -1]], dtype=complex)
H = np.array([[1, 1], [1, -1]], dtype=complex) / math.sqrt(2)
SX = 0.5 * np.array([[1 + 1j, 1 - 1j], [1 - 1j, 1 + 1j]], dtype=complex)
KET = [np.array([[1, 0], [0, 0]], dtype=complex),   # |0><0|
       np.array([[0, 1], [0, 0]], dtype=complex),   # |0><1|
       np.array([[0, 0], [1, 0]], dtype=complex),   # |1><0|
       np.array([[0, 0], [0, 1]], dtype=complex)]   # |1><1|


def outer(a, b):
    return KET[2 * a + b]


def expm_pauli(theta, pauli):
    # exp(-i θ/2 P) for P with P^2 = I
    dim = pauli.shape[0]
    return math.cos(theta / 2) * np.eye(dim) - 1j * math.sin(theta / 2) * pauli


def ref_gate_matrix(gate, params):
    if gate == "I":
        return I2
    if gate == "X":
        return X
    if gate == "Y":
        return Y
    if gate == "Z":
        return Z
    if gate == "H":
        return H
    if gate == "S":
        return np.diag([1, 1j])
    if gate == "SDG":
        return np.diag([1, -1j])
    if gate == "T":
        return np.diag([1, np.exp(1j * np.pi / 4)])
    if gate == "TDG":
        return np.diag([1, np.exp(-1j * np.pi / 4)])
    if gate == "SX":
        return SX
    if gate == "SXDG":
        return SX.conj().T
    if gate == "RX":
        return expm_pauli(params[0], X)
    if gate == "RY":
        return expm_pauli(params[0], Y)
    if gate == "RZ":
        return np.diag([np.exp(-1j * params[0] / 2), np.exp(1j * params[0] / 2)])
    if gate == "P":
        return np.diag([1, np.exp(1j * params[0])])
    if gate == "U":
        t, p, l = params
        return np.array([
            [math.cos(t / 2), -np.exp(1j * l) * math.sin(t / 2)],
            [np.exp(1j * p) * math.sin(t / 2), np.exp(1j * (p + l)) * math.cos(t / 2)],
        ])
    if gate == "SWAP":
        return np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], dtype=complex)
    if gate == "RXX":
        return expm_pauli(params[0], np.kron(X, X))
    if gate == "RYY":
        return expm_pauli(params[0], np.kron(Y, Y))
    if gate == "RZZ":
        return expm_pauli(params[0], np.kron(Z, Z))
    if gate == "ISWAP":
        return np.array([[1, 0, 0, 0], [0, 0, 1j, 0], [0, 1j, 0, 0], [0, 0, 0, 1]], dtype=complex)
    if gate == "ECR":
        # Spec: (1/sqrt2)(X_a I_b - Y_a X_b), a = qubit (MSB), b = target2.
        return (np.kron(X, I2) - np.kron(Y, X)) / math.sqrt(2)
    if gate == "GPHASE":
        return np.exp(1j * params[0]) * I2
    raise ValueError(gate)


def random_unitary(dim, rng):
    z = rng.normal(size=(dim, dim)) + 1j * rng.normal(size=(dim, dim))
    q, r = np.linalg.qr(z)
    return q * (np.diag(r) / np.abs(np.diag(r)))


def to_wire(matrix):
    return [[float(v.real), float(v.imag)] for v in np.asarray(matrix, dtype=complex).reshape(-1)]


def from_wire(entries):
    dim = int(round(math.sqrt(len(entries))))
    return np.array([complex(a, b) for a, b in entries]).reshape(dim, dim)


def add_matrix(entry, rng):
    """MATRIX / MATRIX2 entries get a random unitary in wire format."""
    if entry["gate"] in ("MATRIX", "MATRIX2"):
        entry["matrix"] = to_wire(random_unitary(2 if entry["gate"] == "MATRIX" else 4, rng))
    return entry


def cond_ok(cond, bits):
    if cond is None:
        return True
    qs = cond["qubits"] if "qubits" in cond else [cond["qubit"]]
    value = 0
    for q in qs:
        value = 2 * value + bits[q]
    return value == cond["value"]


def kron_all(ops):
    out = np.array([[1]], dtype=complex)
    for op in ops:
        out = np.kron(out, op)
    return out


def full_matrix(gate, params, targets, controls, n, matrix=None):
    """U_full = (I - P_c) + sum_ab U[a,b] (P_c ⊗ |a><b| on targets)."""
    u = np.asarray(ref_gate_matrix(gate, params) if matrix is None else from_wire(matrix), dtype=complex)
    k = len(targets)
    dim = 2 ** n

    def factors(target_ops):
        ops = []
        for q in range(n):
            if q in controls:
                ops.append(KET[3])
            elif q in targets:
                ops.append(target_ops[targets.index(q)])
            else:
                ops.append(I2)
        return ops

    projector = kron_all(factors([I2] * k))  # identity when there are no controls
    total = np.eye(dim, dtype=complex) - projector
    for a in range(2 ** k):
        for b in range(2 ** k):
            if u[a, b] == 0:
                continue
            a_bits = [(a >> (k - 1 - j)) & 1 for j in range(k)]
            b_bits = [(b >> (k - 1 - j)) & 1 for j in range(k)]
            total = total + u[a, b] * kron_all(
                factors([outer(a_bits[j], b_bits[j]) for j in range(k)])
            )
    return total


def op_targets(op):
    return [op["qubit"]] + ([op["target2"]] if op.get("target2") is not None else [])


def ref_unitary_state(circuit, n):
    state = np.zeros(2 ** n, dtype=complex)
    state[0] = 1
    for op in sorted(circuit, key=lambda o: (o["column"], o["qubit"])):
        if op["gate"] in ("M", "RESET", "BARRIER"):
            raise ValueError("unitary reference only")
        state = full_matrix(op["gate"], op.get("params", []), op_targets(op),
                            op.get("controls", []), n, op.get("matrix")) @ state
    return state


# Density-matrix reference for noise tests.
def kraus_depol(p):
    return [math.sqrt(1 - 3 * p / 4) * I2, math.sqrt(p / 4) * X,
            math.sqrt(p / 4) * Y, math.sqrt(p / 4) * Z]


def kraus_amp(g):
    return [np.array([[1, 0], [0, math.sqrt(1 - g)]]), np.array([[0, math.sqrt(g)], [0, 0]])]


def kraus_phase(l):
    return [np.array([[1, 0], [0, math.sqrt(1 - l)]]), np.array([[0, 0], [0, math.sqrt(l)]])]


def apply_channel(rho, kraus, q, n):
    out = np.zeros_like(rho)
    for k in kraus:
        full = kron_all([k if j == q else I2 for j in range(n)])
        out += full @ rho @ full.conj().T
    return out


def ref_noisy_populations(circuit, n, noise):
    """
    Exact populations under the noise model, with M / RESET / conditions.
    Plain branching over (weight, rho, classical bits); no merging tricks.
    """
    rho0 = np.zeros((2 ** n, 2 ** n), dtype=complex)
    rho0[0, 0] = 1
    branches = [(1.0, rho0, (0,) * n)]
    readout = noise.get("readout", 0)

    def proj(q, o):
        return kron_all([KET[3 * o] if j == q else I2 for j in range(n)])

    for op in sorted(circuit, key=lambda o: (o["column"], o["qubit"])):
        new = []
        for w, rho, bits in branches:
            cond = op.get("condition")
            if not cond_ok(cond, bits):
                new.append((w, rho, bits))
                continue
            g, q = op["gate"], op["qubit"]
            if g == "M":
                for o in (0, 1):
                    r = proj(q, o) @ rho @ proj(q, o)
                    pr = np.real(np.trace(r))
                    if pr < 1e-14:
                        continue
                    for rec, ch in ((o, 1 - readout), (1 - o, readout)):
                        if ch > 0:
                            b = list(bits)
                            b[q] = rec
                            new.append((w * pr * ch, r / pr, tuple(b)))
                continue
            if g == "RESET":
                xq = kron_all([X if j == q else I2 for j in range(n)])
                p0, p1 = proj(q, 0), proj(q, 1)
                new.append((w, p0 @ rho @ p0 + xq @ p1 @ rho @ p1 @ xq, bits))
                continue
            u = full_matrix(g, op.get("params", []), op_targets(op), op.get("controls", []), n, op.get("matrix"))
            rho = u @ rho @ u.conj().T
            # Every unitary op gets noise, including I (an idle time step).
            touched = op_targets(op) + op.get("controls", [])
            p = noise.get("depolarizing1q", 0) if len(touched) == 1 else noise.get("depolarizing2q", 0)
            for t in touched:
                if p:
                    rho = apply_channel(rho, kraus_depol(p), t, n)
                if noise.get("amplitudeDamping", 0):
                    rho = apply_channel(rho, kraus_amp(noise["amplitudeDamping"]), t, n)
                if noise.get("phaseDamping", 0):
                    rho = apply_channel(rho, kraus_phase(noise["phaseDamping"]), t, n)
            new.append((w, rho, bits))
        branches = new
    return sum(w * np.real(np.diag(rho)) for w, rho, _ in branches)


# ------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------

def run(backend, n, circuit, shots=2000, noise=None):
    payload = {"backend": backend, "qubits": n, "shots": shots, "circuit": circuit}
    if noise is not None:
        payload["noise"] = noise
    return engine.execute(payload)


def sv(result):
    return np.array([c["re"] + 1j * c["im"] for c in result["statevector"]])


def assert_state_equal(actual, expected, label):
    # Exact (global phase included): controlled-phase conventions matter.
    err = np.max(np.abs(actual - expected))
    assert err < TOL, f"{label}: statevector mismatch (max err {err:.2e})"


def assert_probs(result, expected, label, tol=TOL):
    probs = np.array(result["probabilities"])
    err = np.max(np.abs(probs - expected))
    assert err < tol, f"{label}: probabilities mismatch (max err {err:.2e})\n{probs}\n{expected}"
    assert abs(sum(result["probabilityMap"].values()) - 1) < 1e-6
    assert sum(result["counts"].values()) == result["shots"], f"{label}: counts don't add to shots"


def op(gate, qubit, column, **extra):
    return {"id": f"{gate}-{qubit}-{column}", "gate": gate, "qubit": qubit, "column": column, **extra}


ONE_Q = ["I", "X", "Y", "Z", "H", "S", "SDG", "T", "TDG", "SX", "SXDG", "RX", "RY", "RZ", "P", "U",
         "GPHASE", "MATRIX"]
TWO_Q = ["SWAP", "RXX", "RYY", "RZZ", "ISWAP", "ECR", "MATRIX2"]
NPARAMS = {"RX": 1, "RY": 1, "RZ": 1, "P": 1, "U": 3, "RXX": 1, "RYY": 1, "RZZ": 1, "GPHASE": 1}


def random_circuit(rng, n, depth):
    circuit = []
    gates = ONE_Q + TWO_Q
    col = 0
    # Start with a layer of random rotations so controls are not all |0>.
    for q in range(n):
        circuit.append(op("U", q, col, params=list(rng.uniform(-np.pi, np.pi, 3))))
    col += 1
    for _ in range(depth):
        gate = gates[rng.integers(len(gates))]
        k = 2 if gate in TWO_Q else 1
        max_controls = min(2, n - k)
        nc = int(rng.integers(0, max_controls + 1))
        qs = list(rng.permutation(n)[: k + nc])
        entry = op(gate, int(qs[0]), col, params=list(map(float, rng.uniform(-2 * np.pi, 2 * np.pi, NPARAMS.get(gate, 0)))))
        if k == 2:
            entry["target2"] = int(qs[1])
        if nc:
            entry["controls"] = [int(x) for x in qs[k:]]
        circuit.append(add_matrix(entry, rng))
        col += 1
    return circuit


# ------------------------------------------------------------------
# Tests
# ------------------------------------------------------------------

def test_every_gate_with_controls():
    """Every unitary gate with 0, 1 and 2 controls, each checked alone."""
    rng = np.random.default_rng(7)
    n = 4
    prep = [op("U", q, 0, params=list(map(float, rng.uniform(-np.pi, np.pi, 3)))) for q in range(n)]
    for gate in ONE_Q + TWO_Q:
        for nc in (0, 1, 2):
            params = list(map(float, rng.uniform(-2 * np.pi, 2 * np.pi, NPARAMS.get(gate, 0))))
            entry = add_matrix(op(gate, 1, 1, params=params), rng)
            if gate in TWO_Q:
                entry["target2"] = 3
            entry["controls"] = [0, 2][:nc]
            circuit = prep + [entry]
            expected = ref_unitary_state(circuit, n)
            for backend in BACKENDS:
                result = run(backend, n, circuit, shots=10)
                assert_state_equal(sv(result), expected, f"{backend} {gate} controls={nc}")
                assert_probs(result, np.abs(expected) ** 2, f"{backend} {gate} controls={nc}")


def test_random_circuits():
    rng = np.random.default_rng(1234)
    for trial in range(6):
        n = 3 + trial % 2
        circuit = random_circuit(rng, n, 25)
        expected = ref_unitary_state(circuit, n)
        for backend in BACKENDS:
            result = run(backend, n, circuit, shots=100)
            assert_state_equal(sv(result), expected, f"{backend} random #{trial}")
            assert_probs(result, np.abs(expected) ** 2, f"{backend} random #{trial}")
            assert result["measurementCollapse"] is False and result["noisy"] is False


def test_toffoli_truth_table():
    for bits in range(8):
        a, b, c = (bits >> 2) & 1, (bits >> 1) & 1, bits & 1
        circuit = [op("X", q, 0) for q, v in enumerate((a, b, c)) if v]
        circuit.append(op("X", 2, 1, controls=[0, 1]))
        out = (a, b, c ^ (a & b))
        expected_index = out[0] * 4 + out[1] * 2 + out[2]
        for backend in BACKENDS:
            result = run(backend, 3, circuit, shots=50)
            probs = np.array(result["probabilities"])
            assert abs(probs[expected_index] - 1) < TOL, f"{backend} Toffoli {bits:03b}"
            assert result["counts"] == {format(expected_index, "03b"): 50}, f"{backend} Toffoli counts"


def test_cswap():
    # |1,1,0> -> |1,0,1> with control q0, swap q1<->q2
    circuit = [op("X", 0, 0), op("X", 1, 0), op("SWAP", 1, 1, target2=2, controls=[0])]
    circuit_off = [op("X", 1, 0), op("SWAP", 1, 1, target2=2, controls=[0])]
    for backend in BACKENDS:
        assert run(backend, 3, circuit)["probabilityMap"]["101"] > 1 - TOL, backend
        assert run(backend, 3, circuit_off)["probabilityMap"]["010"] > 1 - TOL, backend


def test_controlled_rz_phase():
    # H on control, X on target, CRZ(θ): |1>|1> picks up e^{+iθ/2} only on the control-1 branch.
    theta = 1.234
    circuit = [op("H", 0, 0), op("X", 1, 0), op("RZ", 1, 1, params=[theta], controls=[0])]
    s = 1 / math.sqrt(2)
    expected = np.array([0, s, 0, s * np.exp(1j * theta / 2)])
    for backend in BACKENDS:
        assert_state_equal(sv(run(backend, 2, circuit)), expected, f"{backend} CRZ")


def test_qft3():
    n = 3
    # Input |x> = |101> (5); QFT|x> = 1/√8 Σ_k e^{2πi x k / 8}|k>, then reverse qubit order.
    circuit = [op("X", 0, 0), op("X", 2, 0)]
    col = 1
    for j in range(n):
        circuit.append(op("H", j, col)); col += 1
        for k in range(j + 1, n):
            circuit.append(op("P", j, col, params=[np.pi / 2 ** (k - j)], controls=[k])); col += 1
    circuit.append(op("SWAP", 0, col, target2=2))
    x = 5
    expected = np.array([np.exp(2j * np.pi * x * k / 8) for k in range(8)]) / math.sqrt(8)
    for backend in BACKENDS:
        assert_state_equal(sv(run(backend, n, circuit)), expected, f"{backend} QFT")


def teleport_circuit(theta, phi):
    return [
        op("RY", 0, 0, params=[theta]),
        op("RZ", 0, 1, params=[phi]),
        op("H", 1, 0),
        op("X", 2, 1, controls=[1]),
        op("X", 1, 2, controls=[0]),
        op("H", 0, 3),
        op("M", 0, 4),
        op("M", 1, 4),
        op("X", 2, 5, condition={"qubit": 1, "value": 1}),
        op("Z", 2, 6, condition={"qubit": 0, "value": 1}),
    ]


def test_teleportation():
    theta, phi = 1.1, 0.7
    psi = ref_gate_matrix("RZ", [phi]) @ ref_gate_matrix("RY", [theta]) @ np.array([1, 0])
    expected_probs = np.kron(np.full(4, 0.25), np.abs(psi) ** 2)
    for backend in BACKENDS:
        for _ in range(3):  # several random trajectories
            result = run(backend, 3, teleport_circuit(theta, phi))
            assert result["measurementCollapse"] is True
            assert_probs(result, expected_probs, f"{backend} teleport")
            state = sv(result).reshape(4, 2)
            branch = [row for row in state if np.linalg.norm(row) > 0.5]
            assert len(branch) == 1, f"{backend} teleport: q0,q1 not collapsed"
            bob = branch[0]
            fidelity = abs(np.vdot(psi, bob)) ** 2
            assert fidelity > 1 - TOL, f"{backend} teleport fidelity {fidelity}"


def test_condition_not_met_and_reset():
    for backend in BACKENDS:
        # Condition on an unmeasured bit (0): value=1 never fires, value=0 always does.
        result = run(backend, 2, [op("X", 0, 0, condition={"qubit": 1, "value": 1}),
                                  op("X", 1, 0, condition={"qubit": 0, "value": 0})])
        assert result["probabilityMap"]["01"] > 1 - TOL, backend

        # RESET after H: qubit back in |0>, state pure |0>; entangled partner keeps its mixture.
        result = run(backend, 2, [op("H", 0, 0), op("X", 1, 1, controls=[0]), op("RESET", 0, 2), op("H", 0, 3)])
        assert_probs(result, np.full(4, 0.25), f"{backend} reset")
        assert result["measurementCollapse"] is True

        result = run(backend, 1, [op("X", 0, 0), op("RESET", 0, 1)])
        assert_state_equal(sv(result), np.array([1, 0]), f"{backend} reset X")

        # Measure then conditional RESET: always ends in |0>.
        result = run(backend, 1, [op("H", 0, 0), op("M", 0, 1), op("RESET", 0, 2, condition={"qubit": 0, "value": 1})])
        assert_probs(result, np.array([1, 0]), f"{backend} conditional reset")


def test_legacy_payloads():
    circuit = [
        {"id": "a", "gate": "H", "qubit": 0, "column": 0},
        {"id": "b", "gate": "CNOT", "qubit": 1, "column": 1, "controlQubit": 0},
        {"id": "c", "gate": "X", "qubit": 2, "column": 2},
        {"id": "d", "gate": "CZ", "qubit": 2, "column": 3, "controlQubit": 0},
        {"id": "e", "gate": "SWAP", "qubit": 2, "column": 4, "controlQubit": 1},
    ]
    modern = [
        op("H", 0, 0), op("X", 1, 1, controls=[0]), op("X", 2, 2),
        op("Z", 2, 3, controls=[0]), op("SWAP", 2, 4, target2=1),
    ]
    expected = ref_unitary_state(modern, 3)
    for backend in BACKENDS:
        assert_state_equal(sv(run(backend, 3, circuit)), expected, f"{backend} legacy")


def test_bit_order():
    for backend in BACKENDS:
        result = run(backend, 3, [op("X", 0, 0)], shots=20)
        assert result["probabilityMap"]["100"] > 1 - TOL, backend
        assert result["counts"] == {"100": 20}, backend
    result = run("qiskit-aer", 3, [op("X", 0, 0)], shots=20, noise={"readout": 0.0, "amplitudeDamping": 0.0, "depolarizing1q": 1e-9})
    assert result["noisy"] and result["probabilityMap"]["100"] > 1 - 1e-6
    assert result["counts"].get("100", 0) >= 19


def test_noise_depolarizing():
    p = 0.2
    # One H: populations stay 1/2 (depolarizing keeps the diagonal of |+><+|).
    result = run("qiskit-aer", 1, [op("H", 0, 0)], noise={"depolarizing1q": p})
    assert result["statevector"] is None and result["noisy"] is True
    assert result["approximateProbabilities"] is False
    assert_probs(result, np.array([0.5, 0.5]), "depol H")
    # H, H: |0> -> ρ=(1-p)|+><+| + pI/2 -> second H -> P(1) = p/2 (+ second channel keeps it) ...
    circuit = [op("H", 0, 0), op("H", 0, 1)]
    assert_probs(run("qiskit-aer", 1, circuit, noise={"depolarizing1q": p}),
                 ref_noisy_populations(circuit, 1, {"depolarizing1q": p}), "depol HH")
    # X: P(1) = 1 - p/2
    assert_probs(run("qiskit-aer", 1, [op("X", 0, 0)], noise={"depolarizing1q": p}),
                 np.array([p / 2, 1 - p / 2]), "depol X")


def test_noise_amplitude_damping():
    for gamma in (0.1, 0.35):
        result = run("qiskit-aer", 1, [op("X", 0, 0)], noise={"amplitudeDamping": gamma})
        assert_probs(result, np.array([gamma, 1 - gamma]), f"amp damping {gamma}")


def test_noise_full_model_vs_reference():
    noise = {"depolarizing1q": 0.03, "depolarizing2q": 0.08, "amplitudeDamping": 0.05,
             "phaseDamping": 0.07, "readout": 0.0}
    rng = np.random.default_rng(99)
    circuit = random_circuit(rng, 3, 15) + [op("I", 0, 100)]
    result = run("qiskit-aer", 3, circuit, noise=noise)
    assert result["approximateProbabilities"] is False
    assert_probs(result, ref_noisy_populations(circuit, 3, noise), "full noise model")


def test_noise_identity_idle():
    # I is an idle step: amplitude damping on X then k idles -> P(1) = (1-γ)^(k+1).
    gamma, k = 0.1, 5
    circuit = [op("X", 0, 0)] + [op("I", 0, c) for c in range(1, k + 1)]
    result = run("qiskit-aer", 1, circuit, noise={"amplitudeDamping": gamma})
    assert_probs(result, np.array([1 - (1 - gamma) ** (k + 1), (1 - gamma) ** (k + 1)]), "idle T1")
    # Ramsey / T2: H, k idles, H with phase damping. Coherence decays by
    # sqrt(1-λ) per noisy op (k idles + first H), so P(1) = (1 - (1-λ)^((k+1)/2)) / 2.
    lam = 0.2
    circuit = [op("H", 0, 0)] + [op("I", 0, c) for c in range(1, k + 1)] + [op("H", 0, k + 1)]
    result = run("qiskit-aer", 1, circuit, noise={"phaseDamping": lam})
    p1 = (1 - (1 - lam) ** ((k + 1) / 2)) / 2
    assert_probs(result, np.array([1 - p1, p1]), "Ramsey T2")
    assert_probs(result, ref_noisy_populations(circuit, 1, {"phaseDamping": lam}), "Ramsey vs reference")
    # Controlled I touches 2 qubits -> depolarizing2q on both.
    circuit = [op("X", 0, 0), op("X", 1, 0), op("I", 1, 1, controls=[0])]
    noise = {"depolarizing1q": 0.0, "depolarizing2q": 0.3}
    assert_probs(run("qiskit-aer", 2, circuit, noise=noise),
                 ref_noisy_populations(circuit, 2, noise), "controlled idle")


def test_noise_readout():
    shots = 20000
    result = run("qiskit-aer", 1, [op("X", 0, 0), op("M", 0, 1)], shots=shots, noise={"readout": 0.1})
    # Readout error must not change the populations.
    assert_probs(result, np.array([0, 1]), "readout probs")
    assert result["approximateProbabilities"] is False  # the M is final
    flipped = result["counts"].get("0", 0) / shots
    assert abs(flipped - 0.1) < 0.015, f"readout flipped fraction {flipped}"


def test_noise_dynamic_circuit():
    # Teleportation with weak noise: approximate probabilities, Bob ≈ input.
    theta, phi = 1.1, 0.7
    psi = ref_gate_matrix("RZ", [phi]) @ ref_gate_matrix("RY", [theta]) @ np.array([1, 0])
    result = run("qiskit-aer", 3, teleport_circuit(theta, phi), shots=4000,
                 noise={"depolarizing1q": 0.001, "depolarizing2q": 0.001, "readout": 0.0})
    assert result["approximateProbabilities"] is True and result["measurementCollapse"] is True
    probs = np.array(result["probabilities"]).reshape(4, 2)
    bob = probs.sum(axis=0)
    assert np.max(np.abs(bob - np.abs(psi) ** 2)) < 0.03, bob
    # RESET alone is exact on the density-matrix simulator.
    result = run("qiskit-aer", 2, [op("H", 0, 0), op("X", 1, 1, controls=[0]), op("RESET", 0, 2)],
                 noise={"depolarizing2q": 0.1})
    assert result["approximateProbabilities"] is False
    assert abs(sum(result["probabilities"]) - 1) < 1e-9


def test_readout_feeds_conditions():
    # A flipped mid-circuit bit drives the condition: X q0, M q0, X q1 if bit0==1.
    circuit = [op("X", 0, 0), op("M", 0, 1), op("X", 1, 2, condition={"qubit": 0, "value": 1})]
    result = run("qiskit-aer", 2, circuit, shots=20000, noise={"readout": 0.2})
    probs = result["probabilityMap"]
    assert result["approximateProbabilities"] is True
    assert abs(probs["11"] - 0.8) < 0.02 and abs(probs["10"] - 0.2) < 0.02, probs
    # Branch driver with readout error is exact.
    exact = engine.simulate_with_measurements(
        engine.normalize_circuit(circuit, 2), 2, 100,
        lambda state, ops: engine.evolve_cirq(state, ops, 2), "cirq", readout=0.2,
    )
    assert abs(exact["probabilityMap"]["11"] - 0.8) < 1e-9 and abs(exact["probabilityMap"]["10"] - 0.2) < 1e-9


DENSITY_BACKENDS = ["cirq", "pennylane"]


def assert_noisy_exact(result, expected, label, tol=1e-8):
    assert result["statevector"] is None, label
    assert result["noisy"] is True and result["approximateProbabilities"] is False, label
    assert_probs(result, expected, label, tol=tol)


def test_density_noise_static():
    noise = {"depolarizing1q": 0.03, "depolarizing2q": 0.08, "amplitudeDamping": 0.05,
             "phaseDamping": 0.07, "readout": 0.0}
    rng = np.random.default_rng(321)
    for trial in range(3):
        n = 3 if trial < 2 else 4
        circuit = random_circuit(rng, n, 15) + [op("I", 0, 100), op("I", 1, 101, controls=[2])]
        expected = ref_noisy_populations(circuit, n, noise)
        for backend in DENSITY_BACKENDS:
            result = run(backend, n, circuit, noise=noise)
            assert_noisy_exact(result, expected, f"{backend} static noise #{trial}")
            assert result["measurementCollapse"] is False
    for backend in DENSITY_BACKENDS:
        p, gamma = 0.2, 0.3
        assert_noisy_exact(run(backend, 1, [op("X", 0, 0)], noise={"depolarizing1q": p}),
                           np.array([p / 2, 1 - p / 2]), f"{backend} depol X")
        assert_noisy_exact(run(backend, 1, [op("X", 0, 0)], noise={"amplitudeDamping": gamma}),
                           np.array([gamma, 1 - gamma]), f"{backend} amp damping")
        # Ramsey / T2 with idles, same closed form as the Aer test.
        lam, k = 0.2, 5
        ramsey = [op("H", 0, 0)] + [op("I", 0, c) for c in range(1, k + 1)] + [op("H", 0, k + 1)]
        p1 = (1 - (1 - lam) ** ((k + 1) / 2)) / 2
        assert_noisy_exact(run(backend, 1, ramsey, noise={"phaseDamping": lam}),
                           np.array([1 - p1, p1]), f"{backend} Ramsey")
        # Bit order under noise.
        result = run(backend, 3, [op("X", 0, 0)], shots=50, noise={"depolarizing1q": 1e-9})
        assert result["probabilityMap"]["100"] > 1 - 1e-6 and result["counts"] == {"100": 50}, backend


def test_density_noise_dynamic():
    noise = {"depolarizing1q": 0.02, "depolarizing2q": 0.05, "amplitudeDamping": 0.03,
             "phaseDamping": 0.04, "readout": 0.07}
    cases = {
        "teleport": (3, teleport_circuit(1.1, 0.7)),
        "reset": (2, [op("H", 0, 0), op("X", 1, 1, controls=[0]), op("RESET", 0, 2), op("H", 0, 3)]),
        "conditional reset": (1, [op("H", 0, 0), op("M", 0, 1),
                                  op("RESET", 0, 2, condition={"qubit": 0, "value": 1})]),
        "unread mid M": (2, [op("H", 0, 0), op("M", 0, 1), op("H", 0, 2), op("X", 1, 3, controls=[0])]),
        "re-measured bit": (2, [op("H", 0, 0), op("M", 0, 1), op("X", 1, 2, condition={"qubit": 0, "value": 1}),
                                op("H", 0, 3), op("M", 0, 4), op("Z", 1, 5, condition={"qubit": 0, "value": 0}),
                                op("H", 1, 6)]),
        "unmeasured condition": (2, [op("X", 0, 0, condition={"qubit": 1, "value": 0}), op("H", 1, 1)]),
        "conditional M": (2, [op("H", 0, 0), op("M", 0, 1), op("H", 1, 1),
                              op("M", 1, 2, condition={"qubit": 0, "value": 1}),
                              op("X", 0, 3, condition={"qubit": 1, "value": 1})]),
    }
    for label, (n, circuit) in cases.items():
        expected = ref_noisy_populations(circuit, n, noise)
        for backend in DENSITY_BACKENDS:
            result = run(backend, n, circuit, noise=noise)
            assert_noisy_exact(result, expected, f"{backend} {label}")
            assert result["measurementCollapse"] is True


def test_density_noise_readout():
    shots = 20000
    for backend in DENSITY_BACKENDS:
        result = run(backend, 1, [op("X", 0, 0), op("M", 0, 1)], shots=shots, noise={"readout": 0.1})
        assert_noisy_exact(result, np.array([0, 1]), f"{backend} readout probs")
        flipped = result["counts"].get("0", 0) / shots
        assert abs(flipped - 0.1) < 0.015, f"{backend} readout flipped fraction {flipped}"
        # Each bit flips independently in the final readout (2 qubits in |11>).
        result = run(backend, 2, [op("X", 0, 0), op("X", 1, 0)], shots=shots, noise={"readout": 0.2})
        frac = {k: v / shots for k, v in result["counts"].items()}
        assert abs(frac.get("11", 0) - 0.64) < 0.02 and abs(frac.get("00", 0) - 0.04) < 0.01, frac
        # A flipped mid-circuit bit drives the condition, exactly.
        circuit = [op("X", 0, 0), op("M", 0, 1), op("X", 1, 2, condition={"qubit": 0, "value": 1})]
        result = run(backend, 2, circuit, noise={"readout": 0.2})
        assert_noisy_exact(result, np.array([0, 0, 0.2, 0.8]), f"{backend} readout feeds condition")


def test_density_noise_limits():
    noise = {"depolarizing1q": 0.01}
    big = [op("H", q % 12, c) for c, q in enumerate(range(60))]
    for backend in DENSITY_BACKENDS:
        expect_error({"backend": backend, "qubits": 12, "shots": 10, "circuit": big, "noise": noise},
                     "too large for")
    big11 = [op("H", q % 11, c) for c, q in enumerate(range(60))]
    expect_error({"backend": "pennylane", "qubits": 11, "shots": 10, "circuit": big11, "noise": noise},
                 "Qiskit Aer")
    # Within budget: 8 qubits with feed-forward.
    circuit = [op("H", q, 0) for q in range(8)] + [op("X", q + 1, 1 + q, controls=[q]) for q in range(7)]
    circuit += [op("M", 0, 20), op("X", 1, 21, condition={"qubit": 0, "value": 1})]
    for backend in DENSITY_BACKENDS:
        result = run(backend, 8, circuit, noise={"depolarizing2q": 0.01, "readout": 0.01})
        assert result["noisy"] and abs(sum(result["probabilities"]) - 1) < 1e-9


def test_new_gates_target_order():
    """Two-target gates with target2 < qubit (bit order of MATRIX2 / ECR)."""
    rng = np.random.default_rng(11)
    n = 3
    prep = [op("U", q, 0, params=list(map(float, rng.uniform(-np.pi, np.pi, 3)))) for q in range(n)]
    for gate in ("ISWAP", "ECR", "MATRIX2"):
        for controls in ([], [1]):
            entry = add_matrix(op(gate, 2, 1, target2=0, controls=controls), rng)
            circuit = prep + [entry]
            expected = ref_unitary_state(circuit, n)
            for backend in BACKENDS:
                assert_state_equal(sv(run(backend, n, circuit)), expected, f"{backend} {gate} reversed {controls}")


def test_ecr_matches_qiskit():
    from qiskit import QuantumCircuit
    from qiskit.quantum_info import Operator

    def ours(qiskit_matrix):
        # Qiskit is little-endian; reorder to qubit 0 = MSB.
        return qiskit_matrix.reshape(2, 2, 2, 2).transpose(1, 0, 3, 2).reshape(4, 4)

    qc = QuantumCircuit(2)
    qc.ecr(0, 1)
    qiskit_ecr = ours(Operator(qc).data)
    assert np.max(np.abs(qiskit_ecr - ref_gate_matrix("ECR", []))) < 1e-12
    assert np.max(np.abs(qiskit_ecr - engine.unitary_matrix("ECR", []))) < 1e-12
    # Engine ECR(qubit=1, target2=0) on every backend equals Qiskit's qc.ecr(1, 0).
    rng = np.random.default_rng(3)
    prep = [op("U", q, 0, params=list(map(float, rng.uniform(-np.pi, np.pi, 3)))) for q in range(2)]
    ref = QuantumCircuit(2)
    for entry in prep:
        ref.u(*entry["params"], entry["qubit"])
    ref.ecr(1, 0)
    from qiskit.quantum_info import Statevector
    expected = engine.reverse_statevector_qubit_order(Statevector.from_instruction(ref).data, 2)
    for backend in BACKENDS:
        assert_state_equal(sv(run(backend, 2, prep + [op("ECR", 1, 1, target2=0)])), expected, f"{backend} ECR vs qiskit")


def test_matrix_validation():
    base = {"backend": "cirq", "qubits": 2, "shots": 10}
    bad = [[1, 0], [1, 0], [0, 0], [1, 0]]  # not unitary
    expect_error({**base, "circuit": [op("MATRIX", 0, 0, matrix=bad)]}, "not unitary")
    expect_error({**base, "circuit": [op("MATRIX", 0, 0)]}, "2x2 matrix")
    expect_error({**base, "circuit": [op("MATRIX", 0, 0, matrix=to_wire(np.eye(4)))]}, "2x2 matrix")
    expect_error({**base, "circuit": [op("MATRIX2", 0, 0, target2=1, matrix=to_wire(np.eye(2)))]}, "4x4 matrix")
    expect_error({**base, "circuit": [op("MATRIX", 0, 0, matrix=[[1, 0], [0, 0], [0, 0], [1]])]}, "[re, im]")
    expect_error({**base, "circuit": [op("MATRIX", 0, 0, matrix=[[1, 0], [0, 0], [0, 0], [float("nan"), 0]])]}, "[re, im]")
    expect_error({**base, "circuit": [op("MATRIX", 0, 0, matrix=to_wire(2 * np.eye(2)))]}, "not unitary")
    expect_error({**base, "circuit": [op("H", 0, 0, matrix=to_wire(np.eye(2)))]}, "only MATRIX")
    expect_error({**base, "circuit": [op("ECR", 0, 0)]}, "target2")
    expect_error({**base, "circuit": [op("GPHASE", 0, 0)]}, "parameter")
    # Within tolerance (1e-7 off) is accepted and snapped to unitary.
    almost = np.eye(2, dtype=complex) * (1 + 1e-7)
    result = engine.execute({**base, "circuit": [op("MATRIX", 0, 0, matrix=to_wire(almost))]})
    assert abs(sum(result["probabilities"]) - 1) < 1e-12


def test_controlled_gphase():
    # Controlled GPHASE(θ) = P(θ) on the control (relative phase), exactly.
    theta = 0.9
    circuit = [op("H", 0, 0), op("X", 1, 0), op("GPHASE", 1, 1, params=[theta], controls=[0])]
    s = 1 / math.sqrt(2)
    expected = np.array([0, s, 0, s * np.exp(1j * theta)])
    for backend in BACKENDS:
        assert_state_equal(sv(run(backend, 2, circuit)), expected, f"{backend} controlled GPHASE")
    # Uncontrolled GPHASE multiplies the whole state.
    for backend in BACKENDS:
        assert_state_equal(sv(run(backend, 1, [op("GPHASE", 0, 0, params=[theta])])),
                           np.array([np.exp(1j * theta), 0]), f"{backend} GPHASE")


def teleport_multibit(theta, phi):
    corrections = [
        op("X", 2, 5, condition={"qubits": [0, 1], "value": 1}),
        op("X", 2, 6, condition={"qubits": [0, 1], "value": 3}),
        op("Z", 2, 7, condition={"qubits": [0, 1], "value": 2}),
        op("Z", 2, 8, condition={"qubits": [1, 0], "value": 3}),
    ]
    return teleport_circuit(theta, phi)[:8] + corrections


def test_multibit_conditions():
    theta, phi = 1.1, 0.7
    psi = ref_gate_matrix("RZ", [phi]) @ ref_gate_matrix("RY", [theta]) @ np.array([1, 0])
    expected_probs = np.kron(np.full(4, 0.25), np.abs(psi) ** 2)
    circuit = teleport_multibit(theta, phi)
    assert np.max(np.abs(ref_noisy_populations(circuit, 3, {}) - expected_probs)) < 1e-12
    for backend in BACKENDS:
        for _ in range(3):
            result = run(backend, 3, circuit)
            assert_probs(result, expected_probs, f"{backend} multibit teleport")
            bob = [row for row in sv(result).reshape(4, 2) if np.linalg.norm(row) > 0.5][0]
            assert abs(np.vdot(psi, bob)) ** 2 > 1 - TOL, f"{backend} multibit teleport fidelity"
    # Bit order: first listed qubit is the most significant bit. Bits = (1, 0, 0).
    prefix = [op("X", 0, 0), op("M", 0, 1)]
    for backend in BACKENDS:
        hit = run(backend, 3, prefix + [op("X", 2, 2, condition={"qubits": [0, 1], "value": 2})])
        miss = run(backend, 3, prefix + [op("X", 2, 2, condition={"qubits": [1, 0], "value": 2})])
        assert hit["probabilityMap"]["101"] > 1 - TOL, backend
        assert miss["probabilityMap"]["100"] > 1 - TOL, backend
    # Noisy Aer: same circuits through if_test with a classical expression.
    hit = run("qiskit-aer", 3, prefix + [op("X", 2, 2, condition={"qubits": [0, 1], "value": 2})],
              noise={"depolarizing1q": 1e-9})
    miss = run("qiskit-aer", 3, prefix + [op("X", 2, 2, condition={"qubits": [1, 0], "value": 2})],
               noise={"depolarizing1q": 1e-9})
    assert hit["probabilityMap"]["101"] > 1 - 1e-6 and miss["probabilityMap"]["100"] > 1 - 1e-6


def test_multibit_conditions_noisy():
    noise = {"depolarizing1q": 0.02, "depolarizing2q": 0.05, "amplitudeDamping": 0.03,
             "phaseDamping": 0.04, "readout": 0.07}
    circuit = teleport_multibit(1.1, 0.7)
    expected = ref_noisy_populations(circuit, 3, noise)
    for backend in DENSITY_BACKENDS:
        assert_noisy_exact(run(backend, 3, circuit, noise=noise), expected, f"{backend} noisy multibit teleport")
    result = run("qiskit-aer", 3, circuit, shots=20000, noise=noise)
    assert result["approximateProbabilities"] is True
    assert np.max(np.abs(np.array(result["probabilities"]) - expected)) < 0.02, "aer noisy multibit teleport"
    # Readout feeding a 2-bit condition: X both, M both, X q2 if bits == 11.
    # P(q2 = 1) = 0.9 * 0.9 = 0.81.
    circuit = [op("X", 0, 0), op("X", 1, 0), op("M", 0, 1), op("M", 1, 1),
               op("X", 2, 2, condition={"qubits": [0, 1], "value": 3})]
    expected = ref_noisy_populations(circuit, 3, {"readout": 0.1})
    assert abs(expected[7] - 0.81) < 1e-12
    for backend in DENSITY_BACKENDS:
        assert_noisy_exact(run(backend, 3, circuit, noise={"readout": 0.1}), expected, f"{backend} readout 2-bit")
    result = run("qiskit-aer", 3, circuit, shots=20000, noise={"readout": 0.1})
    assert abs(result["probabilityMap"]["111"] - 0.81) < 0.02, result["probabilityMap"]
    # New gates under noise follow the touched-qubit rule.
    rng = np.random.default_rng(8)
    circuit = [op("H", 0, 0), op("H", 1, 0), op("H", 2, 0),
               add_matrix(op("MATRIX2", 0, 1, target2=2, controls=[1]), rng),
               op("ECR", 1, 2, target2=0), op("ISWAP", 2, 3, target2=1),
               add_matrix(op("MATRIX", 0, 4), rng), op("GPHASE", 1, 4, params=[0.4])]
    noise = {"depolarizing1q": 0.03, "depolarizing2q": 0.06, "amplitudeDamping": 0.02, "phaseDamping": 0.05}
    expected = ref_noisy_populations(circuit, 3, noise)
    for backend in DENSITY_BACKENDS:
        assert_noisy_exact(run(backend, 3, circuit, noise=noise), expected, f"{backend} noisy new gates")
    result = run("qiskit-aer", 3, circuit, noise=noise)
    assert result["approximateProbabilities"] is False
    assert_probs(result, expected, "aer noisy new gates")


def test_multibit_condition_validation():
    base = {"backend": "cirq", "qubits": 3, "shots": 10}
    def c(cond):
        return {**base, "circuit": [op("X", 0, 0, condition=cond)]}
    expect_error(c({"qubits": [0, 0], "value": 1}), "different")
    expect_error(c({"qubits": [0, 3], "value": 1}), "condition.qubits entry")
    expect_error(c({"qubits": [], "value": 0}), "1 to 12")
    expect_error(c({"qubits": list(range(13)), "value": 0}), "1 to 12")
    expect_error(c({"qubits": [0, 1], "value": 4}), "0 to 3")
    expect_error(c({"qubits": [0, 1], "value": -1}), "0 to 3")
    expect_error(c({"qubits": [0, 1], "value": True}), "0 to 3")
    expect_error(c({"qubits": 1, "value": 1}), "1 to 12")
    expect_error(c({"qubit": 0, "qubits": [1], "value": 1}), "not both")
    expect_error({**c({"qubits": [0, 1], "value": 1}), "backend": "qbraid"}, "condition")


def test_qbraid_qasm_export():
    from qiskit.quantum_info import Statevector
    from qiskit import QuantumCircuit

    rng = np.random.default_rng(5)
    n = 4
    circuit = []
    col = 0
    for gate in ONE_Q + TWO_Q:
        for nc in (0, 1, 2):
            entry = add_matrix(op(gate, 0, col, params=list(map(float, rng.uniform(-3, 3, NPARAMS.get(gate, 0))))), rng)
            if gate in TWO_Q:
                entry["target2"] = 1
            entry["controls"] = [2, 3][:nc]
            circuit.append(entry)
            col += 1
    circuit.append(op("BARRIER", 0, col))
    circuit.append(op("M", 0, col + 1))
    normalized = engine.normalize_circuit(circuit, n)
    qasm = engine.circuit_to_qasm3(normalized, n)
    assert qasm.startswith("OPENQASM 3.0;") and "c[3] = measure q[3];" in qasm
    for line in qasm.splitlines():
        word = line.strip().split(" ")[0].split("(")[0]
        assert word in ("OPENQASM", "include", "bit[4]", "qubit[4]", "rz", "sx", "x", "cx", "c[0]", "c[1]", "c[2]", "c[3]", ""), line
    # The transpiled circuit is the same unitary (up to global phase).
    compiled = engine.build_qbraid_circuit(normalized, n, measure=False)
    state = engine.reverse_statevector_qubit_order(Statevector.from_instruction(compiled).data, n)
    expected = ref_unitary_state([c for c in circuit if c["gate"] not in ("M", "BARRIER")], n)
    overlap = abs(np.vdot(expected, state))
    assert overlap > 1 - 1e-6, f"qBraid transpiled overlap {overlap}"


def expect_error(payload, fragment):
    try:
        engine.execute(payload)
    except EngineInputError as error:
        assert fragment.lower() in error.message.lower(), f"expected '{fragment}' in '{error.message}'"
        return
    raise AssertionError(f"no error for {payload}")


def test_validation():
    base = {"backend": "cirq", "qubits": 3, "shots": 100}

    def p(circuit, **extra):
        return {**base, "circuit": circuit, **extra}

    expect_error(p([op("FOO", 0, 0)]), "unsupported gate")
    expect_error(p([op("X", 3, 0)]), "qubit")
    expect_error(p([op("X", -1, 0)]), "qubit")
    expect_error(p([op("X", True, 0)]), "qubit")
    expect_error(p([op("X", 1.0, 0)]), "qubit")
    expect_error(p([op("X", 0, 0, controls=[0])]), "same qubit")
    expect_error(p([op("X", 0, 0, controls=[1, 1])]), "same qubit")
    expect_error(p([op("X", 0, 0, controls=[5])]), "controls")
    expect_error(p([op("SWAP", 0, 0)]), "target2")
    expect_error(p([op("SWAP", 0, 0, target2=0)]), "same qubit")
    expect_error(p([op("SWAP", 0, 0, target2=7)]), "target2")
    expect_error(p([op("H", 0, 0, target2=1)]), "target2")
    expect_error(p([op("RX", 0, 0)]), "parameter")
    expect_error(p([op("U", 0, 0, params=[1, 2])]), "parameter")
    expect_error(p([op("H", 0, 0, params=[1])]), "parameter")
    expect_error(p([op("RX", 0, 0, params=[float("nan")])]), "finite")
    expect_error(p([op("RX", 0, 0, params=[float("inf")])]), "finite")
    expect_error(p([op("RX", 0, 0, params=["1"])]), "finite")
    expect_error(p([op("X", 0, 0, condition={"qubit": 0, "value": 2})]), "condition.value")
    expect_error(p([op("X", 0, 0, condition={"qubit": 9, "value": 1})]), "condition.qubit")
    expect_error(p([op("M", 0, 0, controls=[1])]), "controls")
    expect_error(p([op("RESET", 0, 0, controls=[1])]), "controls")
    expect_error(p([{"id": "x", "gate": "CNOT", "qubit": 0, "column": 0}]), "controlQubit")
    expect_error(p([{"id": "x", "gate": "CNOT", "qubit": 0, "column": 0, "controlQubit": 0}]), "same qubit")
    expect_error(p([op("X", 0, 0)] * 5001), "5000")
    expect_error(p("nope"), "array")
    expect_error({**base, "qubits": 13, "circuit": []}, "between 1 and 12")
    expect_error({**base, "qubits": 0, "circuit": []}, "between 1 and 12")
    expect_error({**base, "shots": 100001, "circuit": []}, "between 1 and 100000")
    expect_error({**base, "backend": "nope", "circuit": []}, "unsupported backend")
    qbraid_noise = "qBraid's cloud simulator can't model noise. Use the QuantumLearn Simulator, Qiskit Aer, Cirq or PennyLane."
    expect_error({**p([]), "backend": "qbraid", "noise": {"readout": 0.1}}, qbraid_noise)
    expect_error({**p([]), "backend": "qbraid", "noise": {"readout": 0}}, qbraid_noise)
    expect_error(p([], noise={"readout": 1.5}), "between 0 and 1")
    expect_error({**p([]), "backend": "qiskit-aer", "noise": {"readout": 1.5}}, "between 0 and 1")
    expect_error({**p([]), "backend": "qiskit-aer", "noise": {"readout": -0.1}}, "between 0 and 1")
    expect_error({**p([]), "backend": "qiskit-aer", "noise": {"readout": float("nan")}}, "between 0 and 1")
    expect_error({**p([]), "backend": "qiskit-aer", "noise": {"bogus": 0.1}}, "unknown noise")
    expect_error({**p([op("H", 0, 0), op("RESET", 0, 1)]), "backend": "qbraid"}, "RESET")
    expect_error({**p([op("H", 0, 0), op("X", 1, 1, condition={"qubit": 0, "value": 1})]), "backend": "qbraid"}, "condition")
    expect_error({**p([op("H", 0, 0), op("M", 0, 1), op("X", 0, 2)]), "backend": "qbraid"}, "mid-circuit")
    expect_error({**p([op("M", 0, 1), op("X", 1, 2, controls=[0])]), "backend": "qbraid"}, "mid-circuit")
    # 5000 operations are allowed.
    result = engine.execute(p([op("I", 0, c) for c in range(5000)]))
    assert result["probabilityMap"]["000"] > 1 - TOL


def test_branch_limit():
    # 11 measured qubits in superposition with distinct states -> 2048 branches.
    n = 11
    circuit = [op("H", q, 0) for q in range(n)] + [op("M", q, 1) for q in range(n)]
    expect_error({"backend": "cirq", "qubits": n, "shots": 10, "circuit": circuit}, "too many")


# ------------------------------------------------------------------
# Script runner
# ------------------------------------------------------------------

if __name__ == "__main__":
    tests = [(name, fn) for name, fn in list(globals().items()) if name.startswith("test_") and callable(fn)]
    passed = failed = 0
    for name, fn in tests:
        try:
            fn()
        except Exception:
            failed += 1
            print(f"FAIL {name}")
            traceback.print_exc()
        else:
            passed += 1
            print(f"ok   {name}")
    print(f"\n{passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)

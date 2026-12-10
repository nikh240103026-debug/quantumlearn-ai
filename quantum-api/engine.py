import json
import os
import sys
import traceback
from collections import Counter
from pathlib import Path
from typing import NoReturn

from dotenv import load_dotenv

# Load environment variables from both the project root and quantum-api directory.
BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent

load_dotenv(PROJECT_ROOT / ".env.local", override=False)
load_dotenv(PROJECT_ROOT / ".env", override=False)
load_dotenv(BASE_DIR / ".env.local", override=False)
load_dotenv(BASE_DIR / ".env", override=False)


QBRAID_API_KEY = os.getenv("QBRAID_API_KEY", "").strip()
QUANTUM_API_KEY = os.getenv("QUANTUM_API_KEY", "").strip()

_SERVICE_DIR = Path(__file__).resolve().parent
_PROJECT_DIR = _SERVICE_DIR.parent

# Load the project environment first.
load_dotenv(
    _PROJECT_DIR / ".env",
    override=False,
)

# .env.local contains the main project credentials.
load_dotenv(
    _PROJECT_DIR / ".env.local",
    override=True,
)

# Load service-specific variables without replacing
# the project's main credentials.
load_dotenv(
    _SERVICE_DIR / ".env",
    override=False,
)

from qbraid.runtime import QbraidProvider


def get_qbraid_device():
    if not QBRAID_API_KEY:
        raise RuntimeError(
            "QBRAID_API_KEY is not configured. "
            "Add it to the project's .env.local file."
        )

    provider = QbraidProvider(QBRAID_API_KEY)

    return provider.get_device(
        "qbraid:qbraid:sim:qir-sv"
    )

import numpy as np

SUPPORTED_BACKENDS = [
    "local",
    "qiskit-aer",
    "pennylane",
    "cirq",
    "qbraid",
]

QBRAID_DEVICE_ID = "qbraid:qbraid:sim:qir-sv"


# ============================================================
# ERROR HANDLING
# ============================================================

class EngineInputError(Exception):
    """Invalid execution request. Safe to show to the user."""

    def __init__(self, message, code=400):
        super().__init__(message)
        self.message = message
        self.code = code


def fail(message, code=400) -> NoReturn:
    # Raise instead of sys.exit(): this module is imported by the
    # FastAPI server, where SystemExit bypasses `except Exception`
    # handlers and can take down the worker.
    raise EngineInputError(
        message,
        code,
    )


# ============================================================
# RESULT HELPERS
# ============================================================

def clean_complex(value):
    return {
        "re": float(np.real(value)),
        "im": float(np.imag(value)),
    }


def normalize_probabilities(probabilities):
    return [
        float(max(0.0, probability))
        for probability in probabilities
    ]


def state_to_result(state, qubits):
    state = np.asarray(
        state,
        dtype=complex,
    )

    probabilities = np.abs(state) ** 2

    total = float(
        np.sum(probabilities)
    )

    if total > 0:
        probabilities = (
            probabilities / total
        )

    statevector = [
        clean_complex(value)
        for value in state
    ]

    probability_map = {}

    for index, probability in enumerate(
        probabilities
    ):
        probability_map[
            format(
                index,
                f"0{qubits}b",
            )
        ] = float(probability)

    return {
        "statevector": statevector,
        "probabilities": normalize_probabilities(
            probabilities
        ),
        "probabilityMap": probability_map,
    }


def counts_to_probabilities(
    counts,
    qubits,
    shots,
):
    probabilities = [
        0.0
        for _ in range(2 ** qubits)
    ]

    if not counts:
        return probabilities

    total_shots = sum(
        int(value)
        for value in counts.values()
    )

    if total_shots <= 0:
        total_shots = shots

    for bitstring, count in counts.items():
        cleaned = str(bitstring).replace(
            " ",
            "",
        )

        try:
            index = int(
                cleaned,
                2,
            )
        except ValueError:
            continue

        if 0 <= index < len(
            probabilities
        ):
            probabilities[index] = (
                int(count) / total_shots
            )

    return probabilities


def counts_probability_map(
    counts,
    qubits,
    shots,
):
    probabilities = counts_to_probabilities(
        counts,
        qubits,
        shots,
    )

    return {
        format(
            index,
            f"0{qubits}b",
        ): float(probability)
        for index, probability in enumerate(
            probabilities
        )
    }


def counts_to_statevector(
    counts,
    qubits,
    shots,
):
    probabilities = counts_to_probabilities(
        counts,
        qubits,
        shots,
    )

    return [
        {
            "re": float(
                np.sqrt(
                    max(
                        0.0,
                        probability,
                    )
                )
            ),
            "im": 0.0,
        }
        for probability in probabilities
    ]


def normalize_counts_bit_order(
    counts,
    reverse_bits=False,
):
    """
    Normalize count keys to the app convention:
    qubit 0 is the LEFTMOST bit (matches the TS simulator,
    the probabilityMap, Cirq and PennyLane).

    Qiskit/Aer bitstrings put qubit 0 on the RIGHT,
    so callers pass reverse_bits=True for Qiskit counts.
    """
    normalized = {}

    for bitstring, count in counts.items():
        key = str(bitstring).replace(
            " ",
            "",
        )

        if reverse_bits:
            key = key[::-1]

        if key:
            normalized[key] = (
                normalized.get(key, 0)
                + int(count)
            )

    return dict(
        sorted(
            normalized.items()
        )
    )


# ============================================================
# CIRCUIT FORMAT (see CIRCUIT_FORMAT.md)
# ============================================================
#
# gate -> (number of targets, number of params)
GATE_SPECS = {
    "I": (1, 0),
    "X": (1, 0),
    "Y": (1, 0),
    "Z": (1, 0),
    "H": (1, 0),
    "S": (1, 0),
    "SDG": (1, 0),
    "T": (1, 0),
    "TDG": (1, 0),
    "SX": (1, 0),
    "SXDG": (1, 0),
    "RX": (1, 1),
    "RY": (1, 1),
    "RZ": (1, 1),
    "P": (1, 1),
    "U": (1, 3),
    "SWAP": (2, 0),
    "RXX": (2, 1),
    "RYY": (2, 1),
    "RZZ": (2, 1),
    "ISWAP": (2, 0),
    "ECR": (2, 0),
    "GPHASE": (1, 1),
    "MATRIX": (1, 0),
    "MATRIX2": (2, 0),
    "M": (1, 0),
    "RESET": (1, 0),
    "BARRIER": (0, 0),
}

NON_UNITARY_GATES = {"M", "RESET", "BARRIER"}

MATRIX_GATES = {"MATRIX": 2, "MATRIX2": 4}

MAX_CONDITION_BITS = 12

UNITARY_TOLERANCE = 1e-6

LEGACY_CONTROLLED_GATES = {
    "CNOT": "X",
    "CZ": "Z",
}

MAX_QUBITS = 12
MAX_SHOTS = 100000
MAX_OPERATIONS = 5000

NOISE_FIELDS = (
    "depolarizing1q",
    "depolarizing2q",
    "amplitudeDamping",
    "phaseDamping",
    "readout",
)


def _is_number(value):
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
    )


def _qubit_index(value, qubits, label, position):
    if (
        isinstance(value, bool)
        or not isinstance(value, int)
        or value < 0
        or value >= qubits
    ):
        fail(
            f"Operation {position}: {label} must be an integer qubit index "
            f"between 0 and {qubits - 1}."
        )

    return value


def normalize_operation(operation, qubits, position):
    """
    Validate one wire-format operation and return the canonical form:
    {id, gate, qubit, column, controls, target2, params, condition, index}.
    Legacy CNOT/CZ/SWAP + controlQubit are rewritten here.
    """

    if not isinstance(operation, dict):
        fail(f"Operation {position}: must be an object.")

    gate = operation.get("gate")

    if not isinstance(gate, str):
        fail(f"Operation {position}: gate must be a string.")

    gate = gate.strip().upper()

    controls_raw = operation.get("controls")

    if controls_raw is None:
        controls_raw = []

    if not isinstance(controls_raw, list):
        fail(f"Operation {position}: controls must be an array.")

    controls = [
        _qubit_index(value, qubits, "controls entry", position)
        for value in controls_raw
    ]

    target2 = operation.get("target2")
    legacy_control = operation.get("controlQubit")

    if legacy_control is not None:
        legacy_control = _qubit_index(
            legacy_control, qubits, "controlQubit", position,
        )

    if gate in LEGACY_CONTROLLED_GATES:
        gate = LEGACY_CONTROLLED_GATES[gate]

        if legacy_control is not None and legacy_control not in controls:
            controls.insert(0, legacy_control)

        if not controls:
            fail(
                f"Operation {position}: {operation.get('gate')} requires "
                "controlQubit."
            )

    elif legacy_control is not None:
        if gate == "SWAP":
            if target2 is None:
                target2 = legacy_control
            elif target2 != legacy_control:
                fail(
                    f"Operation {position}: SWAP has both target2 and a "
                    "different controlQubit."
                )
        elif gate in NON_UNITARY_GATES:
            fail(f"Operation {position}: {gate} cannot have controlQubit.")
        elif legacy_control not in controls:
            # Older clients put a single control in controlQubit.
            controls.insert(0, legacy_control)

    if gate not in GATE_SPECS:
        fail(f"Operation {position}: unsupported gate '{operation.get('gate')}'.")

    num_targets, num_params = GATE_SPECS[gate]

    if gate in NON_UNITARY_GATES and controls:
        fail(f"Operation {position}: {gate} cannot have controls.")

    raw_qubit = operation.get("qubit")

    if gate == "BARRIER" and raw_qubit is None:
        qubit = 0
    else:
        qubit = _qubit_index(raw_qubit, qubits, "qubit", position)

    if num_targets == 2:
        if target2 is None:
            fail(f"Operation {position}: {gate} requires target2.")

        target2 = _qubit_index(target2, qubits, "target2", position)

    elif target2 is not None and gate != "BARRIER":
        fail(f"Operation {position}: {gate} does not take target2.")

    else:
        target2 = None

    if gate != "BARRIER":
        touched = [qubit] + ([target2] if target2 is not None else []) + controls

        if len(set(touched)) != len(touched):
            fail(
                f"Operation {position}: {gate} uses the same qubit more than "
                "once (qubit, target2 and controls must all differ)."
            )

    raw_params = operation.get("params")

    if raw_params is None:
        raw_params = []

    if not isinstance(raw_params, list):
        fail(f"Operation {position}: params must be an array of numbers.")

    if gate != "BARRIER" and len(raw_params) != num_params:
        fail(
            f"Operation {position}: {gate} takes {num_params} "
            f"parameter{'s' if num_params != 1 else ''}, got {len(raw_params)}."
        )

    params = []

    for value in raw_params:
        if not _is_number(value) or not np.isfinite(float(value)):
            fail(
                f"Operation {position}: params must be finite numbers "
                "(radians)."
            )

        params.append(float(value))

    matrix = _normalize_matrix(operation.get("matrix"), gate, position)

    condition = _normalize_condition(
        operation.get("condition"), qubits, position,
    )

    column = operation.get("column", 0)

    if column is None:
        column = 0

    if not _is_number(column) or not np.isfinite(float(column)):
        fail(f"Operation {position}: column must be a number.")

    return {
        "id": operation.get("id"),
        "gate": gate,
        "qubit": qubit,
        "column": column,
        "controls": controls,
        "target2": target2,
        "params": params,
        "matrix": matrix,
        "condition": condition,
        "index": position,
    }


def _normalize_matrix(raw, gate, position):
    """
    MATRIX / MATRIX2: [[re, im], ...] row-major (4 or 16 entries).
    Returns a complex numpy array, or None for every other gate.
    """

    if gate not in MATRIX_GATES:
        if raw is not None:
            fail(
                f"Operation {position}: only MATRIX and MATRIX2 take a matrix."
            )

        return None

    dim = MATRIX_GATES[gate]

    if not isinstance(raw, list) or len(raw) != dim * dim:
        fail(
            f"Operation {position}: {gate} needs a {dim}x{dim} matrix as "
            f"{dim * dim} [re, im] pairs in row-major order."
        )

    entries = []

    for entry in raw:
        if (
            not isinstance(entry, (list, tuple))
            or len(entry) != 2
            or not all(
                _is_number(part) and np.isfinite(float(part))
                for part in entry
            )
        ):
            fail(
                f"Operation {position}: every {gate} matrix entry must be "
                "a [re, im] pair of finite numbers."
            )

        entries.append(complex(float(entry[0]), float(entry[1])))

    matrix = np.array(entries, dtype=complex).reshape(dim, dim)

    error = np.max(np.abs(matrix.conj().T @ matrix - np.eye(dim)))

    if error >= UNITARY_TOLERANCE:
        fail(
            f"Operation {position}: the {gate} matrix is not unitary "
            f"(max |U†U - I| = {error:.2e}, must be below {UNITARY_TOLERANCE:g})."
        )

    # Snap to the nearest unitary (polar decomposition) so every library
    # accepts it with its own, stricter tolerance.
    left, _, right = np.linalg.svd(matrix)

    return left @ right


def _normalize_condition(condition, qubits, position):
    """
    Returns {"qubits": [...], "value": v} (first qubit = most significant
    bit) or None. Accepts {qubit, value} and {qubits: [...], value}.
    """

    if condition is None:
        return None

    if not isinstance(condition, dict):
        fail(f"Operation {position}: condition must be an object.")

    has_single = condition.get("qubit") is not None
    has_multi = condition.get("qubits") is not None

    if has_single and has_multi:
        fail(
            f"Operation {position}: condition takes either qubit or qubits, "
            "not both."
        )

    if has_multi:
        raw_qubits = condition.get("qubits")

        if (
            not isinstance(raw_qubits, list)
            or not 1 <= len(raw_qubits) <= MAX_CONDITION_BITS
        ):
            fail(
                f"Operation {position}: condition.qubits must list 1 to "
                f"{MAX_CONDITION_BITS} classical bits."
            )

        bits = [
            _qubit_index(value, qubits, "condition.qubits entry", position)
            for value in raw_qubits
        ]

        if len(set(bits)) != len(bits):
            fail(
                f"Operation {position}: condition.qubits must all be different."
            )
    else:
        bits = [
            _qubit_index(
                condition.get("qubit"), qubits, "condition.qubit", position,
            )
        ]

    value = condition.get("value")
    limit = 2 ** len(bits)

    if (
        isinstance(value, bool)
        or not isinstance(value, int)
        or value < 0
        or value >= limit
    ):
        if len(bits) == 1:
            fail(f"Operation {position}: condition.value must be 0 or 1.")

        fail(
            f"Operation {position}: condition.value must be an integer from "
            f"0 to {limit - 1} for {len(bits)} bits."
        )

    return {
        "qubits": bits,
        "value": value,
    }


def condition_bits(operation):
    condition = operation.get("condition")

    return [] if condition is None else list(condition["qubits"])


def normalize_circuit(circuit, qubits):
    if not isinstance(circuit, list):
        fail("Circuit must be an array.")

    if len(circuit) > MAX_OPERATIONS:
        fail(f"Circuit can have at most {MAX_OPERATIONS} operations.")

    normalized = [
        normalize_operation(operation, qubits, position)
        for position, operation in enumerate(circuit)
    ]

    # BARRIER is visual only.
    return [
        operation
        for operation in normalized
        if operation["gate"] != "BARRIER"
    ]


def normalize_noise(noise):
    """Returns a dict with every noise field, or None for no noise."""

    if noise is None:
        return None

    if not isinstance(noise, dict):
        fail("Noise model must be an object or null.")

    unknown = sorted(set(noise) - set(NOISE_FIELDS))

    if unknown:
        fail(f"Unknown noise model field: {unknown[0]}.")

    normalized = {}

    for field in NOISE_FIELDS:
        value = noise.get(field, 0.0)

        if value is None:
            value = 0.0

        if (
            not _is_number(value)
            or not np.isfinite(float(value))
            or value < 0
            or value > 1
        ):
            fail(f"Noise model {field} must be a number between 0 and 1.")

        normalized[field] = float(value)

    return normalized


def noise_is_active(noise):
    return noise is not None and any(
        value > 0 for value in noise.values()
    )


def _parse_count(value, label, low, high):
    if (
        not _is_number(value)
        or not np.isfinite(float(value))
        or not float(value).is_integer()
    ):
        fail(f"{label} must be an integer.")

    value = int(value)

    if value < low or value > high:
        fail(f"{label} must be between {low} and {high}.")

    return value


def sort_operations(circuit):
    return sorted(
        circuit,
        key=lambda item: (
            item.get("column", 0),
            item.get("qubit", 0),
            item.get("index", 0),
        ),
    )


def touched_qubits(operation):
    touched = [operation["qubit"]]

    if operation.get("target2") is not None:
        touched.append(operation["target2"])

    touched.extend(operation.get("controls") or [])

    return touched


def target_qubits(operation):
    if operation.get("target2") is not None:
        return [operation["qubit"], operation["target2"]]

    return [operation["qubit"]]


def has_measurements(circuit):
    return any(
        operation.get("gate") == "M"
        for operation in circuit
    )


def needs_branch_simulation(circuit):
    """M, RESET or any classical condition need the branch driver."""

    return any(
        operation["gate"] in ("M", "RESET")
        or operation.get("condition") is not None
        for operation in circuit
    )


def final_measurement_indices(circuit):
    """
    Indices (in sorted order) of M gates whose result is never used
    again: no later operation touches the qubit and no later condition
    reads its bit. Such a measurement cannot change the final populations.
    """

    ordered = sort_operations(circuit)
    final = set()

    for position, operation in enumerate(ordered):
        if operation["gate"] != "M":
            continue

        qubit = operation["qubit"]
        used_later = False

        for later in ordered[position + 1:]:
            if (
                qubit in touched_qubits(later)
                or qubit in condition_bits(later)
            ):
                used_later = True
                break

        if not used_later:
            final.add(position)

    return final


def has_mid_circuit_measurement(circuit):
    """True if some M result or measured qubit is used again later."""

    ordered = sort_operations(circuit)
    final = final_measurement_indices(circuit)

    return any(
        operation["gate"] == "M" and position not in final
        for position, operation in enumerate(ordered)
    )


def unitary_matrix(gate, params):
    """2x2 / 4x4 matrices from CIRCUIT_FORMAT.md (first target = MSB)."""

    if gate == "U":
        theta, phi, lam = params

        return np.array(
            [
                [np.cos(theta / 2), -np.exp(1j * lam) * np.sin(theta / 2)],
                [
                    np.exp(1j * phi) * np.sin(theta / 2),
                    np.exp(1j * (phi + lam)) * np.cos(theta / 2),
                ],
            ],
            dtype=complex,
        )

    if gate == "ISWAP":
        return np.array(
            [[1, 0, 0, 0], [0, 0, 1j, 0], [0, 1j, 0, 0], [0, 0, 0, 1]],
            dtype=complex,
        )

    if gate == "ECR":
        # (X_a I_b - Y_a X_b) / sqrt(2), a = qubit (MSB), b = target2.
        x = np.array([[0, 1], [1, 0]], dtype=complex)
        y = np.array([[0, -1j], [1j, 0]], dtype=complex)

        return (np.kron(x, np.eye(2)) - np.kron(y, x)) / np.sqrt(2)

    if gate == "GPHASE":
        return np.exp(1j * params[0]) * np.eye(2, dtype=complex)

    raise ValueError(f"No explicit matrix for {gate}.")


def operation_matrix(operation):
    """Matrix for the matrix-backed gates (first target = MSB)."""

    if operation["gate"] in MATRIX_GATES:
        return np.asarray(operation["matrix"], dtype=complex)

    return unitary_matrix(operation["gate"], operation.get("params") or [])


# ============================================================
# QISKIT
# ============================================================

def reverse_statevector_qubit_order(
    state,
    qubits,
):
    """Swap between Qiskit little-endian and the app's qubit-0-MSB order."""

    state = np.asarray(state)

    if qubits <= 1:
        return state

    return np.ascontiguousarray(
        state.reshape((2,) * qubits).transpose(
            tuple(range(qubits - 1, -1, -1))
        ).reshape(-1)
    )


def qiskit_gate(operation):
    """Returns (gate, qargs) for a unitary operation, controls first."""

    from qiskit.circuit import library as lib
    from qiskit.circuit.library import UnitaryGate

    gate = operation["gate"]
    params = operation.get("params") or []

    if gate == "I":
        base = lib.IGate()
    elif gate == "X":
        base = lib.XGate()
    elif gate == "Y":
        base = lib.YGate()
    elif gate == "Z":
        base = lib.ZGate()
    elif gate == "H":
        base = lib.HGate()
    elif gate == "S":
        base = lib.SGate()
    elif gate == "SDG":
        base = lib.SdgGate()
    elif gate == "T":
        base = lib.TGate()
    elif gate == "TDG":
        base = lib.TdgGate()
    elif gate == "SX":
        base = lib.SXGate()
    elif gate == "SXDG":
        base = lib.SXdgGate()
    elif gate == "RX":
        base = lib.RXGate(params[0])
    elif gate == "RY":
        base = lib.RYGate(params[0])
    elif gate == "RZ":
        # Qiskit RZ is diag(e^{-iθ/2}, e^{iθ/2}); CRZ keeps that phase.
        base = lib.RZGate(params[0])
    elif gate == "P":
        base = lib.PhaseGate(params[0])
    elif gate == "U":
        base = lib.UGate(params[0], params[1], params[2])
    elif gate == "SWAP":
        base = lib.SwapGate()
    elif gate == "RXX":
        base = lib.RXXGate(params[0])
    elif gate == "RYY":
        base = lib.RYYGate(params[0])
    elif gate == "RZZ":
        base = lib.RZZGate(params[0])
    elif gate == "ISWAP":
        base = lib.iSwapGate()
    elif gate == "ECR":
        # Same as qc.ecr(qubit, target2).
        base = lib.ECRGate()
    elif gate in ("GPHASE", "MATRIX", "MATRIX2"):
        # GPHASE is e^{iθ}·I on its qubit, so it stays exact when
        # controlled (a 0-qubit GlobalPhaseGate would not carry a qubit).
        base = UnitaryGate(operation_matrix(operation), check_input=False)
    else:
        raise ValueError(f"Unsupported gate: {gate}")

    controls = list(operation.get("controls") or [])

    if controls:
        base = base.control(len(controls), annotated=False)

    targets = target_qubits(operation)

    if gate == "MATRIX2":
        # Our matrix has `qubit` as the most significant bit; Qiskit's
        # UnitaryGate treats its first qarg as the least significant.
        targets = targets[::-1]

    return base, controls + targets


def qiskit_condition(bits, condition):
    """if_test condition: the listed clbits read as a binary number == value."""

    from qiskit.circuit.classical import expr

    qubits = condition["qubits"]
    value = condition["value"]

    if len(qubits) == 1:
        return (bits[qubits[0]], value)

    combined = None

    for position, qubit in enumerate(qubits):
        wanted = (value >> (len(qubits) - 1 - position)) & 1
        term = expr.lift(bits[qubit]) if wanted else expr.logic_not(bits[qubit])
        combined = term if combined is None else expr.logic_and(combined, term)

    return combined


def apply_operations_qiskit(
    circuit,
    qubits,
):
    """Unitary part only: M, RESET and conditions are handled elsewhere."""

    from qiskit import QuantumCircuit

    qc = QuantumCircuit(qubits)

    for operation in sort_operations(circuit):
        gate = operation["gate"]

        if gate in NON_UNITARY_GATES:
            continue

        if gate == "I" and not operation.get("controls"):
            qc.id(operation["qubit"])
            continue

        if gate == "I":
            continue

        instruction, qargs = qiskit_gate(operation)
        qc.append(instruction, qargs)

    return qc


def run_qiskit(
    circuit,
    qubits,
    shots,
):
    from qiskit import transpile
    from qiskit.quantum_info import Statevector
    from qiskit_aer import AerSimulator

    qc = apply_operations_qiskit(
        circuit,
        qubits,
    )

    state = np.asarray(
        Statevector.from_instruction(qc).data,
        dtype=complex,
    )

    state = reverse_statevector_qubit_order(
        state,
        qubits,
    )

    base_result = state_to_result(
        state,
        qubits,
    )

    measurement_qc = qc.copy()
    measurement_qc.measure_all()

    simulator = AerSimulator()

    raw_counts = simulator.run(
        transpile(measurement_qc, simulator, optimization_level=0),
        shots=shots,
    ).result().get_counts()

    # Aer puts qubit 0 rightmost; flip to the app convention.
    counts = normalize_counts_bit_order(
        raw_counts,
        reverse_bits=True,
    )

    return {
        **base_result,
        "counts": counts,
        "backend": "qiskit-aer",
    }


def run_qiskit_noisy(
    circuit,
    qubits,
    shots,
    noise,
):
    """
    Noisy simulation on Qiskit Aer with the app noise model.
    Gate noise is appended as explicit QuantumError instructions after
    every unitary operation, on each touched qubit (CIRCUIT_FORMAT.md).
    """

    from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister
    from qiskit import transpile
    from qiskit_aer import AerSimulator
    from qiskit_aer.noise import (
        NoiseModel,
        ReadoutError,
        amplitude_damping_error,
        depolarizing_error,
        phase_damping_error,
    )

    depolarizing_1q = noise["depolarizing1q"]
    depolarizing_2q = noise["depolarizing2q"]
    gamma = noise["amplitudeDamping"]
    dephasing = noise["phaseDamping"]
    readout = noise["readout"]

    channel_1q = []
    channel_2q = []

    if depolarizing_1q > 0:
        channel_1q.append(
            depolarizing_error(depolarizing_1q, 1).to_instruction()
        )

    if depolarizing_2q > 0:
        channel_2q.append(
            depolarizing_error(depolarizing_2q, 1).to_instruction()
        )

    damping = []

    if gamma > 0:
        damping.append(amplitude_damping_error(gamma).to_instruction())

    if dephasing > 0:
        damping.append(phase_damping_error(dephasing).to_instruction())

    channel_1q.extend(damping)
    channel_2q.extend(damping)

    ordered = sort_operations(circuit)
    final_measurements = final_measurement_indices(ordered)

    dynamic = any(
        (operation["gate"] == "M" and position not in final_measurements)
        or operation.get("condition") is not None
        for position, operation in enumerate(ordered)
    )

    quantum = QuantumRegister(qubits, "q")
    bits = ClassicalRegister(qubits, "c")
    qc = QuantumCircuit(quantum, bits)

    def append_operation(operation):
        gate = operation["gate"]
        qubit = operation["qubit"]

        if gate == "M":
            qc.measure(quantum[qubit], bits[qubit])
            return

        if gate == "RESET":
            qc.reset(quantum[qubit])
            return

        if gate != "I":
            instruction, qargs = qiskit_gate(operation)
            qc.append(instruction, [quantum[index] for index in qargs])

        # `I` is an idle time step: no gate is appended (so nothing can
        # optimise it away) but it still gets the noise channels below.
        touched = touched_qubits(operation)
        channels = channel_1q if len(touched) == 1 else channel_2q

        for index in touched:
            for channel in channels:
                qc.append(channel, [quantum[index]])

    for position, operation in enumerate(ordered):
        if operation["gate"] == "M" and position in final_measurements:
            # The final readout below measures every qubit anyway.
            continue

        condition = operation.get("condition")

        if condition is None:
            append_operation(operation)
            continue

        with qc.if_test(qiskit_condition(bits, condition)):
            append_operation(operation)

    # Populations before the final readout, so readout error never
    # touches them. This is the diagonal of the final density matrix
    # (save_probabilities avoids shipping the 4^n matrix back).
    qc.save_probabilities(label="populations")

    final_bits = ClassicalRegister(qubits, "meas")
    qc.add_register(final_bits)
    qc.measure(quantum, final_bits)

    # Static circuits: one exact density-matrix run (Aer samples the
    # final readout from it). Dynamic circuits (mid-circuit M or
    # conditions) need one trajectory per shot; density-matrix
    # trajectories cost O(4^n) each and are far too slow at 100k shots,
    # so those use statevector trajectories (noise channels sampled per
    # shot, same distribution) and the populations are the shot average.
    simulator = AerSimulator(
        method="statevector" if dynamic else "density_matrix"
    )

    noise_model = None

    if readout > 0:
        noise_model = NoiseModel()
        noise_model.add_all_qubit_readout_error(
            ReadoutError([
                [1 - readout, readout],
                [readout, 1 - readout],
            ])
        )

    compiled = transpile(qc, simulator, optimization_level=0)

    run_options = {"shots": shots}

    if noise_model is not None:
        run_options["noise_model"] = noise_model

    result = simulator.run(compiled, **run_options).result()

    probabilities = np.clip(
        np.asarray(result.data(0)["populations"], dtype=float),
        0.0,
        None,
    )
    probabilities = reverse_statevector_qubit_order(probabilities, qubits)

    total = float(np.sum(probabilities))

    if total > 0:
        probabilities = probabilities / total

    # Registers print last-added first: "<meas> <c>".
    counts = Counter()

    for key, count in result.get_counts().items():
        final_key = str(key).split(" ")[0]
        counts[final_key[::-1]] += int(count)

    return {
        "statevector": None,
        "probabilities": normalize_probabilities(probabilities),
        "probabilityMap": {
            format(index, f"0{qubits}b"): float(probability)
            for index, probability in enumerate(probabilities)
        },
        "counts": dict(sorted(counts.items())),
        "backend": "qiskit-aer",
        "noisy": True,
        "approximateProbabilities": bool(dynamic),
        "measurementCollapse": needs_branch_simulation(ordered),
    }


# ============================================================
# PENNYLANE
# ============================================================

def pennylane_operation(operation):
    """Builds (without queuing) the PennyLane operator for a unitary op."""

    import pennylane as qml

    gate = operation["gate"]
    params = operation.get("params") or []
    wires = target_qubits(operation)
    wire = wires[0]

    with qml.QueuingManager.stop_recording():
        if gate == "I":
            base = qml.Identity(wires=wire)
        elif gate == "X":
            base = qml.PauliX(wires=wire)
        elif gate == "Y":
            base = qml.PauliY(wires=wire)
        elif gate == "Z":
            base = qml.PauliZ(wires=wire)
        elif gate == "H":
            base = qml.Hadamard(wires=wire)
        elif gate == "S":
            base = qml.S(wires=wire)
        elif gate == "SDG":
            base = qml.adjoint(qml.S(wires=wire))
        elif gate == "T":
            base = qml.T(wires=wire)
        elif gate == "TDG":
            base = qml.adjoint(qml.T(wires=wire))
        elif gate == "SX":
            base = qml.SX(wires=wire)
        elif gate == "SXDG":
            base = qml.adjoint(qml.SX(wires=wire))
        elif gate == "RX":
            base = qml.RX(params[0], wires=wire)
        elif gate == "RY":
            base = qml.RY(params[0], wires=wire)
        elif gate == "RZ":
            # qml.RZ = diag(e^{-iθ/2}, e^{iθ/2}), same as Qiskit.
            base = qml.RZ(params[0], wires=wire)
        elif gate == "P":
            base = qml.PhaseShift(params[0], wires=wire)
        elif gate == "U":
            # qml.U3 has exactly the Qiskit U matrix.
            base = qml.U3(params[0], params[1], params[2], wires=wire)
        elif gate == "SWAP":
            base = qml.SWAP(wires=wires)
        elif gate == "RXX":
            base = qml.IsingXX(params[0], wires=wires)
        elif gate == "RYY":
            base = qml.IsingYY(params[0], wires=wires)
        elif gate == "RZZ":
            base = qml.IsingZZ(params[0], wires=wires)
        elif gate == "ISWAP":
            base = qml.ISWAP(wires=wires)
        elif gate == "ECR":
            # qml.ECR on [a, b] (a = MSB) is Qiskit's qc.ecr(a, b).
            base = qml.ECR(wires=wires)
        elif gate in ("GPHASE", "MATRIX", "MATRIX2"):
            # Wire order [qubit, target2] = MSB first, like our matrix.
            base = qml.QubitUnitary(operation_matrix(operation), wires=wires)
        else:
            raise ValueError(f"Unsupported gate: {gate}")

        controls = list(operation.get("controls") or [])

        if controls:
            base = qml.ctrl(base, control=controls)

    return base


def apply_operations_pennylane(
    circuit,
):
    """Unitary part only: M, RESET and conditions are handled elsewhere."""

    import pennylane as qml

    for operation in sort_operations(circuit):
        if operation["gate"] in NON_UNITARY_GATES:
            continue

        qml.apply(pennylane_operation(operation))


def _pennylane_shots(qnode, shots):
    import pennylane as qml

    return qml.set_shots(qnode, shots=shots)


def run_pennylane(
    circuit,
    qubits,
    shots,
):
    import pennylane as qml

    device = qml.device(
        "default.qubit",
        wires=qubits,
    )

    @qml.qnode(device)
    def state_circuit():
        apply_operations_pennylane(circuit)
        return qml.state()

    state = np.asarray(
        state_circuit(),
        dtype=complex,
    )

    base_result = state_to_result(
        state,
        qubits,
    )

    @qml.qnode(device)
    def probability_circuit():
        apply_operations_pennylane(circuit)
        return qml.probs(wires=range(qubits))

    probabilities = normalize_probabilities(
        np.asarray(probability_circuit(), dtype=float)
    )

    def shot_circuit():
        apply_operations_pennylane(circuit)
        return qml.sample(wires=range(qubits))

    shot_qnode = _pennylane_shots(
        qml.QNode(shot_circuit, device),
        shots,
    )

    samples = np.asarray(shot_qnode())

    if samples.ndim == 1:
        samples = samples.reshape(-1, qubits)

    counts = Counter()

    for sample in samples:
        counts["".join(str(int(bit)) for bit in sample)] += 1

    return {
        "statevector": base_result["statevector"],
        "probabilities": probabilities,
        "probabilityMap": {
            format(index, f"0{qubits}b"): float(probability)
            for index, probability in enumerate(probabilities)
        },
        "counts": dict(sorted(counts.items())),
        "backend": "pennylane",
    }


# ============================================================
# CIRQ
# ============================================================

def cirq_gate(operation):
    import cirq

    gate = operation["gate"]
    params = operation.get("params") or []

    if gate == "I":
        return cirq.I
    if gate == "X":
        return cirq.X
    if gate == "Y":
        return cirq.Y
    if gate == "Z":
        return cirq.Z
    if gate == "H":
        return cirq.H
    if gate == "S":
        return cirq.S
    if gate == "SDG":
        return cirq.S ** -1
    if gate == "T":
        return cirq.T
    if gate == "TDG":
        return cirq.T ** -1
    if gate == "SX":
        # X**0.5 = ½[[1+i, 1-i], [1-i, 1+i]] exactly (no global phase).
        return cirq.X ** 0.5
    if gate == "SXDG":
        return cirq.X ** -0.5
    if gate == "RX":
        return cirq.rx(params[0])
    if gate == "RY":
        return cirq.ry(params[0])
    if gate == "RZ":
        # cirq.rz keeps the e^{∓iθ/2} phases, so it is right when controlled.
        return cirq.rz(params[0])
    if gate == "P":
        return cirq.ZPowGate(exponent=params[0] / np.pi)
    if gate == "U":
        return cirq.MatrixGate(unitary_matrix("U", params))
    if gate == "SWAP":
        return cirq.SWAP
    if gate == "RXX":
        return cirq.XXPowGate(exponent=params[0] / np.pi, global_shift=-0.5)
    if gate == "RYY":
        return cirq.YYPowGate(exponent=params[0] / np.pi, global_shift=-0.5)
    if gate == "RZZ":
        return cirq.ZZPowGate(exponent=params[0] / np.pi, global_shift=-0.5)
    if gate == "ISWAP":
        return cirq.ISWAP
    if gate in ("ECR", "GPHASE", "MATRIX", "MATRIX2"):
        # Cirq qubit order (qubit, target2) is MSB first, like our matrix.
        return cirq.MatrixGate(operation_matrix(operation))

    raise ValueError(f"Unsupported gate: {gate}")


def apply_operations_cirq(
    circuit,
    qubits,
):
    """Unitary part only: M, RESET and conditions are handled elsewhere."""

    import cirq

    q = [
        cirq.LineQubit(index)
        for index in range(qubits)
    ]

    operations = []

    for operation in sort_operations(circuit):
        gate_name = operation["gate"]

        if gate_name in NON_UNITARY_GATES:
            continue

        controls = list(operation.get("controls") or [])

        if gate_name == "I":
            if not controls:
                operations.append(cirq.I(q[operation["qubit"]]))
            continue

        gate = cirq_gate(operation)

        if controls:
            gate = gate.controlled(num_controls=len(controls))

        operations.append(
            gate.on(
                *[q[index] for index in controls],
                *[q[index] for index in target_qubits(operation)],
            )
        )

    return q, operations


def run_cirq(
    circuit,
    qubits,
    shots,
):
    import cirq

    q, operations = apply_operations_cirq(
        circuit,
        qubits,
    )

    simulator = cirq.Simulator(dtype=np.complex128)

    state_result = simulator.simulate(
        cirq.Circuit(operations),
        qubit_order=q,
    )

    # Cirq's statevector already uses qubit_order=q with q[0] as the
    # most significant bit, which matches the app convention.
    state = np.asarray(
        state_result.final_state_vector,
        dtype=complex,
    )

    base_result = state_to_result(
        state,
        qubits,
    )

    measurement_circuit = cirq.Circuit(operations)

    measurement_circuit.append(
        cirq.measure(*q, key="result")
    )

    raw = simulator.run(
        measurement_circuit,
        repetitions=shots,
    ).measurements["result"]

    counts = Counter()

    for sample in raw:
        counts["".join(str(int(bit)) for bit in sample)] += 1

    return {
        **base_result,
        "counts": dict(sorted(counts.items())),
        "backend": "cirq",
    }


# ============================================================
# QASM 3 GENERATION FOR QBRAID
# ============================================================

QBRAID_BASIS_GATES = ["rz", "sx", "x", "cx"]


def build_qbraid_circuit(
    circuit,
    qubits,
    measure=True,
):
    """
    Static circuit for qBraid, transpiled to a small basis that every
    OpenQASM 3 consumer understands. Final M gates are implied by the
    readout; mid-circuit M, RESET and conditions must be rejected first.
    """

    from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister
    from qiskit import transpile

    quantum = QuantumRegister(qubits, "q")
    bits = ClassicalRegister(qubits, "c")
    qc = QuantumCircuit(quantum, bits)

    for operation in sort_operations(circuit):
        gate = operation["gate"]

        if gate in NON_UNITARY_GATES or gate == "I":
            continue

        if operation.get("condition") is not None:
            raise ValueError("qBraid circuits cannot contain conditions.")

        instruction, qargs = qiskit_gate(operation)
        qc.append(instruction, [quantum[index] for index in qargs])

    if measure:
        for index in range(qubits):
            qc.measure(quantum[index], bits[index])

    return transpile(
        qc,
        basis_gates=QBRAID_BASIS_GATES,
        optimization_level=1,
    )


def circuit_to_qasm3(
    circuit,
    qubits,
):
    from qiskit import qasm3

    return qasm3.dumps(
        build_qbraid_circuit(circuit, qubits)
    )


# ============================================================
# QBRAID
# ============================================================

def run_qbraid(
    circuit,
    qubits,
    shots,
):
    try:
        from qbraid.runtime import (
            QbraidProvider,
        )
    except ImportError as error:
        raise RuntimeError(
            "qBraid SDK is not installed in the active Python environment."
        ) from error

    api_key = os.getenv(
        "QBRAID_API_KEY"
    )

    if not api_key:
        raise RuntimeError(
            "QBRAID_API_KEY is not configured."
        )

    provider = QbraidProvider(
        api_key=api_key
    )

    device = provider.get_device(
        QBRAID_DEVICE_ID
    )

    if not device.simulator:
        raise RuntimeError(
            "Configured qBraid device is not a simulator."
        )

    max_qubits = device.num_qubits

    if max_qubits is not None and qubits > int(
        max_qubits
    ):
        raise ValueError(
            f"qBraid device supports {max_qubits} qubits; requested {qubits}."
        )

    qasm = circuit_to_qasm3(
        circuit,
        qubits,
    )

    job = device.run(
        qasm,
        shots=shots,
    )

    job_item = job

    if isinstance(job_item, list):
        if not job_item:
            raise RuntimeError(
                "qBraid returned no job."
            )

        job_item = job_item[0]

    get_result = getattr(
        job_item,
        "result",
        None,
    )

    if not callable(get_result):
        raise RuntimeError(
            "qBraid returned a job without a result method."
        )

    raw_result = get_result()

    if isinstance(raw_result, list):
        if not raw_result:
            raise RuntimeError(
                "qBraid returned no result."
            )

        result = raw_result[0]
    else:
        result = raw_result

    data = getattr(
        result,
        "data",
        None,
    )

    if data is None:
        raise RuntimeError(
            "qBraid returned no result data."
        )

    get_counts = getattr(
        data,
        "get_counts",
        None,
    )

    if callable(get_counts):
        raw_counts = get_counts()
    else:
        raw_counts = getattr(
            data,
            "measurement_counts",
            None,
        )

    if raw_counts is None:
        raw_counts = {}

    counts = normalize_counts_bit_order(
        raw_counts
    )

    probabilities = counts_to_probabilities(
        counts,
        qubits,
        shots,
    )

    probability_map = counts_probability_map(
        counts,
        qubits,
        shots,
    )

    # A shot-based qBraid QIR result exposes
    # measurement counts, not an exact statevector.
    #
    # Therefore the statevector is intentionally
    # returned as None rather than pretending that
    # sqrt(probability) is a physical statevector.
    status = getattr(
        result,
        "status",
        None,
    )

    return {
        "statevector": None,
        "probabilities": probabilities,
        "probabilityMap": probability_map,
        "counts": counts,
        "backend": "qbraid",
        "device": QBRAID_DEVICE_ID,
        "jobId": getattr(
            job,
            "id",
            None,
        ),
        "shots": shots,
        "qasm": qasm,
        "qbraidStatus": getattr(
            status,
            "value",
            str(status or "COMPLETED"),
        ),
    }


# ============================================================
# LOCAL
# ============================================================

def run_local(
    circuit,
    qubits,
    shots,
):
    raise ValueError(
        "The local backend must be executed by the existing QuantumLearn TypeScript simulator."
    )


# ============================================================
# MEASUREMENT, RESET AND CLASSICAL CONTROL
# ============================================================
#
# A mid-circuit measurement collapses the qubit and turns the pure
# state into a mixture. The selected library simulates the unitary
# segments between M / RESET gates; this driver tracks every branch
# (weight, state, classical bits) so probabilities are exact. The
# returned statevector is one randomly chosen branch (a single run),
# and counts are sampled from the exact distribution.
#
# There is one classical bit per qubit, initially 0. M on qubit q
# writes bit q; an operation with a condition runs only on branches
# whose bit matches.
#
# All states here use the app convention: qubit 0 is the leftmost bit.

MAX_MEASUREMENT_BRANCHES = 1024


def project_qubit(state, qubit, qubits, outcome):
    mask = 1 << (qubits - qubit - 1)

    indices = np.arange(len(state))
    keep = ((indices & mask) != 0) == bool(outcome)

    probability = float(
        np.sum(np.abs(state[keep]) ** 2)
    )

    if probability < 1e-12:
        return 0.0, None

    projected = np.where(keep, state, 0)

    return probability, projected / np.sqrt(probability)


def flip_qubit(state, qubit, qubits):
    mask = 1 << (qubits - qubit - 1)

    return state[np.arange(len(state)) ^ mask]


def condition_met(operation, bits):
    condition = operation.get("condition")

    if condition is None:
        return True

    value = 0

    for qubit in condition["qubits"]:
        value = (value << 1) | bits[qubit]

    return value == condition["value"]


def merge_branches(branches):
    merged = {}

    for weight, state, bits in branches:
        # "+ 0" turns -0.0 into 0.0 so equal states hash equally.
        key = (
            (np.round(state, 9) + 0).tobytes(),
            bits,
        )

        if key in merged:
            merged[key][0] += weight
        else:
            merged[key] = [weight, state, bits]

    return [
        (weight, state, bits)
        for weight, state, bits in merged.values()
    ]


def simulate_with_measurements(
    circuit,
    qubits,
    shots,
    evolve,
    backend_name,
    readout=0.0,
):
    """
    evolve(state, operations) -> state applies unitary gates with the
    chosen library, starting from `state` (app bit order). Conditions
    are resolved here, so evolve only ever sees plain unitary gates.
    """

    initial = np.zeros(2 ** qubits, dtype=complex)
    initial[0] = 1.0

    branches = [(1.0, initial, (0,) * qubits)]
    pending = []

    def flush():
        nonlocal branches, pending

        if not pending:
            return

        evolved = []

        for weight, state, bits in branches:
            active = [
                operation
                for operation in pending
                if condition_met(operation, bits)
            ]

            if active:
                state = np.asarray(evolve(state, active), dtype=complex)

            evolved.append((weight, state, bits))

        branches = evolved
        pending = []

    for operation in sort_operations(circuit):
        gate = operation["gate"]

        if gate not in ("M", "RESET"):
            pending.append(operation)
            continue

        flush()

        qubit = operation["qubit"]
        next_branches = []

        for weight, state, bits in branches:
            if not condition_met(operation, bits):
                next_branches.append((weight, state, bits))
                continue

            for outcome in (0, 1):
                probability, projected = project_qubit(
                    state, qubit, qubits, outcome,
                )

                if projected is None or weight * probability <= 1e-12:
                    continue

                if gate == "RESET":
                    if outcome == 1:
                        projected = flip_qubit(projected, qubit, qubits)

                    next_branches.append(
                        (weight * probability, projected, bits)
                    )
                    continue

                # The state collapses on the true outcome; the recorded
                # bit is flipped with the readout error probability.
                for recorded, chance in (
                    (outcome, 1.0 - readout),
                    (1 - outcome, readout),
                ):
                    if chance <= 0:
                        continue

                    new_bits = list(bits)
                    new_bits[qubit] = recorded

                    next_branches.append(
                        (weight * probability * chance, projected, tuple(new_bits))
                    )

        branches = merge_branches(next_branches)

        if len(branches) > MAX_MEASUREMENT_BRANCHES:
            fail(
                "Too many measurement branches to simulate exactly "
                f"(over {MAX_MEASUREMENT_BRANCHES}). Reduce the number of "
                "M / RESET gates or measure fewer qubits mid-circuit."
            )

    flush()

    weights = np.array([weight for weight, _, _ in branches], dtype=float)
    weights = weights / weights.sum()

    probabilities = np.zeros(2 ** qubits, dtype=float)

    for weight, (_, state, _) in zip(weights, branches):
        probabilities += weight * (np.abs(state) ** 2)

    probabilities = probabilities / probabilities.sum()

    rng = np.random.default_rng()

    trajectory = branches[
        int(rng.choice(len(branches), p=weights))
    ][1]

    result = state_to_result(trajectory, qubits)

    sampled = rng.multinomial(shots, probabilities)

    counts = {
        format(index, f"0{qubits}b"): int(count)
        for index, count in enumerate(sampled)
        if count > 0
    }

    return {
        **result,
        "probabilities": normalize_probabilities(probabilities),
        "probabilityMap": {
            format(index, f"0{qubits}b"): float(probability)
            for index, probability in enumerate(probabilities)
        },
        "counts": counts,
        "backend": backend_name,
        "measurementCollapse": True,
    }


def evolve_qiskit(state, operations, qubits):
    from qiskit.quantum_info import Statevector

    qc = apply_operations_qiskit(operations, qubits)

    # Qiskit is little-endian (qubit 0 rightmost); convert in and out.
    evolved = Statevector(
        reverse_statevector_qubit_order(state, qubits)
    ).evolve(qc)

    return reverse_statevector_qubit_order(
        np.asarray(evolved.data, dtype=complex),
        qubits,
    )


def evolve_cirq(state, operations, qubits):
    import cirq

    q, cirq_operations = apply_operations_cirq(operations, qubits)

    result = cirq.Simulator(dtype=np.complex128).simulate(
        cirq.Circuit(cirq_operations),
        qubit_order=q,
        initial_state=np.asarray(state, dtype=np.complex128),
    )

    # Cirq already uses qubit 0 as the leftmost bit.
    return np.asarray(result.final_state_vector, dtype=complex)


def evolve_pennylane(state, operations, qubits):
    import pennylane as qml

    device = qml.device("default.qubit", wires=qubits)

    @qml.qnode(device)
    def segment():
        qml.StatePrep(state, wires=range(qubits), normalize=True)
        apply_operations_pennylane(operations)
        return qml.state()

    # PennyLane wire 0 is the leftmost bit, like the app.
    return np.asarray(segment(), dtype=complex)


MEASUREMENT_EVOLVERS = {
    "qiskit-aer": evolve_qiskit,
    "cirq": evolve_cirq,
    "pennylane": evolve_pennylane,
}


# ============================================================
# NOISE ON CIRQ AND PENNYLANE (exact density-matrix branches)
# ============================================================
#
# Same noise semantics as the Aer path (CIRCUIT_FORMAT.md): after every
# unitary operation (I included), on each touched qubit, depolarizing
# λ, then amplitude damping γ, then phase damping λ. Our depolarizing
# λ means ρ → (1-λ)ρ + λ·I/2; cirq.depolarize(p) and
# qml.DepolarizingChannel(p) take p = 3λ/4 for the same channel.
# Amplitude / phase damping Kraus operators are identical to Qiskit's.
#
# The library evolves density matrices between M / RESET gates; the
# driver below tracks branches (weight, ρ, classical bits). Because
# branches are density matrices, any two branches whose *live*
# classical bits agree can be mixed into one, so the branch count is
# 2^(bits still read by a later condition), usually 1 or 2. Results are
# exact: approximateProbabilities is always false here.
#
# All density matrices use the app order (qubit 0 = most significant).

# Runtime guard. One "unit" is one gate or one single-qubit channel
# application on a fully entangled n-qubit density matrix. Seconds per
# unit were measured on a laptop (the slower of several runs) for
# n <= 10 and extrapolated above; smaller n cost about the same as 6.
# A "restart" is a segment that starts from a density matrix after an
# M / RESET: Cirq re-validates the matrix (an O(8^n) eigensolve).
NOISY_SECONDS_PER_UNIT = {
    "cirq": {6: 1.5e-3, 7: 2.4e-3, 8: 7.5e-3, 9: 4.0e-2, 10: 1.5e-1,
             11: 6.0e-1, 12: 2.5},
    "pennylane": {6: 1.3e-3, 7: 5.0e-3, 8: 1.8e-2, 9: 5.0e-2, 10: 1.4e-1,
                  11: 5.6e-1, 12: 2.2},
}

NOISY_SECONDS_PER_RESTART = {
    "cirq": {6: 0.01, 7: 0.02, 8: 0.05, 9: 1.1, 10: 2.0, 11: 7.0, 12: 45.0},
    "pennylane": {6: 0.01, 7: 0.01, 8: 0.02, 9: 0.06, 10: 0.15, 11: 0.25,
                  12: 1.0},
}

NOISY_TIME_BUDGET_SECONDS = 30.0

# Memory for the branch density matrices (complex128): a 12-qubit
# density matrix alone is 268 MB.
NOISY_MEMORY_BUDGET_BYTES = 512 * 1024 ** 2

NOISY_LIBRARY_NAMES = {
    "cirq": "Cirq's density-matrix simulator",
    "pennylane": "PennyLane's default.mixed simulator",
}


def noise_channel_specs(noise, touched_count):
    """[(kind, library parameter)] applied to each touched qubit, in order."""

    depolarizing = (
        noise["depolarizing1q"] if touched_count == 1
        else noise["depolarizing2q"]
    )

    specs = []

    if depolarizing > 0:
        specs.append(("depolarize", 3.0 * depolarizing / 4.0))

    if noise["amplitudeDamping"] > 0:
        specs.append(("amplitude", noise["amplitudeDamping"]))

    if noise["phaseDamping"] > 0:
        specs.append(("phase", noise["phaseDamping"]))

    return specs


def evolve_density_cirq(rho, operations, qubits, noise):
    """rho=None starts from |0…0⟩."""

    import cirq

    q = [cirq.LineQubit(index) for index in range(qubits)]
    moments = []

    for operation in sort_operations(operations):
        if operation["gate"] in NON_UNITARY_GATES:
            continue

        if operation["gate"] != "I":
            _, gate_ops = apply_operations_cirq([operation], qubits)
            moments.extend(gate_ops)

        touched = touched_qubits(operation)

        for index in touched:
            for kind, value in noise_channel_specs(noise, len(touched)):
                if kind == "depolarize":
                    moments.append(cirq.depolarize(value).on(q[index]))
                elif kind == "amplitude":
                    moments.append(cirq.amplitude_damp(value).on(q[index]))
                else:
                    moments.append(cirq.phase_damp(value).on(q[index]))

    if not moments and rho is not None:
        return rho

    # Keep every qubit in the circuit so qubit_order covers all of them.
    simulator = cirq.DensityMatrixSimulator(dtype=np.complex128)

    result = simulator.simulate(
        cirq.Circuit(moments),
        qubit_order=q,
        initial_state=0 if rho is None else np.asarray(rho, dtype=np.complex128),
    )

    return np.asarray(result.final_density_matrix, dtype=complex)


def evolve_density_pennylane(rho, operations, qubits, noise):
    """rho=None starts from |0…0⟩."""

    import pennylane as qml

    device = qml.device("default.mixed", wires=qubits)

    @qml.qnode(device)
    def segment():
        if rho is not None:
            qml.QubitDensityMatrix(rho, wires=range(qubits))

        for operation in sort_operations(operations):
            if operation["gate"] in NON_UNITARY_GATES:
                continue

            if operation["gate"] != "I":
                qml.apply(pennylane_operation(operation))

            touched = touched_qubits(operation)

            for index in touched:
                for kind, value in noise_channel_specs(noise, len(touched)):
                    if kind == "depolarize":
                        qml.DepolarizingChannel(value, wires=index)
                    elif kind == "amplitude":
                        qml.AmplitudeDamping(value, wires=index)
                    else:
                        qml.PhaseDamping(value, wires=index)

        return qml.density_matrix(wires=range(qubits))

    # PennyLane wire 0 is the most significant bit, like the app.
    return np.asarray(segment(), dtype=complex)


DENSITY_EVOLVERS = {
    "cirq": evolve_density_cirq,
    "pennylane": evolve_density_pennylane,
}


def classical_liveness(ordered):
    """
    live_after[i]: classical bits that some later condition reads
    before an (unconditional) M overwrites them. Only those bits need
    to stay distinct between branches after operation i.
    """

    live = set()
    live_after = [None] * len(ordered)

    for position in range(len(ordered) - 1, -1, -1):
        live_after[position] = frozenset(live)
        operation = ordered[position]

        if operation["gate"] == "M" and operation.get("condition") is None:
            live.discard(operation["qubit"])

        # Every bit of a (multi-bit) condition is read here.
        live.update(condition_bits(operation))

    return live_after


def check_noisy_budget(backend, qubits, ordered, live_after, noise):
    """
    Fail fast (instead of hanging) when the exact density-matrix run
    would be too slow or too big. Each operation is weighted by the
    number of branches that can exist at that point:
    2^(live bits already written by an M).
    """

    seconds_per_unit = NOISY_SECONDS_PER_UNIT[backend][max(6, qubits)]
    seconds_per_restart = NOISY_SECONDS_PER_RESTART[backend][max(6, qubits)]
    matrix_bytes = 16 * 4 ** qubits

    written = set()
    estimate = 0.0
    most_branches = 1
    gates = 0
    previous_non_unitary = False

    for position, operation in enumerate(ordered):
        gate = operation["gate"]

        if gate == "M":
            written.add(operation["qubit"])

        branches = 2 ** len(written & live_after[position])
        most_branches = max(most_branches, branches)

        if gate in NON_UNITARY_GATES:
            units = 1
            previous_non_unitary = True
        else:
            gates += 1
            touched = touched_qubits(operation)
            units = 1 + len(touched) * len(
                noise_channel_specs(noise, len(touched))
            )

            if previous_non_unitary:
                # New segment after M / RESET, once per branch.
                estimate += branches * seconds_per_restart
                previous_non_unitary = False

        estimate += units * branches * seconds_per_unit

    if (
        estimate > NOISY_TIME_BUDGET_SECONDS
        or matrix_bytes * most_branches > NOISY_MEMORY_BUDGET_BYTES
    ):
        fail(
            f"This noisy circuit ({qubits} qubits, {gates} gates"
            + (
                f", {most_branches} classical branches"
                if most_branches > 1 else ""
            )
            + f") is too large for {NOISY_LIBRARY_NAMES[backend]}. "
            "Run it on Qiskit Aer, or use fewer qubits or gates."
        )


def _density_project(rho, qubit, qubits, outcome):
    mask = 1 << (qubits - qubit - 1)
    keep = ((np.arange(len(rho)) & mask) != 0) == bool(outcome)

    projected = rho * np.outer(keep, keep)
    probability = float(np.real(np.trace(projected)))

    return probability, projected


def _density_flip(rho, qubit, qubits):
    mask = 1 << (qubits - qubit - 1)
    order = np.arange(len(rho)) ^ mask

    return rho[np.ix_(order, order)]


def apply_readout_to_distribution(probabilities, qubits, readout):
    """Distribution of recorded bitstrings when each bit flips with prob r."""

    if readout <= 0:
        return probabilities

    flip = np.array(
        [[1 - readout, readout], [readout, 1 - readout]],
        dtype=float,
    )

    tensor = np.asarray(probabilities, dtype=float).reshape((2,) * qubits)

    for axis in range(qubits):
        tensor = np.moveaxis(
            np.tensordot(flip, tensor, axes=([1], [axis])),
            0,
            axis,
        )

    return tensor.reshape(-1)


def simulate_density_with_noise(
    circuit,
    qubits,
    shots,
    noise,
    backend_name,
):
    evolve = DENSITY_EVOLVERS[backend_name]
    readout = noise["readout"]

    ordered = sort_operations(circuit)
    live_after = classical_liveness(ordered)

    check_noisy_budget(
        backend_name,
        qubits,
        ordered,
        live_after,
        noise,
    )

    # rho=None means |0…0⟩ until the first segment runs.
    branches = [(1.0, None, (0,) * qubits)]
    pending = []

    def as_matrix(rho):
        if rho is not None:
            return rho

        initial = np.zeros((2 ** qubits, 2 ** qubits), dtype=complex)
        initial[0, 0] = 1.0

        return initial

    def flush():
        nonlocal branches, pending

        if not pending:
            return

        evolved = []

        for weight, rho, bits in branches:
            active = [
                operation
                for operation in pending
                if condition_met(operation, bits)
            ]

            if active:
                rho = evolve(rho, active, qubits, noise)

            evolved.append((weight, rho, bits))

        branches = evolved
        pending = []

    for position, operation in enumerate(ordered):
        gate = operation["gate"]

        if gate not in ("M", "RESET"):
            pending.append(operation)
            continue

        flush()

        qubit = operation["qubit"]
        live = live_after[position]
        next_branches = []

        for weight, rho, bits in branches:
            rho = as_matrix(rho)

            if not condition_met(operation, bits):
                next_branches.append((weight, rho, bits))
                continue

            parts = []

            for outcome in (0, 1):
                probability, projected = _density_project(
                    rho, qubit, qubits, outcome,
                )

                if probability > 1e-12:
                    parts.append((outcome, probability, projected))

            if gate == "RESET":
                reset = np.zeros_like(rho)

                for outcome, _, projected in parts:
                    reset += (
                        _density_flip(projected, qubit, qubits)
                        if outcome == 1 else projected
                    )

                next_branches.append((weight, reset, bits))
                continue

            if qubit not in live:
                # Nobody reads this bit: the measurement just dephases.
                dephased = np.zeros_like(rho)

                for _, _, projected in parts:
                    dephased += projected

                next_branches.append((weight, dephased, bits))
                continue

            # State collapses on the true outcome; the recorded bit is
            # flipped with the readout error probability.
            for outcome, probability, projected in parts:
                for recorded, chance in (
                    (outcome, 1.0 - readout),
                    (1 - outcome, readout),
                ):
                    if chance <= 0:
                        continue

                    new_bits = list(bits)
                    new_bits[qubit] = recorded

                    next_branches.append((
                        weight * probability * chance,
                        projected / probability,
                        tuple(new_bits),
                    ))

        # Branches that agree on every live bit are mixed into one.
        merged = {}

        for weight, rho, bits in next_branches:
            if weight <= 1e-15:
                continue

            key = tuple(
                bit if index in live else 0
                for index, bit in enumerate(bits)
            )

            if key in merged:
                old_weight, old_rho, _ = merged[key]
                total = old_weight + weight
                merged[key] = (
                    total,
                    (old_weight * old_rho + weight * rho) / total,
                    key,
                )
            else:
                merged[key] = (weight, rho, key)

        branches = list(merged.values())

        if len(branches) > MAX_MEASUREMENT_BRANCHES:
            fail(
                "Too many measurement branches to simulate exactly "
                f"(over {MAX_MEASUREMENT_BRANCHES}). Reduce the number of "
                "M gates whose results feed conditions."
            )

    flush()

    weights = np.array([weight for weight, _, _ in branches], dtype=float)
    weights = weights / weights.sum()

    probabilities = np.zeros(2 ** qubits, dtype=float)

    for weight, (_, rho, _) in zip(weights, branches):
        probabilities += weight * np.real(np.diag(as_matrix(rho)))

    probabilities = np.clip(probabilities, 0.0, None)
    probabilities = probabilities / probabilities.sum()

    recorded = apply_readout_to_distribution(probabilities, qubits, readout)
    recorded = np.clip(recorded, 0.0, None)
    recorded = recorded / recorded.sum()

    sampled = np.random.default_rng().multinomial(shots, recorded)

    return {
        "statevector": None,
        "probabilities": normalize_probabilities(probabilities),
        "probabilityMap": {
            format(index, f"0{qubits}b"): float(probability)
            for index, probability in enumerate(probabilities)
        },
        "counts": {
            format(index, f"0{qubits}b"): int(count)
            for index, count in enumerate(sampled)
            if count > 0
        },
        "backend": backend_name,
        "noisy": True,
        "approximateProbabilities": False,
        "measurementCollapse": needs_branch_simulation(ordered),
    }


# ============================================================
# EXECUTION DISPATCH
# ============================================================

def execute(payload):
    if not isinstance(
        payload,
        dict,
    ):
        fail(
            "Invalid execution payload."
        )

    backend = payload.get(
        "backend",
        "qiskit-aer",
    )

    if backend not in SUPPORTED_BACKENDS:
        fail(
            f"Unsupported backend: {backend}"
        )

    # 2^12 amplitudes is plenty for the UI; 30 qubits would need
    # ~16 GB of statevector memory.
    qubits = _parse_count(
        payload.get("qubits", 1),
        "Qubit count",
        1,
        MAX_QUBITS,
    )

    shots = _parse_count(
        payload.get("shots", 1024),
        "Shots",
        1,
        MAX_SHOTS,
    )

    # Validates every operation and rewrites legacy CNOT / CZ / SWAP.
    # Defence in depth: a negative index would silently mean
    # "last qubit" in Python, so never rely on callers alone.
    circuit = normalize_circuit(
        payload.get("circuit", []),
        qubits,
    )

    noise = normalize_noise(
        payload.get("noise"),
    )

    if backend == "local":
        return run_local(
            circuit,
            qubits,
            shots,
        )

    if noise is not None and backend == "qbraid":
        fail(
            "qBraid's cloud simulator can't model noise. Use the "
            "QuantumLearn Simulator, Qiskit Aer, Cirq or PennyLane."
        )

    result = None

    if backend == "qiskit-aer" and noise_is_active(noise):
        result = run_qiskit_noisy(
            circuit,
            qubits,
            shots,
            noise,
        )

    elif backend in DENSITY_EVOLVERS and noise_is_active(noise):
        result = simulate_density_with_noise(
            circuit,
            qubits,
            shots,
            noise,
            backend,
        )

    elif (
        backend in MEASUREMENT_EVOLVERS
        and needs_branch_simulation(circuit)
    ):
        evolver = MEASUREMENT_EVOLVERS[backend]

        result = simulate_with_measurements(
            circuit,
            qubits,
            shots,
            lambda state, operations: evolver(
                state,
                operations,
                qubits,
            ),
            backend,
        )

    elif backend == "qbraid":
        if any(
            operation["gate"] == "RESET"
            for operation in circuit
        ):
            fail(
                "The qBraid backend does not support RESET. "
                "Use Qiskit, Cirq or PennyLane for this circuit."
            )

        if any(
            operation.get("condition") is not None
            for operation in circuit
        ):
            fail(
                "The qBraid backend does not support classically "
                "conditioned gates. Use Qiskit, Cirq or PennyLane for "
                "this circuit."
            )

        if has_mid_circuit_measurement(circuit):
            # Final M gates are fine (they are implied by the readout),
            # but mid-circuit collapse is not wired up for qBraid.
            fail(
                "The qBraid backend does not support mid-circuit measurement "
                "(an M gate followed by more gates on the same qubit). "
                "Use Qiskit, Cirq or PennyLane for this circuit."
            )

        result = run_qbraid(
            circuit,
            qubits,
            shots,
        )

        # qBraid only returns counts, so probabilities are estimates.
        result.setdefault("approximateProbabilities", True)

    elif backend == "qiskit-aer":
        result = run_qiskit(
            circuit,
            qubits,
            shots,
        )

    elif backend == "pennylane":
        result = run_pennylane(
            circuit,
            qubits,
            shots,
        )

    elif backend == "cirq":
        result = run_cirq(
            circuit,
            qubits,
            shots,
        )

    else:
        fail(
            f"Unsupported backend: {backend}"
        )

    result.setdefault("shots", shots)
    result.setdefault("measurementCollapse", False)
    result.setdefault("noisy", False)
    result.setdefault("approximateProbabilities", False)

    return result


# ============================================================
# ENTRY POINT
# ============================================================

def main():
    try:
        raw = sys.stdin.read()

        if not raw.strip():
            fail(
                "No execution payload supplied."
            )

        payload = json.loads(
            raw
        )

        result = execute(
            payload
        )

        print(
            json.dumps(
                {
                    "success": True,
                    **result,
                }
            )
        )

    except EngineInputError as error:
        print(
            json.dumps(
                {
                    "success": False,
                    "error": error.message,
                    "code": error.code,
                }
            )
        )

    except Exception as error:
        print(
            json.dumps(
                {
                    "success": False,
                    "error": str(error),
                    "trace": traceback.format_exc(),
                }
            )
        )


if __name__ == "__main__":
    main()
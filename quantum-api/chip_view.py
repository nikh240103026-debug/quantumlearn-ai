"""
Real chip view (POST /chip-view): fit a Lab circuit onto a saved IBM chip
map, and optionally simulate it with that chip's own error rates.

Simulation only. The chip data are saved, published calibration snapshots
(quantum-api/chips/, built by tools/build_chip_files.py); nothing is sent
to IBM and nothing runs on real hardware.

Fitting transpiles the circuit for the chip (optimization_level=1, fixed
seed, so the same circuit always gets the same fit) and reports where each
circuit qubit starts and ends, the chip qubits and connections it uses,
the SWAPs routing added, and depth / two-qubit gates before and after.
"Before" is the same circuit in the chip's native gates with every qubit
connected, so the difference comes only from the chip's layout.

A noisy run copies the fitted circuit onto only its active qubits and
builds the noise model from those qubits' data: building and running a
model for the whole chip is about ten times slower and gives the same
result.
"""

import json
import os
import threading
import time
from pathlib import Path

import numpy as np

from engine import (
    EngineInputError,
    _parse_count,
    apply_operations_qiskit,
    fail,
    has_mid_circuit_measurement,
    normalize_circuit,
    normalize_counts_bit_order,
    reverse_statevector_qubit_order,
)

CHIPS_DIR = Path(__file__).resolve().parent / "chips"

# The same circuit must always get the same fit.
SEED_TRANSPILER = 11

MAX_FIT_QUBITS = 12
# A noisy run: circuit qubits, chip qubits the fitted circuit touches, shots.
MAX_RUN_QUBITS = 8
MAX_RUN_ACTIVE_QUBITS = 12
MAX_RUN_SHOTS = 10_000
# Up to this many active qubits a density matrix (10 qubits: 16 MB) is far
# faster than statevector with noise, which samples one trajectory per shot.
# Above it the matrix gets too big for the server (12 qubits: 268 MB).
DENSITY_MATRIX_MAX_QUBITS = 10
# Cost guard for one noisy run, in seconds on the server.
RUN_TIME_BUDGET_SECONDS = 30.0
# How much slower the server is than one laptop core; set CHIP_RUN_SLOWDOWN
# to change it. Measured on Render's free instance (0.1 CPU) on 2026-12-23:
# runs of 8-10 active qubits took up to 2.9x the estimate made with 10x, so
# the default is 30. Short runs (under ~1 s) burst faster than that.
SERVER_SLOWDOWN = max(0.1, float(os.getenv("CHIP_RUN_SLOWDOWN", "30") or 30))
# Aer threads for a chip run. On a 0.1 CPU instance extra threads only share
# the same CPU time (density matrices of 7+ qubits go multi-threaded), so 1.
RUN_THREADS = max(1, int(os.getenv("CHIP_RUN_THREADS", "1") or 1))
MAX_CONCURRENT_REQUESTS = 2

BUSY_MESSAGE = "The real-chip simulator is busy right now. Please try again in a moment."

_slots = threading.BoundedSemaphore(MAX_CONCURRENT_REQUESTS)
_cache_lock = threading.Lock()
_chips: dict[str, dict] = {}
_fit_targets: dict[str, tuple] = {}
_index: dict[str, dict] | None = None


# ============================================================
# CHIP DATA
# ============================================================

def chip_index() -> dict[str, dict]:
    """The chips listed in chips/index.json, by id."""

    global _index

    if _index is None:
        with _cache_lock:
            if _index is None:
                listing = json.loads((CHIPS_DIR / "index.json").read_text(encoding="utf-8"))
                _index = {entry["id"]: entry for entry in listing["chips"]}

    return _index


def load_chip(chip_id) -> dict:
    """A chip's saved data. The id is looked up in the list, never used as a path."""

    if not isinstance(chip_id, str) or chip_id not in chip_index():
        fail("Unknown chip. Pick one of the chips in the list.")

    chip = _chips.get(chip_id)

    if chip is None:
        with _cache_lock:
            chip = _chips.get(chip_id)
            if chip is None:
                chip = json.loads((CHIPS_DIR / f"{chip_index()[chip_id]['id']}.json").read_text(encoding="utf-8"))
                _chips[chip_id] = chip

    return chip


def usable_qubits(chip) -> list[int]:
    left_out = set(chip["skipped"]["qubits"])
    return [q for q in range(chip["qubits"]) if q not in left_out]


def build_target(chip, physical):
    """
    A Qiskit Target for the listed chip qubits, renumbered 0..k-1 in the
    order given, with every native gate's error and duration and each
    qubit's T1 / T2 and readout error. Connections between two listed
    qubits keep the chip's direction.
    """

    from qiskit.circuit import Measure, Parameter
    from qiskit.circuit.library import CXGate, CZGate, ECRGate, IGate, RZGate, SXGate, XGate
    from qiskit.transpiler import InstructionProperties, QubitProperties, Target

    index = {qubit: position for position, qubit in enumerate(physical)}
    data = chip["qubitData"]

    properties = []
    for qubit in physical:
        entry = data[qubit]
        t1 = entry["t1"] * 1e-6 if entry.get("t1") else None
        t2 = entry["t2"] * 1e-6 if entry.get("t2") else None
        if t1 and t2:
            # T2 can't exceed 2·T1; a few saved values do (measurement noise).
            t2 = min(t2, 2 * t1)
        frequency = entry["frequency"] * 1e9 if entry.get("frequency") else None
        properties.append(QubitProperties(t1=t1, t2=t2, frequency=frequency))

    target = Target(
        description=chip["id"],
        num_qubits=len(physical),
        dt=chip["dt"] * 1e-9 if chip.get("dt") else None,
        qubit_properties=properties,
    )

    single = {"id": IGate(), "rz": RZGate(Parameter("theta")), "sx": SXGate(), "x": XGate()}
    double = {"cx": CXGate(), "cz": CZGate(), "ecr": ECRGate()}

    for name in chip["nativeGates"]:
        if name == chip["twoQubitGate"]:
            continue
        if name not in single:
            raise ValueError(f"{chip['id']}: unsupported native gate {name}")
        target.add_instruction(
            single[name],
            {
                (index[qubit],): InstructionProperties(
                    duration=data[qubit]["gates"][name]["duration"] * 1e-9,
                    error=data[qubit]["gates"][name]["error"],
                )
                for qubit in physical
            },
        )

    target.add_instruction(
        double[chip["twoQubitGate"]],
        {
            (index[link["from"]], index[link["to"]]): InstructionProperties(
                duration=link["duration"] * 1e-9,
                error=link["error"],
            )
            for link in chip["connections"]
            if link["from"] in index and link["to"] in index
        },
    )

    target.add_instruction(
        Measure(),
        {
            (index[qubit],): InstructionProperties(
                duration=(data[qubit].get("readoutLength") or 0) * 1e-9,
                error=data[qubit]["readoutError"],
            )
            for qubit in physical
        },
    )

    return target


def fit_target(chip):
    """(Target over the chip's usable qubits, their chip numbers). Cached, thread-safe."""

    cached = _fit_targets.get(chip["id"])

    if cached is None:
        with _cache_lock:
            cached = _fit_targets.get(chip["id"])
            if cached is None:
                usable = usable_qubits(chip)
                cached = (build_target(chip, usable), usable)
                _fit_targets[chip["id"]] = cached

    return cached


# ============================================================
# FITTING
# ============================================================

def _count_swaps_pass(store, key):
    from qiskit.transpiler.basepasses import AnalysisPass

    class CountSwaps(AnalysisPass):
        def run(self, dag):
            store[key] = dag.count_ops().get("swap", 0)

    return CountSwaps()


def _metrics(circuit):
    """Depth and two-qubit gates of the gates alone (no measurements or barriers)."""

    def is_gate(instruction):
        return instruction.operation.name not in ("measure", "barrier", "delay")

    return {
        "depth": circuit.depth(is_gate),
        "twoQubitGates": sum(
            1
            for instruction in circuit.data
            if is_gate(instruction) and instruction.operation.num_qubits == 2
        ),
        "gates": sum(1 for instruction in circuit.data if is_gate(instruction)),
    }


def _check_supported(circuit):
    if any(operation["gate"] == "RESET" for operation in circuit):
        fail(
            "The Real chip view doesn't support RESET yet. Remove the reset "
            "gates, or run this circuit on Qiskit, Cirq or PennyLane."
        )

    if any(operation.get("condition") is not None for operation in circuit):
        fail(
            "The Real chip view doesn't support classically conditioned gates "
            "yet. Remove the conditions, or run this circuit on Qiskit, Cirq "
            "or PennyLane."
        )

    if has_mid_circuit_measurement(circuit):
        # Final M gates are fine: every qubit is measured at the end anyway.
        fail(
            "The Real chip view doesn't support mid-circuit measurement yet "
            "(an M gate followed by more gates on the same qubit). Keep "
            "measurements at the end of the circuit."
        )


def logical_circuit(circuit, qubits):
    """The unitary part as a Qiskit circuit, with every qubit measured at the end."""

    qc = apply_operations_qiskit(circuit, qubits)
    qc.measure_all()
    return qc


def fit_circuit(chip, circuit, qubits):
    """
    Transpile for the chip. Returns (summary for the response, fitted
    circuit on the usable-qubit target, usable chip qubits, positions on
    that target the fitted circuit touches).
    """

    from qiskit import transpile
    from qiskit.transpiler import PassManager, generate_preset_pass_manager

    target, usable = fit_target(chip)
    qc = logical_circuit(circuit, qubits)

    # Before: native gates, every qubit connected.
    native = transpile(
        qc,
        basis_gates=chip["nativeGates"],
        optimization_level=1,
        seed_transpiler=SEED_TRANSPILER,
    )

    swaps = {}
    manager = generate_preset_pass_manager(
        optimization_level=1,
        target=target,
        seed_transpiler=SEED_TRANSPILER,
    )
    # SWAPs the learner drew are there before layout; the ones routing
    # adds appear by the end of routing, before translation splits them up.
    if manager.pre_layout is not None or manager.post_routing is not None:
        raise RuntimeError("Unexpected preset pass manager stages.")
    manager.pre_layout = PassManager([_count_swaps_pass(swaps, "drawn")])
    manager.post_routing = PassManager([_count_swaps_pass(swaps, "routed")])

    fitted = manager.run(qc)

    layout = fitted.layout
    start = layout.initial_index_layout(filter_ancillas=True)
    end = layout.final_index_layout(filter_ancillas=True)

    active = sorted(
        {
            fitted.find_bit(bit).index
            for instruction in fitted.data
            if instruction.operation.name not in ("barrier", "delay")
            for bit in instruction.qubits
        }
    )

    links = sorted(
        {
            tuple(sorted(usable[fitted.find_bit(bit).index] for bit in instruction.qubits))
            for instruction in fitted.data
            if instruction.operation.num_qubits == 2 and instruction.operation.name not in ("barrier", "delay")
        }
    )

    starts = {usable[position] for position in start}
    active_chip = [usable[position] for position in active]

    summary = {
        "layout": [
            {"qubit": qubit, "start": usable[start[qubit]], "end": usable[end[qubit]]}
            for qubit in range(qubits)
        ],
        "activeQubits": active_chip,
        "routingQubits": [qubit for qubit in active_chip if qubit not in starts],
        "connections": [list(link) for link in links],
        "swaps": max(0, swaps.get("routed", 0) - swaps.get("drawn", 0)),
        "before": _metrics(native),
        "after": _metrics(fitted),
        "nativeGates": chip["nativeGates"],
        "seed": SEED_TRANSPILER,
    }

    return summary, fitted, usable, active


# ============================================================
# NOISY RUN
# ============================================================

def _chip_backend(target, name):
    """The smallest BackendV2 that NoiseModel.from_backend accepts."""

    from qiskit.providers import BackendV2, Options

    class ChipBackend(BackendV2):
        def __init__(self):
            super().__init__(name=name)

        @property
        def target(self):
            return target

        @property
        def max_circuits(self):
            return None

        @classmethod
        def _default_options(cls):
            return Options()

        def run(self, run_input, **options):
            raise NotImplementedError

    return ChipBackend()


def compact_circuit(fitted, active):
    """The fitted circuit copied onto only its active qubits (in that order)."""

    from qiskit import QuantumCircuit

    index = {position: compact for compact, position in enumerate(active)}
    small = QuantumCircuit(len(active), fitted.num_clbits)

    for instruction in fitted.data:
        if instruction.operation.name in ("barrier", "delay"):
            continue
        small.append(
            instruction.operation,
            [index[fitted.find_bit(bit).index] for bit in instruction.qubits],
            [fitted.find_bit(bit).index for bit in instruction.clbits],
        )

    return small


def simulation_method(active_count):
    return "density_matrix" if active_count <= DENSITY_MATRIX_MAX_QUBITS else "statevector"


def _laptop_seconds(active_count, gates, shots):
    """
    Upper estimate on a laptop with one thread (Qiskit Aer 0.17), about
    1.3-2x what was measured on Kingston for GHZ and QFT circuits.
    """

    if simulation_method(active_count) == "density_matrix":
        # One pass over the circuit, whatever the shots. About 0.3 s to set
        # up, then each gate costs ~3x more per extra qubit. Measured (QFT,
        # 10,000 shots): 8 active, 651 gates, 0.40 s; 9 active, 888 gates,
        # 0.74 s; 10 active, 1,158 gates, 2.00 s; 11 active, 1,345 gates,
        # 6.30 s. This estimate gives 0.63, 1.29, 3.64 and 10.9 s.
        return 0.4 + gates * 1.0e-3 * 2.8 ** (max(active_count, 7) - 9)

    # Statevector with noise samples one trajectory per shot; each qubit
    # doubles it. Measured: 12 active, 80 gates, 1,000 shots, 4.3 s;
    # 12 active, 1,734 gates, 1,000 shots, 59 s.
    return 0.4 + gates * shots * 1.0e-5 * 2 ** (active_count - 9)


def estimated_run_seconds(active_count, gates, shots):
    """Estimated seconds for one noisy run on the server."""

    return _laptop_seconds(active_count, gates, shots) * SERVER_SLOWDOWN


def _shots_that_fit(active_count, gates):
    """Most shots a statevector run can take within the budget."""

    per_shot = _laptop_seconds(active_count, gates, 1) - 0.4
    budget = RUN_TIME_BUDGET_SECONDS / SERVER_SLOWDOWN - 0.4
    return int(budget / per_shot) if per_shot > 0 and budget > 0 else 0


def run_noisy(chip, fitted, usable, active, shots, seed=None):
    """Counts (Qiskit order) from the chip's noise on the active qubits only."""

    from qiskit_aer import AerSimulator
    from qiskit_aer.noise import NoiseModel

    active_chip = [usable[position] for position in active]
    small = compact_circuit(fitted, active)
    target = build_target(chip, active_chip)
    noise_model = NoiseModel.from_backend(_chip_backend(target, f"{chip['id']}-active"))
    method = simulation_method(len(active))

    simulator = AerSimulator(method=method, noise_model=noise_model, max_parallel_threads=RUN_THREADS)
    options = {"shots": shots}
    if seed is not None:
        options["seed_simulator"] = seed

    result = simulator.run(small, **options).result()
    return result.get_counts(), method


def ideal_probabilities(circuit, qubits):
    """Perfect probabilities of the original circuit, app order (qubit 0 = MSB)."""

    from qiskit.quantum_info import Statevector

    state = Statevector.from_instruction(apply_operations_qiskit(circuit, qubits)).data
    state = reverse_statevector_qubit_order(np.asarray(state, dtype=complex), qubits)
    probabilities = np.abs(state) ** 2
    probabilities = probabilities / probabilities.sum()
    return [float(value) for value in probabilities]


def match_score(ideal, counts, qubits):
    """100 × (1 − total variation distance) between perfect and noisy results."""

    shots = sum(counts.values()) or 1
    measured = np.zeros(2 ** qubits)

    for bitstring, count in counts.items():
        measured[int(bitstring, 2)] += count / shots

    distance = 0.5 * float(np.abs(np.asarray(ideal) - measured).sum())
    return round(100 * (1 - distance), 1), measured


def run_refusal(qubits, active_count, gates, shots):
    """Why a noisy run won't start, or None."""

    if qubits > MAX_RUN_QUBITS:
        return (
            f"Runs with this chip's noise are limited to {MAX_RUN_QUBITS} circuit "
            f"qubits; this circuit has {qubits}. The fit above still shows how it lands on the chip."
        )

    if active_count > MAX_RUN_ACTIVE_QUBITS:
        return (
            f"On this chip the circuit needs {active_count} qubits once it is routed, "
            f"and runs with the chip's noise are limited to {MAX_RUN_ACTIVE_QUBITS}. "
            "Try a smaller chip or fewer qubits."
        )

    if shots > MAX_RUN_SHOTS:
        return f"Runs with this chip's noise are limited to {MAX_RUN_SHOTS:,} shots. Pick fewer shots."

    if estimated_run_seconds(active_count, gates, shots) > RUN_TIME_BUDGET_SECONDS:
        circuit = f"this fitted circuit ({active_count} chip qubits, {gates:,} gates)"

        if simulation_method(active_count) == "density_matrix":
            # One pass over the circuit: fewer shots wouldn't help.
            return (
                f"{circuit[0].upper()}{circuit[1:]} would take too long to simulate with the "
                "chip's noise, whatever the number of shots. Try fewer gates or fewer qubits."
            )

        fewer = _shots_that_fit(active_count, gates)
        hint = (
            f"Try {fewer // 100 * 100:,} shots or fewer"
            if fewer >= 100
            else "Try fewer gates or fewer qubits"
        )
        return f"With {shots:,} shots {circuit} would take too long to simulate with the chip's noise. {hint}."

    return None


# ============================================================
# REQUEST
# ============================================================

def chip_view(payload):
    """Handle one /chip-view request. Raises EngineInputError for the learner's mistakes."""

    if not _slots.acquire(blocking=False):
        raise EngineInputError(BUSY_MESSAGE, 503)

    try:
        return _chip_view(payload)
    finally:
        _slots.release()


def _chip_view(payload):
    if not isinstance(payload, dict):
        fail("Invalid request.")

    chip = load_chip(payload.get("chip"))

    qubits = _parse_count(payload.get("qubits", 1), "Qubit count", 1, MAX_FIT_QUBITS)

    if qubits > len(usable_qubits(chip)):
        fail(
            f"This circuit has {qubits} qubits, but {chip['name']} has only "
            f"{len(usable_qubits(chip))} working qubits. Pick a bigger chip."
        )

    shots = _parse_count(payload.get("shots", 4096), "Shots", 1, 100_000)
    run = payload.get("run", False)

    if not isinstance(run, bool):
        fail("run must be true or false.")

    circuit = normalize_circuit(payload.get("circuit", []), qubits)

    if not any(operation["gate"] != "M" for operation in circuit):
        fail("The circuit is empty. Add some gates first.")

    _check_supported(circuit)

    started = time.perf_counter()
    summary, fitted, usable, active = fit_circuit(chip, circuit, qubits)
    summary["fitTimeMs"] = round((time.perf_counter() - started) * 1000, 1)

    response = {
        "success": True,
        "chip": chip["id"],
        "chipName": chip["name"],
        "qubits": qubits,
        "fit": summary,
        "run": None,
        "runSkipped": None,
    }

    if not run:
        return response

    refusal = run_refusal(qubits, len(active), summary["after"]["gates"], shots)

    if refusal:
        response["runSkipped"] = refusal
        return response

    started = time.perf_counter()
    raw_counts, method = run_noisy(chip, fitted, usable, active, shots)
    # Aer puts qubit 0 rightmost; flip to the app convention.
    counts = normalize_counts_bit_order(raw_counts, reverse_bits=True)
    ideal = ideal_probabilities(circuit, qubits)
    score, measured = match_score(ideal, counts, qubits)

    response["run"] = {
        "shots": shots,
        "counts": counts,
        "probabilities": [float(value) for value in measured],
        "idealProbabilities": ideal,
        "match": score,
        "method": method,
        "activeQubits": len(active),
        "runTimeMs": round((time.perf_counter() - started) * 1000, 1),
        # Compare with runTimeMs to check SERVER_SLOWDOWN on a new server.
        "estimatedMs": round(1000 * estimated_run_seconds(len(active), summary["after"]["gates"], shots)),
    }

    return response

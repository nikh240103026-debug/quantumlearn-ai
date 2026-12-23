"""
Tests for the Real chip view (chip_view.py, POST /chip-view).

Run:  .venv/Scripts/python.exe test_chip_view.py      (from quantum-api/)
Also collected by pytest if it is installed.
"""

import json
import math
import sys
import traceback
import warnings
from collections import deque
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

warnings.filterwarnings("ignore")

import chip_view as cv  # noqa: E402
from engine import EngineInputError, normalize_circuit  # noqa: E402

CHIPS = list(cv.chip_index())
# An error at or above this marks a broken qubit or connection.
BROKEN = 0.5


def op(gate, qubit, column, **extra):
    return {"id": f"{gate}-{qubit}-{column}", "gate": gate, "qubit": qubit, "column": column, **extra}


def cx(control, target, column):
    return op("X", target, column, controls=[control])


def chain(n):
    """H then CNOTs along a line: q0-q1-...-q(n-1)."""
    return [op("H", 0, 0)] + [cx(q, q + 1, q + 1) for q in range(n - 1)]


def ring(n):
    """A chain plus a CNOT joining its two ends."""
    return chain(n) + [cx(n - 1, 0, n)]


def qft(n):
    ops, column = [], 0
    for target in range(n):
        ops.append(op("H", target, column))
        column += 1
        for control in range(target + 1, n):
            ops.append(op("P", target, column, controls=[control], params=[math.pi / 2 ** (control - target)]))
            column += 1
    for q in range(n // 2):
        ops.append(op("SWAP", q, column, target2=n - 1 - q))
        column += 1
    return ops


def fit(chip_id, circuit, qubits):
    return cv.fit_circuit(cv.load_chip(chip_id), normalize_circuit(circuit, qubits), qubits)


def view(chip_id, circuit, qubits, **extra):
    return cv.chip_view({"chip": chip_id, "qubits": qubits, "circuit": circuit, **extra})


def expect_error(payload, text, code=400):
    try:
        cv.chip_view(payload)
    except EngineInputError as error:
        assert text.lower() in error.message.lower(), (text, error.message)
        assert error.code == code, (code, error.code)
        return
    raise AssertionError(f"expected an error containing {text!r}")


def fitted_ideal_probabilities(fitted, active, qubits):
    """Noise-free probabilities of the fitted circuit (active qubits only), app order."""

    from qiskit import QuantumCircuit
    from qiskit.quantum_info import Statevector

    small = cv.compact_circuit(fitted, active)
    gates = QuantumCircuit(small.num_qubits)
    measured = {}

    for instruction in small.data:
        positions = [small.find_bit(bit).index for bit in instruction.qubits]
        if instruction.operation.name == "measure":
            measured[small.find_bit(instruction.clbits[0]).index] = positions[0]
        else:
            gates.append(instruction.operation, positions)

    assert sorted(measured) == list(range(qubits)), measured
    # qargs[k] holds clbit k, i.e. circuit qubit k; Qiskit puts qargs[0] lowest.
    little = Statevector.from_instruction(gates).probabilities([measured[k] for k in range(qubits)])
    app = np.zeros(2 ** qubits)

    for index, probability in enumerate(little):
        bits = [(index >> k) & 1 for k in range(qubits)]
        app[sum(bit << (qubits - 1 - k) for k, bit in enumerate(bits))] += probability

    return app


# ------------------------------------------------------------------
# Chip files
# ------------------------------------------------------------------

def test_every_chip_file_loads_and_is_whole():
    listing = json.loads((cv.CHIPS_DIR / "index.json").read_text(encoding="utf-8"))
    files = sorted(path.stem for path in cv.CHIPS_DIR.glob("*.json") if path.stem != "index")
    assert sorted(entry["id"] for entry in listing["chips"]) == files
    assert [entry["qubits"] for entry in listing["chips"]] == sorted(entry["qubits"] for entry in listing["chips"])

    for chip_id in CHIPS:
        chip = cv.load_chip(chip_id)
        n = chip["qubits"]
        left_out = set(chip["skipped"]["qubits"])
        usable = cv.usable_qubits(chip)

        assert chip["id"] == chip_id and chip["source"]["license"] == "Apache-2.0"
        assert len(chip["qubitData"]) == n and len(chip["positions"]) == n
        assert chip["twoQubitGate"] in chip["nativeGates"]
        assert chip_view_index_matches(chip)

        for q in usable:
            data = chip["qubitData"][q]
            assert "broken" not in data, (chip_id, q)
            assert data["t1"] > 0 and data["t2"] > 0, (chip_id, q)
            assert 0 <= data["readoutError"] < BROKEN, (chip_id, q)
            for gate in ("sx", "x"):
                assert 0 <= data["gates"][gate]["error"] < BROKEN, (chip_id, q, gate)

        for q in left_out:
            assert chip["qubitData"][q].get("broken"), (chip_id, q)

        pairs = set()
        for link in chip["connections"]:
            a, b = link["from"], link["to"]
            assert a not in left_out and b not in left_out, (chip_id, a, b)
            assert link["error"] is not None and 0 <= link["error"] < BROKEN, (chip_id, a, b)
            assert link["duration"] > 0
            (xa, ya), (xb, yb) = chip["positions"][a], chip["positions"][b]
            assert abs(xa - xb) + abs(ya - yb) == 1, (chip_id, a, b)
            pairs.add(tuple(sorted((a, b))))

        # The working map is in one piece.
        neighbours = {q: set() for q in usable}
        for a, b in pairs:
            neighbours[a].add(b)
            neighbours[b].add(a)
        seen, queue = {usable[0]}, deque([usable[0]])
        while queue:
            for nxt in neighbours[queue.popleft()]:
                if nxt not in seen:
                    seen.add(nxt)
                    queue.append(nxt)
        assert seen == set(usable), (chip_id, set(usable) - seen)
        assert len({tuple(p) for p in chip["positions"]}) == n


def chip_view_index_matches(chip):
    entry = cv.chip_index()[chip["id"]]
    return entry["qubits"] == chip["qubits"] and entry["name"] == chip["name"]


def test_miami_is_a_square_grid():
    chip = cv.load_chip("miami")
    all_pairs = {tuple(sorted((link["from"], link["to"]))) for link in chip["connections"]}
    all_pairs |= {tuple(pair) for pair in chip["skipped"]["connectionPairs"]}
    expected = {(q, q + 1) for q in range(120) if (q + 1) % 10} | {(q, q + 10) for q in range(110)}
    assert all_pairs == expected


def test_unknown_chip_ids_are_refused():
    for bad in ("../engine", "chips/manila", "MANILA", "", None, 5, "index"):
        expect_error({"chip": bad, "qubits": 2, "circuit": chain(2)}, "unknown chip")


# ------------------------------------------------------------------
# Fitting
# ------------------------------------------------------------------

def test_two_qubit_gates_sit_on_real_connections():
    circuits = [(chain(4), 4), (ring(5), 5), (qft(5), 5), (qft(8), 8), (chain(12), 12)]
    for chip_id in CHIPS:
        chip = cv.load_chip(chip_id)
        directed = {(link["from"], link["to"]) for link in chip["connections"]}
        for circuit, qubits in circuits:
            if qubits > len(cv.usable_qubits(chip)):
                continue
            summary, fitted, usable, _ = fit(chip_id, circuit, qubits)
            for instruction in fitted.data:
                if instruction.operation.name in ("barrier", "measure"):
                    continue
                pair = tuple(usable[fitted.find_bit(bit).index] for bit in instruction.qubits)
                assert instruction.operation.name in chip["nativeGates"], (chip_id, instruction.operation.name)
                if len(pair) == 2:
                    assert pair in directed, (chip_id, pair)
            for a, b in summary["connections"]:
                assert (a, b) in directed or (b, a) in directed
            assert set(summary["routingQubits"]) <= set(summary["activeQubits"])
            assert not set(summary["activeQubits"]) & set(chip["skipped"]["qubits"])


def test_fitted_circuit_keeps_the_probabilities():
    cases = [
        ("manila", [op("X", 0, 0)], 3),                     # lopsided: catches a reversed bit order
        ("manila", ring(5), 5),                             # needs SWAPs, qubits move
        ("lagos", qft(5), 5),
        ("kingston", qft(5) + [op("X", 1, 99)], 5),
        ("miami", [op("H", 0, 0), op("RY", 2, 0, params=[0.7]), cx(0, 3, 1), cx(2, 3, 2), op("T", 3, 3)], 4),
    ]
    from chip_view import ideal_probabilities

    moved = False
    for chip_id, circuit, qubits in cases:
        summary, fitted, usable, active = fit(chip_id, circuit, qubits)
        expected = np.asarray(ideal_probabilities(normalize_circuit(circuit, qubits), qubits))
        actual = fitted_ideal_probabilities(fitted, active, qubits)
        assert np.allclose(actual, expected, atol=1e-9), (chip_id, actual, expected)
        moved |= summary["swaps"] > 0 and any(row["start"] != row["end"] for row in summary["layout"])

    # X on q0 only: everything in |100>, qubit 0 leftmost.
    lopsided = ideal_probabilities(normalize_circuit([op("X", 0, 0)], 3), 3)
    assert lopsided[0b100] == 1.0
    assert moved, "one case should move qubits with SWAPs"


def test_noisy_counts_use_the_app_bit_order():
    result = view("guadalupe", [op("X", 0, 0)], 3, run=True, shots=2000)
    counts = result["run"]["counts"]
    assert max(counts, key=counts.get) == "100", counts
    assert result["run"]["idealProbabilities"][0b100] == 1.0
    assert 50 < result["run"]["match"] <= 100


def test_swaps_follow_the_chip_layout():
    # A line on a line chip, and a square on a square grid: nothing to route.
    assert fit("manila", chain(5), 5)[0]["swaps"] == 0
    assert fit("miami", ring(4), 4)[0]["swaps"] == 0
    # Joining the two ends of Manila's line needs at least one SWAP;
    # heavy-hex has no four-qubit loops either.
    assert fit("manila", ring(5), 5)[0]["swaps"] >= 1
    assert fit("kingston", ring(4), 4)[0]["swaps"] >= 1


def test_drawn_swaps_are_not_counted_as_added():
    circuit = [op("H", 0, 0), op("SWAP", 0, 1, target2=1), cx(1, 2, 2)]
    summary = fit("manila", circuit, 3)[0]
    assert summary["swaps"] == 0, summary


def test_before_and_after_numbers():
    summary = fit("manila", ring(5), 5)[0]
    before, after = summary["before"], summary["after"]
    # A SWAP is three CNOTs; the optimizer may cancel some against the circuit's own.
    assert before["twoQubitGates"] < after["twoQubitGates"] <= before["twoQubitGates"] + 3 * summary["swaps"]
    assert after["depth"] > before["depth"]
    # Same circuit, every qubit connected: no SWAPs needed.
    assert before["twoQubitGates"] == 5
    # Routing passes through neighbours: on a line, a 5-qubit ring uses 5 qubits, none extra.
    assert len(summary["activeQubits"]) == 5


def test_same_circuit_same_fit():
    for chip_id, circuit, qubits in (("kingston", qft(8), 8), ("miami", qft(6), 6), ("manila", ring(5), 5)):
        first = view(chip_id, circuit, qubits)["fit"]
        second = view(chip_id, circuit, qubits)["fit"]
        first.pop("fitTimeMs")
        second.pop("fitTimeMs")
        assert first == second, chip_id


# ------------------------------------------------------------------
# Noisy run
# ------------------------------------------------------------------

def test_active_qubits_match_the_whole_chip():
    from qiskit_aer import AerSimulator
    from qiskit_aer.noise import NoiseModel

    chip = cv.load_chip("guadalupe")
    circuit = [op("H", 0, 0), cx(0, 1, 1), op("RY", 2, 1, params=[1.1]), cx(1, 2, 2), cx(2, 3, 3), op("SX", 3, 4)]
    summary, fitted, usable, active = fit("guadalupe", circuit, 4)
    shots = 40_000

    fast, _ = cv.run_noisy(chip, fitted, usable, active, shots, seed=5)

    target, _ = cv.fit_target(chip)
    whole_model = NoiseModel.from_backend(cv._chip_backend(target, "whole-chip"))
    whole = AerSimulator(method="density_matrix", noise_model=whole_model).run(fitted, shots=shots, seed_simulator=6).result().get_counts()

    keys = set(fast) | set(whole)
    distance = 0.5 * sum(abs(fast.get(k, 0) - whole.get(k, 0)) / shots for k in keys)
    assert distance < 0.02, distance


def test_method_by_active_qubits():
    assert cv.simulation_method(10) == "density_matrix"
    assert cv.simulation_method(11) == "statevector"
    assert cv.simulation_method(12) == "statevector"
    assert view("manila", chain(2), 2, run=True, shots=500)["run"]["method"] == "density_matrix"


def test_density_matrix_when_routing_adds_qubits():
    # 8-qubit circuits that route through 9 or 10 Miami qubits run as a
    # density matrix (statevector with noise would be ~50x slower).
    import random

    rng = random.Random(3)
    for _ in range(40):
        circuit = []
        for k in range(30):
            control, target = rng.sample(range(8), 2)
            circuit.append(cx(control, target, k))
        result = view("miami", circuit, 8, run=True, shots=2000)
        if len(result["fit"]["activeQubits"]) > 8:
            break
    else:
        raise AssertionError("no 8-qubit circuit needed more than 8 Miami qubits")

    run = result["run"]
    assert result["runSkipped"] is None
    assert run["method"] == "density_matrix" and run["activeQubits"] in (9, 10)
    assert sum(run["counts"].values()) == 2000 and 0 < run["match"] <= 100


def test_time_estimates_stay_above_measurements():
    # Laptop, one thread, Kingston QFT/GHZ: (active qubits, gates, shots, seconds).
    measured = [
        (8, 651, 10_000, 0.40),
        (9, 888, 10_000, 0.74),
        (10, 1158, 10_000, 2.00),
        (12, 80, 1_000, 4.25),
        (12, 80, 10_000, 35.2),
        (12, 1734, 1_000, 59.4),
    ]
    for active, gates, shots, seconds in measured:
        estimate = cv._laptop_seconds(active, gates, shots)
        assert seconds <= estimate <= 3 * seconds, (active, gates, shots, estimate, seconds)

    # A density matrix makes one pass: shots don't change the estimate.
    assert cv._laptop_seconds(10, 500, 100) == cv._laptop_seconds(10, 500, 10_000)


def test_default_slowdown_covers_render():
    import os

    if "CHIP_RUN_SLOWDOWN" not in os.environ:
        assert cv.SERVER_SLOWDOWN == 30
    if "CHIP_RUN_THREADS" not in os.environ:
        assert cv.RUN_THREADS == 1

    # Measured on Render's free instance, 2026-12-23, 4,096 shots:
    # (active qubits, gates, seconds). Every one stays within its estimate.
    render = [(8, 251, 13.1), (8, 524, 10.3), (8, 651, 13.1), (9, 166, 13.0), (9, 251, 18.9), (10, 246, 28.6)]
    slowdown = cv.SERVER_SLOWDOWN
    cv.SERVER_SLOWDOWN = 30.0
    try:
        for active, gates, seconds in render:
            assert cv.estimated_run_seconds(active, gates, 4096) >= seconds, (active, gates, seconds)
        # The 10-qubit one (28.6 s) is now refused, being so close to 30 s.
        assert cv.run_refusal(8, 10, 246, 4096) is not None
        assert cv.run_refusal(8, 9, 251, 4096) is None
    finally:
        cv.SERVER_SLOWDOWN = slowdown


def test_match_score():
    score, measured = cv.match_score([0.5, 0, 0, 0.5], {"00": 50, "11": 50}, 2)
    assert score == 100.0 and measured.tolist() == [0.5, 0, 0, 0.5]
    score, _ = cv.match_score([0.5, 0, 0, 0.5], {"01": 100}, 2)
    assert score == 0.0
    score, _ = cv.match_score([1, 0], {"0": 90, "1": 10}, 1)
    assert score == 90.0


# ------------------------------------------------------------------
# Limits
# ------------------------------------------------------------------

def test_limits_have_messages():
    expect_error({"chip": "kingston", "qubits": 13, "circuit": chain(2)}, "between 1 and 12")
    expect_error({"chip": "manila", "qubits": 6, "circuit": chain(6)}, "has only 5 working qubits")
    expect_error({"chip": "manila", "qubits": 2, "circuit": []}, "empty")
    expect_error({"chip": "manila", "qubits": 2, "circuit": [op("M", 0, 0)]}, "empty")
    expect_error({"chip": "manila", "qubits": 2, "circuit": chain(2), "run": "yes"}, "true or false")
    expect_error({"chip": "manila", "qubits": 2, "circuit": chain(2), "shots": 100001}, "between 1 and 100000")
    expect_error({"chip": "manila", "qubits": 2, "circuit": [op("H", 0, 0), op("RESET", 0, 1)]}, "RESET")
    expect_error(
        {"chip": "manila", "qubits": 2, "circuit": [op("H", 0, 0), op("M", 0, 1), op("X", 1, 2, condition={"qubit": 0, "value": 1})]},
        "classically conditioned",
    )
    expect_error({"chip": "manila", "qubits": 2, "circuit": [op("H", 0, 0), op("M", 0, 1), op("X", 0, 2)]}, "mid-circuit")

    # Final measurements are fine.
    assert view("manila", chain(2) + [op("M", 0, 5), op("M", 1, 5)], 2)["fit"]["swaps"] == 0

    nine = view("guadalupe", chain(9), 9, run=True, shots=100)
    assert nine["run"] is None and "limited to 8 circuit qubits" in nine["runSkipped"]
    assert nine["fit"]["after"]["twoQubitGates"] == 8

    shots = view("manila", chain(2), 2, run=True, shots=10_001)
    assert shots["run"] is None and "10,000 shots" in shots["runSkipped"]

    assert "limited to 12" in cv.run_refusal(8, 13, 100, 100)

    slowdown = cv.SERVER_SLOWDOWN
    cv.SERVER_SLOWDOWN = 10.0  # a fixed value, so these cases don't move with the default
    try:
        # Statevector (11-12 active qubits): fewer shots help, unless even
        # 100 shots wouldn't fit (12 qubits, 2,000 gates: only 16 would).
        statevector = cv.run_refusal(8, 12, 2000, 10_000)
        assert "too long" in statevector and "Try fewer gates or fewer qubits" in statevector
        # 11 qubits, 300 gates: 300 x 1e-5 s x 4 = 0.012 s per shot, so 216 shots fit in 2.6 s.
        assert "Try 200 shots or fewer" in cv.run_refusal(8, 11, 300, 10_000)
        # Density matrix: shots don't matter, so the message doesn't suggest them.
        dense = cv.run_refusal(8, 10, 1158, 10_000)
        assert "whatever the number of shots" in dense and "shots or fewer" not in dense
        assert cv.run_refusal(8, 10, 1158, 100) == dense
        assert cv.run_refusal(8, 10, 900, 10_000) is None
        assert cv.run_refusal(8, 9, 2500, 10_000) is None
        assert cv.run_refusal(8, 8, 2000, 10_000) is None
        assert cv.run_refusal(2, 2, 10, 10_000) is None
    finally:
        cv.SERVER_SLOWDOWN = slowdown


def test_busy_when_two_requests_run():
    taken = [cv._slots.acquire(blocking=False) for _ in range(cv.MAX_CONCURRENT_REQUESTS)]
    try:
        assert all(taken)
        expect_error({"chip": "manila", "qubits": 2, "circuit": chain(2)}, "busy", code=503)
    finally:
        for _ in taken:
            cv._slots.release()
    assert view("manila", chain(2), 2)["success"]


def test_target_cache_is_shared_across_threads():
    import threading

    cv._fit_targets.pop("lagos", None)
    seen = []

    def build():
        seen.append(id(cv.fit_target(cv.load_chip("lagos"))[0]))

    threads = [threading.Thread(target=build) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert len(set(seen)) == 1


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

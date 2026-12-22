"""
Build the saved chip files in quantum-api/chips/ from the fake backends in
qiskit-ibm-runtime (published calibration snapshots of real IBM chips).

The service and the web app only read the JSON this writes. They never
import qiskit-ibm-runtime, so it stays out of requirements.txt. Run this in
a separate, temporary virtual environment, never in the service's .venv:

    python -m venv <temp>/chipvenv
    <temp>/chipvenv/Scripts/python -m pip install qiskit-ibm-runtime
    <temp>/chipvenv/Scripts/python quantum-api/tools/build_chip_files.py

Broken parts are left out: a qubit whose T1/T2 or single-qubit gate or
readout error is missing, or whose error is 0.5 or higher, and any
connection whose error is missing or 0.5 or higher (or that touches a
left-out qubit). A qubit whose connections are all broken is cut off from
the rest of the chip, so it is left out too. Each file records what was
skipped.
"""

import json
import math
import sys
import warnings
from collections import deque
from importlib.metadata import version
from pathlib import Path

warnings.filterwarnings("ignore")

from qiskit_ibm_runtime import fake_provider  # noqa: E402

OUT_DIR = Path(__file__).resolve().parent.parent / "chips"

FORMAT = 1
BROKEN_ERROR = 0.5
SINGLE_QUBIT_GATES = ("id", "rz", "sx", "x")
# Instructions that are not gates a learner's circuit is built from.
NOT_NATIVE = {"measure", "measure_2", "reset", "delay", "if_else", "for_loop", "switch_case", "while_loop", "box"}

CHIPS = [
    {
        "id": "manila",
        "fake": "FakeManilaV2",
        "name": "IBM Manila",
        "summary": "Five qubits in one line: each qubit can only work with the qubits right next to it.",
        "layout": "line",
    },
    {
        "id": "lagos",
        "fake": "FakeLagosV2",
        "name": "IBM Lagos",
        "summary": "Seven qubits in an H shape, so the map branches.",
        "layout": "qiskit",
    },
    {
        "id": "guadalupe",
        "fake": "FakeGuadalupeV2",
        "name": "IBM Guadalupe",
        "summary": "Sixteen qubits: a ring of twelve with four short branches.",
        "layout": "qiskit",
    },
    {
        "id": "miami",
        "fake": "FakeMiami",
        "name": "IBM Miami",
        "summary": "A 120-qubit IBM Nighthawk chip: a square grid where most qubits have four neighbours.",
        "layout": "grid",
    },
    {
        "id": "kingston",
        "fake": "FakeKingston",
        "name": "IBM Kingston",
        "summary": "A current 156-qubit IBM Heron chip: rows joined by bridges, so most qubits have only two or three neighbours.",
        "layout": "heavy-hex-rows",
    },
]

# [row, column] drawing coordinates that Qiskit's plot_gate_map uses.
QISKIT_COORDINATES = {
    7: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 0], [2, 1], [2, 2]],
    16: [
        [1, 0], [1, 1], [2, 1], [3, 1], [1, 2], [3, 2], [0, 3], [1, 3],
        [3, 3], [4, 3], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [1, 6],
    ],
}


def sig(value, digits=6):
    """Round to significant digits so the files stay small."""
    if value is None:
        return None
    value = float(value)
    if value == 0 or not math.isfinite(value):
        return 0.0 if value == 0 else None
    return round(value, digits - 1 - int(math.floor(math.log10(abs(value)))))


def connected(nodes, edges):
    nodes = set(nodes)
    if not nodes:
        return True
    adjacency = {node: set() for node in nodes}
    for a, b in edges:
        if a in nodes and b in nodes:
            adjacency[a].add(b)
            adjacency[b].add(a)
    start = next(iter(nodes))
    seen = {start}
    queue = deque([start])
    while queue:
        for neighbour in adjacency[queue.popleft()]:
            if neighbour not in seen:
                seen.add(neighbour)
                queue.append(neighbour)
    return seen == nodes


def positions_for(layout, num_qubits, pairs):
    """[x, y] per qubit, so that every connection joins neighbouring dots."""

    if layout == "line":
        return [[q, 0] for q in range(num_qubits)]

    if layout == "qiskit":
        return [[col, row] for row, col in QISKIT_COORDINATES[num_qubits]]

    if layout == "grid":
        width = min(b for a, b in pairs if a == 0 and b > 1)
        rows = num_qubits // width
        expected = {(q, q + 1) for q in range(num_qubits) if (q + 1) % width} | {
            (q, q + width) for q in range(num_qubits - width)
        }
        if rows * width != num_qubits or set(pairs) != expected:
            raise SystemExit(f"Not a complete {rows}x{width} square grid; leave this chip out.")
        print(f"  square grid check: {rows} rows x {width} columns, {len(expected)} couplers, complete")
        return [[q % width, q // width] for q in range(num_qubits)]

    if layout == "heavy-hex-rows":
        # Rows are runs of consecutive qubit numbers; the single qubits
        # between two runs are bridges, drawn under their upper neighbour.
        edge_set = set(pairs)
        runs, run = [], [0]
        for q in range(1, num_qubits):
            if (q - 1, q) in edge_set:
                run.append(q)
            else:
                runs.append(run)
                run = [q]
        runs.append(run)

        positions = [None] * num_qubits
        row = 0
        for run in runs:
            if len(run) > 1:
                for x, q in enumerate(run):
                    positions[q] = [x, 2 * row]
                row += 1
        for run in runs:
            if len(run) == 1:
                q = run[0]
                above = [a if b == q else b for a, b in pairs if q in (a, b) and positions[a if b == q else b] is not None]
                upper = min(above, key=lambda n: positions[n][1])
                positions[q] = [positions[upper][0], positions[upper][1] + 1]
        return positions

    raise SystemExit(f"Unknown layout {layout}")


def build(chip, package_version):
    backend = getattr(fake_provider, chip["fake"])()
    target = backend.target
    n = backend.num_qubits

    props_file = next(Path(sys.modules[type(backend).__module__].__file__).parent.glob("props_*.json"))
    conf_file = next(Path(sys.modules[type(backend).__module__].__file__).parent.glob("conf_*.json"))
    props = json.loads(props_file.read_text())
    conf = json.loads(conf_file.read_text())

    snapshot = str(props.get("last_update_date") or "")[:10] or None
    processor = conf.get("processor_type") or {}
    processor_name = " ".join(
        str(part)
        for part in (
            processor.get("family"),
            f"r{processor['revision']}{processor.get('segment', '')}" if processor.get("revision") is not None else None,
        )
        if part
    ) or None

    native = sorted(name for name in target.operation_names if name not in NOT_NATIVE)
    two_qubit = [name for name in native if target.operation_from_name(name).num_qubits == 2]
    if len(two_qubit) != 1:
        raise SystemExit(f"{chip['id']}: expected one two-qubit gate, found {two_qubit}")
    two_qubit = two_qubit[0]

    # ---- qubits
    qubit_data, broken_qubits = [], []
    for q in range(n):
        qp = target.qubit_properties[q] if target.qubit_properties else None
        t1 = qp.t1 if qp else None
        t2 = qp.t2 if qp else None
        gates = {}
        problems = []
        for name in SINGLE_QUBIT_GATES:
            prop = target[name].get((q,)) if name in target else None
            if prop is None:
                problems.append(f"{name} missing")
                continue
            if prop.error is None or (name in ("sx", "x") and prop.error >= BROKEN_ERROR):
                problems.append(f"{name} error {prop.error}")
            gates[name] = {"error": sig(prop.error), "duration": sig((prop.duration or 0) * 1e9)}
        measure = target["measure"].get((q,))
        readout = measure.error if measure else None
        if readout is None or readout >= BROKEN_ERROR:
            problems.append(f"readout error {readout}")
        if t1 is None or t2 is None:
            problems.append("T1/T2 missing")

        entry = {
            "t1": sig(t1 * 1e6) if t1 else None,
            "t2": sig(t2 * 1e6) if t2 else None,
            "readoutError": sig(readout),
            "readoutLength": sig(measure.duration * 1e9) if measure and measure.duration else None,
            "gates": gates,
        }
        if qp and qp.frequency:
            entry["frequency"] = sig(qp.frequency / 1e9)
        if problems:
            entry["broken"] = "; ".join(problems)
            broken_qubits.append(q)
        qubit_data.append(entry)

    # ---- connections (directed, as the chip defines them)
    def working(pair, prop, left_out):
        return not (
            prop is None
            or prop.error is None
            or prop.error >= BROKEN_ERROR
            or pair[0] in left_out
            or pair[1] in left_out
        )

    # A working qubit whose every connection is broken is cut off from the
    # rest of the chip: keep only the largest connected part of the map.
    cut_off = []
    candidate_pairs = {tuple(sorted(pair)) for pair, prop in target[two_qubit].items() if working(pair, prop, broken_qubits)}
    remaining = [q for q in range(n) if q not in broken_qubits]
    parts = []
    while remaining:
        part = {remaining[0]}
        grew = True
        while grew:
            grew = False
            for a, b in candidate_pairs:
                if (a in part) != (b in part):
                    part |= {a, b}
                    grew = True
        parts.append(part)
        remaining = [q for q in remaining if q not in part]
    main_part = max(parts, key=len)
    for q in range(n):
        if q not in broken_qubits and q not in main_part:
            cut_off.append(q)
            qubit_data[q]["broken"] = "cut off: none of its connections work"

    left_out = set(broken_qubits) | set(cut_off)
    connections, skipped_connections = [], []
    for (a, b), prop in sorted(target[two_qubit].items()):
        if not working((a, b), prop, left_out):
            skipped_connections.append([a, b])
            continue
        connections.append({"from": a, "to": b, "error": sig(prop.error), "duration": sig((prop.duration or 0) * 1e9)})

    all_pairs = sorted({tuple(sorted(pair)) for pair in target[two_qubit].keys()})
    working_pairs = sorted({tuple(sorted((c["from"], c["to"]))) for c in connections})
    skipped_pairs = sorted({tuple(sorted(pair)) for pair in skipped_connections})

    positions = positions_for(chip["layout"], n, all_pairs)
    for a, b in all_pairs:
        (xa, ya), (xb, yb) = positions[a], positions[b]
        if abs(xa - xb) + abs(ya - yb) != 1:
            raise SystemExit(f"{chip['id']}: connection {a}-{b} does not join neighbouring dots")
    if len({tuple(p) for p in positions}) != n:
        raise SystemExit(f"{chip['id']}: two qubits share a position")

    usable = [q for q in range(n) if q not in left_out]
    if not connected(usable, working_pairs):
        raise SystemExit(f"{chip['id']}: the working part of the map is not in one piece")

    degrees = [sum(q in pair for pair in working_pairs) for q in usable]
    print(
        f"  {chip['id']}: {n} qubits, {len(working_pairs)} working couplers, "
        f"skipped {len(broken_qubits)} broken qubits {broken_qubits}, {len(cut_off)} cut-off qubits {cut_off} "
        f"and {len(skipped_pairs)} couplers ({len(skipped_connections)} directed entries); degrees {sorted(set(degrees))}"
    )

    return {
        "format": FORMAT,
        "id": chip["id"],
        "name": chip["name"],
        "fakeClass": chip["fake"],
        "processor": processor_name,
        "qubits": n,
        "summary": chip["summary"],
        "nativeGates": native,
        "twoQubitGate": two_qubit,
        "dt": sig(backend.dt * 1e9) if backend.dt else None,
        "snapshotDate": snapshot,
        "source": {
            "package": "qiskit-ibm-runtime",
            "version": package_version,
            "module": "qiskit_ibm_runtime.fake_provider",
            "class": chip["fake"],
            "license": "Apache-2.0",
        },
        "units": {"t1": "us", "t2": "us", "duration": "ns", "readoutLength": "ns", "frequency": "GHz", "dt": "ns"},
        "skipped": {
            "qubits": sorted(left_out),
            "brokenQubits": broken_qubits,
            "cutOffQubits": cut_off,
            "connections": len(skipped_pairs),
            "connectionPairs": [list(pair) for pair in skipped_pairs],
        },
        "positions": positions,
        "qubitData": qubit_data,
        "connections": connections,
    }


def main():
    package_version = version("qiskit-ibm-runtime")
    OUT_DIR.mkdir(exist_ok=True)
    index = []
    for chip in CHIPS:
        data = build(chip, package_version)
        (OUT_DIR / f"{chip['id']}.json").write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
        index.append(
            {
                "id": data["id"],
                "name": data["name"],
                "qubits": data["qubits"],
                "summary": data["summary"],
                "processor": data["processor"],
                "fakeClass": data["fakeClass"],
                "snapshotDate": data["snapshotDate"],
                "skippedQubits": len(data["skipped"]["qubits"]),
                "skippedConnections": data["skipped"]["connections"],
            }
        )
    index.sort(key=lambda entry: entry["qubits"])
    (OUT_DIR / "index.json").write_text(
        json.dumps({"format": FORMAT, "source": f"qiskit-ibm-runtime {package_version}", "chips": index}, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(index)} chips to {OUT_DIR}")


if __name__ == "__main__":
    main()

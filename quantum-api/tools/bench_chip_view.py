"""
Time the Real chip view on every saved chip: fit and noisy-run times for a
Bell pair, a 5-qubit QFT, an 8-qubit QFT and a 12-qubit GHZ, plus the
process's peak memory. Use it to check the limits in chip_view.py on a new
machine (e.g. a Render shell):

    cd quantum-api && python tools/bench_chip_view.py [--threads 1] [--shots 4096]

--threads 1 limits Aer to one thread, closer to a small cloud instance.
"""

import argparse
import math
import os
import sys
import time
import warnings
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--threads", type=int, default=0)
parser.add_argument("--shots", type=int, default=4096)
parser.add_argument("--chips", default="")
args = parser.parse_args()

if args.threads:
    os.environ["OMP_NUM_THREADS"] = str(args.threads)

warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import chip_view  # noqa: E402


def peak_mb():
    try:
        import psutil

        info = psutil.Process().memory_info()
        peak = getattr(info, "peak_wset", None)
        if peak:
            return peak / 2**20
    except ImportError:
        pass
    try:
        import resource

        return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
    except ImportError:
        return float("nan")


def bell():
    return 2, [
        {"id": "h", "gate": "H", "qubit": 0, "column": 0},
        {"id": "cx", "gate": "X", "qubit": 1, "controls": [0], "column": 1},
    ]


def qft(n):
    ops, column = [], 0
    for target in range(n):
        ops.append({"id": f"h{target}", "gate": "H", "qubit": target, "column": column})
        column += 1
        for control in range(target + 1, n):
            ops.append(
                {
                    "id": f"p{target}{control}",
                    "gate": "P",
                    "qubit": target,
                    "controls": [control],
                    "params": [math.pi / 2 ** (control - target)],
                    "column": column,
                }
            )
            column += 1
    for q in range(n // 2):
        ops.append({"id": f"s{q}", "gate": "SWAP", "qubit": q, "target2": n - 1 - q, "column": column})
        column += 1
    return n, ops


def ghz(n):
    ops = [{"id": "h", "gate": "H", "qubit": 0, "column": 0}]
    ops += [{"id": f"c{q}", "gate": "X", "qubit": q + 1, "controls": [q], "column": q + 1} for q in range(n - 1)]
    return n, ops


CIRCUITS = {"Bell pair": bell(), "5-qubit QFT": qft(5), "8-qubit QFT": qft(8), "12-qubit GHZ": ghz(12)}


def main():
    chips = [c for c in chip_view.chip_index() if not args.chips or c in args.chips.split(",")]
    print(f"threads={args.threads or 'all'} shots={args.shots}")
    for chip_id in chips:
        chip = chip_view.load_chip(chip_id)
        started = time.perf_counter()
        chip_view.fit_target(chip)
        print(f"\n{chip['name']} ({chip['qubits']} qubits): target built in {1000 * (time.perf_counter() - started):.0f} ms")
        for label, (qubits, circuit) in CIRCUITS.items():
            if qubits > len(chip_view.usable_qubits(chip)):
                print(f"  {label:13s} too big for this chip")
                continue
            started = time.perf_counter()
            try:
                result = chip_view.chip_view({"chip": chip_id, "qubits": qubits, "circuit": circuit, "shots": args.shots, "run": True})
            except chip_view.EngineInputError as error:
                print(f"  {label:13s} refused: {error.message}")
                continue
            total = time.perf_counter() - started
            fit = result["fit"]
            line = (
                f"  {label:13s} fit {fit['fitTimeMs']:7.0f} ms | depth {fit['before']['depth']:4d} -> {fit['after']['depth']:4d}"
                f" | 2q {fit['before']['twoQubitGates']:3d} -> {fit['after']['twoQubitGates']:3d} | swaps {fit['swaps']:3d}"
                f" | chip qubits {len(fit['activeQubits']):2d}"
            )
            if result["run"]:
                run = result["run"]
                line += f" | run {run['runTimeMs']:7.0f} ms ({run['method']}) | match {run['match']:5.1f}%"
            else:
                line += f" | no run: {result['runSkipped'][:60]}"
            print(line + f" | total {total:5.2f} s | peak {peak_mb():5.0f} MB")


if __name__ == "__main__":
    main()

# Saved chip data

One JSON file per chip, used by the Quantum Lab's "Real chip" tab. The
Python service (`chip_view.py`, `POST /chip-view`) and the web app
(`src/lib/quantum/chips.ts`) read these same files, so there is only one copy.
`index.json` lists the chips; nothing else is ever loaded.

This is saved calibration data, not a live connection: the Lab simulates a
circuit with these error rates. Nothing runs on real hardware.

## Source

- Package: `qiskit-ibm-runtime` 0.53.0, module `qiskit_ibm_runtime.fake_provider`
  (`FakeManilaV2`, `FakeLagosV2`, `FakeGuadalupeV2`, `FakeMiami`, `FakeKingston`).
  These are snapshots of real IBM Quantum chips that IBM publishes with the package.
- Licence: Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0).
  Copyright IBM and the Qiskit contributors. The files here are derived data
  (rounded to 6 significant figures, broken parts removed).
- Snapshot date: each file's `snapshotDate` (the `last_update_date` of the
  package's calibration file).

## Rebuilding

`quantum-api/tools/build_chip_files.py` writes every file. Run it in a separate,
temporary virtual environment with `qiskit-ibm-runtime` installed, never in
the service's `.venv` (the service does not need that package):

```bash
python -m venv <temp>/chipvenv
<temp>/chipvenv/Scripts/python -m pip install qiskit-ibm-runtime
<temp>/chipvenv/Scripts/python quantum-api/tools/build_chip_files.py
```

## What was left out

A qubit is left out when its T1/T2, single-qubit gate error or readout error
is missing, or an error is 0.5 or higher; a connection is left out when its
error is missing or 0.5 or higher, or it touches a left-out qubit. A qubit
whose connections are all broken is cut off from the rest of the chip and is
left out too. Each file lists them under `skipped`.

| Chip | Qubits | Left-out qubits | Left-out connections |
| --- | --- | --- | --- |
| IBM Manila (Falcon r5.11L) | 5 | 0 | 0 |
| IBM Lagos (Falcon r5.11H) | 7 | 0 | 0 |
| IBM Guadalupe (Falcon r4P) | 16 | 0 | 0 |
| IBM Miami (Nighthawk r1) | 120 | 0 | 7 |
| IBM Kingston (Heron r2) | 156 | 6 (5 broken: 96, 112, 113, 131, 146; 1 cut off: 120) | 12 |

## File format (`format: 1`)

- `id`, `name`, `fakeClass`, `processor`, `qubits`, `summary`, `snapshotDate`, `source`
- `nativeGates`: the chip's gates (`twoQubitGate` is the one two-qubit gate)
- `dt` (ns); `units` names every unit
- `positions`: `[x, y]` per qubit for drawing; every connection joins two dots
  one step apart
- `qubitData[q]`: `t1`, `t2` (µs), `readoutError`, `readoutLength` (ns),
  `frequency` (GHz, when known), `gates` (`id`, `rz`, `sx`, `x`: `error`,
  `duration` in ns); `broken` says why a left-out qubit was left out
- `connections`: working two-qubit connections as the chip defines them,
  one entry per direction: `from`, `to`, `error`, `duration` (ns)
- `skipped`: `qubits`, `brokenQubits`, `cutOffQubits`, `connections` (count),
  `connectionPairs`

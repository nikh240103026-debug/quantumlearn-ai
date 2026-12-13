-- ============================================================================
-- DRAFT course: Quantum Programming & Advanced Computing (6 lessons).
--
-- Everything is inserted UNPUBLISHED. Have an expert check the lessons, then
-- publish them in Admin → Lessons and the course in Admin → Courses.
-- Running this again changes nothing that already exists.
-- ============================================================================

insert into public.courses (title, slug, description, level, is_published, created_at)
select 'Quantum Programming & Advanced Computing', 'quantum-programming-course',
       'Write, compile, simulate and benchmark quantum programs with Qiskit, Cirq and PennyLane.',
       'Intermediate', false, now() + interval '10 seconds'
where not exists (select 1 from public.courses where slug = 'quantum-programming-course');

with course as (
  select id from public.courses where slug = 'quantum-programming-course'
),
drafts (order_index, slug, title, description, duration_minutes, content) as (
  values
  (1, 'programming-with-qiskit', 'Programming with Qiskit',
   'Build circuits, run them with the Sampler and Estimator primitives, and read the results.', 30,
$md$# Programming with Qiskit

## Learning objectives

- Build a circuit with `QuantumCircuit`.
- Run it with the Sampler and Estimator primitives.
- Read Qiskit's bit order correctly.
- Use parameters to run one circuit at many angles.

## The workflow

Qiskit programs follow four steps:

1. **Map** the problem to circuits and observables.
2. **Optimize** the circuits for the target device (transpile).
3. **Execute** them with a primitive.
4. **Post-process** the results.

There are two primitives. The **Sampler** returns measured bit strings. The **Estimator** returns expectation values $\langle\psi|O|\psi\rangle$ of observables $O$.

## Building and sampling a circuit

```python
from qiskit import QuantumCircuit
from qiskit.primitives import StatevectorSampler

qc = QuantumCircuit(2)
qc.h(0)
qc.cx(0, 1)
qc.measure_all()

sampler = StatevectorSampler()
result = sampler.run([qc], shots=1000).result()
counts = result[0].data.meas.get_counts()
print(counts)  # about {'00': 500, '11': 500}
```

`run` takes a list of circuits (called *PUBs*), and `result[0]` belongs to the first one. `measure_all` names its classical register `meas`, so the bits are in `data.meas`. `StatevectorSampler` simulates locally. On IBM hardware you would use `SamplerV2` from `qiskit_ibm_runtime` with the same call pattern.

## Bit order

Qiskit is **little-endian**: qubit 0 is the **rightmost** character of a bit string. If you apply `x(0)` to three qubits and measure, you get `'001'`, not `'100'`.

## Expectation values

```python
from qiskit.primitives import StatevectorEstimator
from qiskit.quantum_info import SparsePauliOp

bell = QuantumCircuit(2)
bell.h(0)
bell.cx(0, 1)

observables = [SparsePauliOp("ZZ"), SparsePauliOp("XX"), SparsePauliOp("ZI")]
estimator = StatevectorEstimator()
result = estimator.run([(bell, observables)]).result()
print(result[0].data.evs)  # [1. 1. 0.]
```

The Estimator needs no measurements in the circuit. Pauli labels follow the same order: in `"ZI"` the `Z` acts on qubit 1.

## Parameters

```python
import numpy as np
from qiskit.circuit import Parameter

theta = Parameter("theta")
pqc = QuantumCircuit(1)
pqc.ry(theta, 0)
pqc.measure_all()

angles = [[0.0], [np.pi / 2], [np.pi]]
result = StatevectorSampler().run([(pqc, angles)], shots=1000).result()
bits = result[0].data.meas
for i in range(3):
    print(angles[i], bits.get_counts(i))
```

One circuit is built once and run at three angles. This is how variational algorithms send many parameter sets at once.

## Running on the Aer simulator

```python
from qiskit import transpile
from qiskit_aer import AerSimulator

sim = AerSimulator()
counts = sim.run(transpile(qc, sim), shots=1000).result().get_counts()
```

Aer is a fast C++ simulator that also supports noise models.

## Worked example

Follow the Bell circuit by hand, writing states as $|q_1q_0\rangle$.

1. Start in $|00\rangle$.
2. `h(0)` gives $\frac{1}{\sqrt2}(|00\rangle+|01\rangle)$.
3. `cx(0, 1)` flips qubit 1 where qubit 0 is 1, so $|01\rangle\to|11\rangle$:

$$\frac{1}{\sqrt2}(|00\rangle+|11\rangle)$$

So `'00'` and `'11'` each have probability $\tfrac12$: about 500 of 1000 shots each. Both qubits always agree, so $\langle ZZ\rangle=1$. The state is also symmetric under flipping both bits, so $\langle XX\rangle=1$. A single qubit is equally likely to be 0 or 1, so $\langle ZI\rangle=0$. This matches `[1. 1. 0.]`.

## Common mistakes

- Using `execute` or `Aer.get_backend('qasm_simulator')`. These are from old Qiskit versions and were removed. Use primitives or `AerSimulator`.
- Forgetting `measure_all` before sampling. With no measurements, the Sampler has no bits to return.
- Reading `'01'` as "qubit 0 is 0". In Qiskit it means qubit 0 is **1**.
- Sending untranspiled circuits to hardware. Devices only accept circuits in their own gate set and layout.

## Key takeaways

- Build with `QuantumCircuit`, run with Sampler (bit strings) or Estimator (expectation values).
- Qiskit bit strings put qubit 0 on the right.
- Parameters let one circuit run at many values.
$md$),
  (2, 'programming-with-cirq', 'Programming with Cirq',
   'Qubits, moments, simulation and parameter sweeps in Google''s Cirq.', 30,
$md$# Programming with Cirq

## Learning objectives

- Create qubits, gates and circuits in Cirq.
- Explain what a moment is.
- Sample a circuit and read its final state.
- Sweep a parameter and add noise.

## Qubits and circuits

Cirq is Google's Python framework. Qubits are objects, not numbers:

- `cirq.LineQubit(i)` — qubits on a line.
- `cirq.GridQubit(row, col)` — qubits on a 2D grid, like Google's chips.
- `cirq.NamedQubit("a")` — qubits with names.

```python
import cirq

q0, q1 = cirq.LineQubit.range(2)
circuit = cirq.Circuit(
    cirq.H(q0),
    cirq.CNOT(q0, q1),
    cirq.measure(q0, q1, key="m"),
)
print(circuit)
```

## Moments

A Cirq circuit is a list of **moments**. A moment is a set of operations that act on different qubits at the same time. `len(circuit)` is the number of moments, which is the depth. When you append, Cirq places each operation in the earliest moment where its qubits are free. So `H(q0)` and `H(q1)` share one moment.

## Sampling and simulating

```python
sim = cirq.Simulator()

result = sim.run(circuit, repetitions=1000)
print(result.histogram(key="m"))  # about Counter({0: 500, 3: 500})

bell = cirq.Circuit(cirq.H(q0), cirq.CNOT(q0, q1))
state = sim.simulate(bell).final_state_vector
print(cirq.dirac_notation(state))  # 0.71|00⟩ + 0.71|11⟩
```

- `run` samples, like real hardware. The histogram keys are integers: `3` is binary `11`.
- `simulate` returns the exact state. Only a simulator can do this.

## Bit order

Cirq is **big-endian**: the first qubit is the **leftmost** bit. Applying `X` to `q0` gives $|10\rangle$. Qiskit would print the same state as `'01'`. Check the order whenever you move code between frameworks.

## Parameters and sweeps

Cirq uses `sympy` symbols as parameters.

```python
import sympy

t = sympy.Symbol("t")
pc = cirq.Circuit(cirq.ry(t).on(q0), cirq.measure(q0, key="z"))
sweep = cirq.Linspace(t, start=0, stop=3.141592653589793, length=3)

for r in sim.run_sweep(pc, params=sweep, repetitions=100):
    print(r.params, r.histogram(key="z"))
```

## Expectation values and noise

```python
zz = cirq.Z(q0) * cirq.Z(q1)
print(sim.simulate_expectation_values(bell, observables=[zz]))  # about [1+0j]

noisy = bell.with_noise(cirq.depolarize(p=0.01))
rho = cirq.DensityMatrixSimulator().simulate(noisy).final_density_matrix
```

`with_noise` adds a noise channel after each moment. Noisy states are mixed, so they need the density-matrix simulator.

## Compiling to a device gate set

Google's chips use CZ and single-qubit `PhasedXZ` gates. Cirq can rewrite a circuit for them:

```python
cz_circuit = cirq.optimize_for_target_gateset(bell, gateset=cirq.CZTargetGateset())
print(cirq.allclose_up_to_global_phase(cirq.unitary(bell), cirq.unitary(cz_circuit)))  # True
```

## Worked example

Take the sweep above. $R_y(t)|0\rangle=\cos\frac t2|0\rangle+\sin\frac t2|1\rangle$, so

$$P(1)=\sin^2\tfrac t2$$

| $t$ | $P(1)$ | Expected 1s in 100 shots |
|---|---|---|
| $0$ | $0$ | 0 |
| $\pi/2$ | $\sin^2\frac\pi4=\frac12$ | about 50 |
| $\pi$ | $1$ | 100 |

The middle value will vary from run to run, for example 44 or 56, because of shot noise. The first and last are exact.

## Common mistakes

- Mixing up bit order with Qiskit. Cirq puts the first qubit on the left.
- Forgetting the `key` in `cirq.measure`. You need it to read the results.
- Treating `cirq.X**0.5` and `cirq.rx(0.5)` as the same gate. Exponents are in half-turns: `X**t` equals `rx(πt)` up to a global phase.
- Reading `final_state_vector` from hardware. Real devices only give samples.

## Key takeaways

- Circuits are lists of moments; the number of moments is the depth.
- `run` samples; `simulate` gives the exact state.
- Parameters are `sympy` symbols, filled in by sweeps.
$md$),
  (3, 'pennylane-and-differentiable-programming', 'PennyLane and Differentiable Quantum Programming',
   'QNodes, gradients of quantum circuits, and the parameter-shift rule.', 30,
$md$# PennyLane and Differentiable Quantum Programming

## Learning objectives

- Write a quantum function as a PennyLane QNode.
- Compute its gradient with `qml.grad`.
- Derive and check the parameter-shift rule.
- Train circuit parameters with gradient descent.

## Why gradients

Variational algorithms tune circuit angles $\theta$ to minimize a cost $C(\theta)$, usually an expectation value. Gradient descent needs $\partial C/\partial\theta$. PennyLane, from Xanadu, makes quantum circuits differentiable, so they work like layers in a machine-learning model.

## Devices and QNodes

```python
import pennylane as qml
from pennylane import numpy as np

dev = qml.device("default.qubit", wires=1)

@qml.qnode(dev)
def circuit(theta):
    qml.RX(theta, wires=0)
    return qml.expval(qml.PauliZ(0))

theta = np.array(np.pi / 3, requires_grad=True)
print(circuit(theta))           # 0.5
print(qml.grad(circuit)(theta))  # -0.866...
```

A **QNode** joins a quantum function to a device. The function applies gates and returns measurements:

- `qml.expval(op)` — an expectation value.
- `qml.probs(wires=...)` — outcome probabilities.
- `qml.sample(op)` — individual shots.

## How the gradient is computed

On a simulator, PennyLane can use ordinary automatic differentiation through the state vector (backpropagation). Hardware has no state vector to differentiate. There, PennyLane runs the circuit at shifted angles.

## The parameter-shift rule

For gates of the form $e^{-i\theta P/2}$ with a Pauli $P$, such as RX, RY and RZ, the expectation value is a sinusoid in $\theta$: $f(\theta)=a+b\cos\theta+c\sin\theta$. For such a function,

$$\frac{df}{d\theta}=\frac{f(\theta+\frac\pi2)-f(\theta-\frac\pi2)}{2}$$

This is **exact**, not a finite-difference estimate. Each parameter costs two extra circuit runs.

```python
@qml.qnode(dev, diff_method="parameter-shift")
def circuit_ps(theta):
    qml.RX(theta, wires=0)
    return qml.expval(qml.PauliZ(0))

print(qml.grad(circuit_ps)(theta))  # -0.866...
```

## Worked example

$RX(\theta)|0\rangle=\cos\frac\theta2|0\rangle-i\sin\frac\theta2|1\rangle$, so

$$f(\theta)=\langle Z\rangle=\cos^2\tfrac\theta2-\sin^2\tfrac\theta2=\cos\theta$$

At $\theta=\pi/3$: $f=\cos\frac\pi3=0.5$. The exact derivative is $-\sin\frac\pi3=-0.8660$.

Now the shift rule:

- $f(\frac\pi3+\frac\pi2)=\cos\frac{5\pi}{6}=-0.8660$
- $f(\frac\pi3-\frac\pi2)=\cos(-\frac\pi6)=0.8660$

$$\frac{-0.8660-0.8660}{2}=-0.8660$$

Both methods agree with the code.

## Training a circuit

```python
opt = qml.GradientDescentOptimizer(stepsize=0.4)
theta = np.array(0.5, requires_grad=True)
for step in range(30):
    theta = opt.step(circuit, theta)
print(theta, circuit(theta))  # about 3.1416, -1.0
```

Minimizing $\cos\theta$ drives $\theta$ to $\pi$, where the state is $|1\rangle$ and $\langle Z\rangle=-1$.

## Shots and interfaces

By default, `default.qubit` returns exact values. To imitate hardware, add `@qml.set_shots(1000)` above `@qml.qnode`. Results then carry shot noise, and so do gradients. PennyLane also works with PyTorch and JAX, so a QNode can sit inside a larger model.

## Common mistakes

- Passing a plain Python float or NumPy array. PennyLane treats it as fixed and returns no gradient. Use `pennylane.numpy` with `requires_grad=True`.
- Using the $\pi/2$ shift for any gate. The simple two-term rule holds for gates generated by one Pauli; other gates need other rules.
- Expecting exact gradients from a few shots. Shot noise affects each shifted run.

## Key takeaways

- A QNode is a differentiable quantum function.
- The parameter-shift rule gives exact gradients from two shifted runs.
- Gradient descent on expectation values is the core of variational methods.
$md$),
  (4, 'compilation-and-transpilation', 'Compilation and Transpilation',
   'Turning a circuit into one a real device can run: gate sets, layout, routing and optimization.', 30,
$md$# Compilation and Transpilation

## Learning objectives

- Explain why circuits must be compiled for each device.
- Name the stages of the Qiskit transpiler.
- Count the cost of routing with SWAP gates.
- Use optimization levels and layouts.

## Why compile

You write circuits with any gates on any pairs of qubits. A real device has limits:

- **Native gate set.** It can run only a few gates, for example `rz`, `sx`, `x` and a two-qubit gate such as CZ or ECR.
- **Connectivity.** Two-qubit gates work only between coupled qubits, described by a **coupling map**.
- **Errors.** Two-qubit gates are much noisier than one-qubit gates, so every extra one costs fidelity.

Compiling (in Qiskit, *transpiling*) rewrites the circuit to meet these limits while keeping it short.

## The stages

Qiskit's preset pass managers run six stages:

1. **init** — break gates on three or more qubits into one- and two-qubit gates.
2. **layout** — choose which physical qubit holds each circuit qubit.
3. **routing** — insert SWAPs so every two-qubit gate acts on coupled qubits.
4. **translation** — rewrite gates into the native gate set.
5. **optimization** — cancel and merge gates.
6. **scheduling** — add timing and idle delays, if asked.

## Translation

Every one-qubit gate can be built from `rz` and `sx`. For example, up to a global phase,

$$H = R_z(\tfrac\pi2)\,\sqrt X\,R_z(\tfrac\pi2)$$

On IBM hardware `rz` is free: it is done in software by changing the phase of later pulses.

## Routing

A SWAP costs three CNOTs:

$$\text{SWAP}_{ab}=\text{CNOT}_{ab}\,\text{CNOT}_{ba}\,\text{CNOT}_{ab}$$

If two qubits are not coupled, routing moves one of them with SWAPs until they are neighbours. A CNOT pointing the wrong way can be reversed with four Hadamards: $(H\otimes H)\,\text{CNOT}_{ab}\,(H\otimes H)=\text{CNOT}_{ba}$.

## In code

```python
from qiskit import QuantumCircuit, transpile
from qiskit.transpiler import CouplingMap, generate_preset_pass_manager

qc = QuantumCircuit(3)
qc.h(0)
qc.cx(0, 2)

line = CouplingMap([(0, 1), (1, 0), (1, 2), (2, 1)])  # 0 - 1 - 2
basis = ["rz", "sx", "x", "cx"]

fixed = transpile(qc, coupling_map=line, basis_gates=basis,
                  initial_layout=[0, 1, 2], seed_transpiler=1)
free = transpile(qc, coupling_map=line, basis_gates=basis,
                 optimization_level=2, seed_transpiler=1)
print(fixed.count_ops()["cx"], free.count_ops()["cx"])  # 4 1

pm = generate_preset_pass_manager(optimization_level=1, coupling_map=line,
                                  basis_gates=basis)
print(pm.run(qc).count_ops())
```

## Worked example

Qubits sit on a line $0-1-2$. The circuit needs a CNOT from qubit 0 to qubit 2, which are not neighbours.

**Fixed layout** (circuit qubit $i$ on physical qubit $i$): swap qubits 1 and 2 (3 CNOTs), then apply the CNOT between the neighbours 0 and 1 (1 CNOT). Total: **4 CNOTs**.

**Free layout:** place circuit qubit 2 on physical qubit 1. Now the CNOT is between neighbours and costs **1 CNOT**.

The code prints `4 1`. With a two-qubit error of 1%, the circuit succeeds with about $0.99^4\approx0.96$ instead of $0.99$. A good layout matters.

## Optimization levels

`optimization_level` runs from 0 (translate and route only) to 3 (heaviest optimization). The default in `transpile` is 2. Higher levels search for better layouts and cancel more gates, such as two CNOTs in a row, but take longer. Routing uses randomness, so set `seed_transpiler` when you want repeatable results.

## A common format: OpenQASM

Frameworks exchange circuits as text in **OpenQASM**. In Qiskit, `qiskit.qasm3.dumps(qc)` writes OpenQASM 3 and `qiskit.qasm2.dumps(qc)` writes the older OpenQASM 2, which Cirq and many other tools can read.

## Common mistakes

- Judging a circuit by its depth before transpiling. The depth after routing is what counts.
- Expecting the same output every run. Without a seed, layout and routing can differ.
- Forgetting that qubits move. Measured bits keep their classical-bit order, but an Estimator observable must be moved too, with `observable.apply_layout(transpiled.layout)`.

## Key takeaways

- Devices limit both gates and connectivity.
- Layout and routing decide how many SWAPs, and so CNOTs, are added.
- Each SWAP costs three CNOTs, so a good layout can save a lot of error.
$md$),
  (5, 'simulating-quantum-circuits', 'Simulating Quantum Circuits',
   'Statevector, density-matrix, stabilizer and tensor-network simulation, and how to add noise.', 30,
$md$# Simulating Quantum Circuits

## Learning objectives

- Estimate the memory a statevector simulation needs.
- Choose between statevector, density-matrix, stabilizer and tensor-network methods.
- Add a noise model to a simulation.
- Estimate shot noise.

## Statevector simulation

A statevector simulator stores all $2^n$ complex amplitudes. Each amplitude takes 16 bytes (two 64-bit floats). So memory is

$$M = 16 \cdot 2^n \text{ bytes}$$

Each gate updates the vector. Every extra qubit **doubles** the memory and the time. This is the main reason we cannot simply simulate large quantum computers.

## Density-matrix simulation

A noisy state is mixed and needs a $2^n\times2^n$ density matrix: $16\cdot4^n$ bytes. A density matrix on $n$ qubits costs as much as a statevector on $2n$ qubits. A common alternative is to run a statevector many times with random errors inserted (*Monte Carlo trajectories*) and average.

## Stabilizer simulation

The **Gottesman–Knill theorem** says circuits made only of Clifford gates (H, S, CNOT and Pauli gates) with Pauli measurements can be simulated in polynomial time. The simulator tracks $n$ stabilizer generators instead of $2^n$ amplitudes. Thousands of qubits are easy. Adding non-Clifford gates such as T breaks this, and the cost grows quickly with the number of T gates.

## Tensor networks

A **matrix product state** (MPS) stores the state as a chain of small tensors. Its cost depends on how much entanglement there is, measured by the *bond dimension*, not directly on $n$. Shallow or weakly entangled circuits with many qubits can be cheap; highly entangled ones are not.

## Methods in Qiskit Aer

```python
from qiskit import QuantumCircuit, transpile
from qiskit_aer import AerSimulator

n = 50
ghz = QuantumCircuit(n)
ghz.h(0)
for i in range(n - 1):
    ghz.cx(i, i + 1)
ghz.measure_all()

for method in ["stabilizer", "matrix_product_state"]:
    sim = AerSimulator(method=method)
    counts = sim.run(transpile(ghz, sim), shots=1000).result().get_counts()
    print(method, sorted(counts.values()))  # two outcomes, about 500 each
```

A 50-qubit statevector would need $16\cdot2^{50}$ bytes, about 18 petabytes. The GHZ circuit is all Clifford gates and has little entanglement, so both methods finish at once.

## Adding noise

```python
from qiskit_aer.noise import NoiseModel, depolarizing_error

noise = NoiseModel()
noise.add_all_qubit_quantum_error(depolarizing_error(0.02, 2), ["cx"])

noisy_sim = AerSimulator(noise_model=noise)
bell = QuantumCircuit(2)
bell.h(0)
bell.cx(0, 1)
bell.measure_all()
counts = noisy_sim.run(transpile(bell, noisy_sim), shots=10000).result().get_counts()
print(counts)  # mostly '00' and '11', about 50 each of '01' and '10'
```

`depolarizing_error(p, 2)` replaces the two-qubit state with the fully mixed state $I/4$ with probability $p$.

## Worked example

**Memory.** For $n=30$: $16\cdot2^{30}=17{,}179{,}869{,}184$ bytes $=16$ GiB, which fits on a large workstation. For $n=40$: $2^{10}=1024$ times more, $16$ TiB. A density matrix on 15 qubits needs $16\cdot4^{15}=16\cdot2^{30}$ bytes, also 16 GiB.

**Noise.** In the noisy Bell circuit, with probability $p=0.02$ the state becomes $I/4$, which gives each of the four outcomes with probability $\frac14$. The wrong outcomes `01` and `10` each appear with probability $\frac{p}{4}=0.005$, so together $\frac p2=0.01$: about 100 of 10,000 shots.

**Shot noise.** An estimated probability $\hat p$ from $N$ shots has standard error $\sqrt{p(1-p)/N}$. For $p=0.5$ and $N=1000$: $\sqrt{0.25/1000}\approx0.016$. Reducing this to $0.005$ takes $N=10{,}000$ shots.

## Common mistakes

- Thinking more RAM solves everything. Each qubit doubles the memory.
- Assuming stabilizer simulation works for any circuit. It needs Clifford gates only.
- Treating sampled counts as exact probabilities. Shot noise shrinks only as $1/\sqrt N$.
- Using a noiseless simulator to predict hardware results.

## Key takeaways

- Statevector memory is $16\cdot2^n$ bytes; density matrices square that.
- Clifford circuits are easy to simulate; T gates make them hard.
- Tensor networks are cheap when entanglement is low.
- Noise models make simulations closer to real devices.
$md$),
  (6, 'benchmarking-quantum-computers', 'Benchmarking Quantum Computers',
   'Measuring how good a quantum computer is: coherence, randomized benchmarking, quantum volume and more.', 30,
$md$# Benchmarking Quantum Computers

## Learning objectives

- Name the main component-level metrics of a device.
- Extract an error rate from randomized benchmarking.
- Explain how quantum volume is measured.
- Know the limits of single-number benchmarks.

## Why benchmark

Qubit counts alone say little. Two devices with 100 qubits can differ greatly in how long they keep information, how accurate their gates are, and how fast they run. Benchmarks measure these things at three levels: single components, the whole system, and real applications.

## Component metrics

- **$T_1$** — energy relaxation time. An excited qubit decays to $|0\rangle$ roughly as $e^{-t/T_1}$.
- **$T_2$** — dephasing time. Superpositions lose their relative phase on this scale. Always $T_2\le2T_1$.
- **Gate error** — how far a gate is from the ideal one, often quoted as $1-$fidelity.
- **Readout error** — the chance of reading 0 as 1 or 1 as 0.

## Randomized benchmarking

Gate errors are hard to measure directly, because state preparation and measurement (SPAM) errors get mixed in. **Randomized benchmarking (RB)** avoids this:

1. Apply $m$ random Clifford gates, then one more Clifford that undoes them all. Ideally the qubit returns to $|0\rangle$.
2. Measure the probability $F(m)$ of getting $|0\rangle$, averaged over many random sequences.
3. Fit

$$F(m)=A\,p^m+B$$

SPAM errors only change $A$ and $B$. The decay $p$ gives the **error per Clifford**

$$r=\frac{(1-p)(d-1)}{d},\qquad d=2^n$$

## Worked example

A one-qubit RB experiment ($d=2$) gives $A=B=0.5$ and $F(50)=0.8025$.

$$p^{50}=\frac{0.8025-0.5}{0.5}=0.605$$

$$p=0.605^{1/50}=e^{\ln(0.605)/50}=e^{-0.01005}\approx0.990$$

$$r=\frac{1-0.990}{2}=0.005$$

So each Clifford has about 0.5% error. Check: $F(100)=0.5\cdot0.99^{100}+0.5=0.5\cdot0.366+0.5\approx0.683$.

## Quantum volume

**Quantum volume (QV)**, introduced by IBM, tests the whole system. For width $n$:

1. Build random circuits with $n$ qubits and $n$ layers of random two-qubit gates.
2. Simulate each circuit classically. The **heavy outputs** are the bit strings whose ideal probability is above the median.
3. Run the circuits on the device and measure the **heavy output probability** (HOP).

The device passes at width $n$ if the HOP is above $\frac23$ with high confidence. An ideal device gets close to $0.85$ for large $n$; a fully random one gets $0.5$. Then $\text{QV}=2^n$ for the largest $n$ that passes. Passing at 5 but not 6 gives $\text{QV}=32$.

```python
import numpy as np
from qiskit import transpile
from qiskit.circuit.library import quantum_volume
from qiskit.quantum_info import Statevector
from qiskit_aer import AerSimulator
from qiskit_aer.noise import NoiseModel, depolarizing_error

n = 4
qv = quantum_volume(n, seed=11)
probs = Statevector(qv).probabilities()
median = np.median(probs)
heavy = {format(i, f"0{n}b") for i, p in enumerate(probs) if p > median}

noise = NoiseModel()
noise.add_all_qubit_quantum_error(depolarizing_error(0.03, 2), ["cx"])
sim = AerSimulator(noise_model=noise)
counts = sim.run(transpile(qv.measure_all(inplace=False), sim), shots=2000).result().get_counts()
hop = sum(c for b, c in counts.items() if b in heavy) / 2000
print(hop)  # about 0.7 for this circuit and noise
```

A real QV test uses at least 100 random circuits, not one.

## Other benchmarks

- **Cross-entropy benchmarking (XEB)**, used by Google: $F_{\text{XEB}}=2^n\,\overline{P(x_i)}-1$, where $P(x_i)$ is the ideal probability of each measured string. It is about 1 for a perfect device and 0 for random noise.
- **Layer fidelity and EPLG** (error per layered gate) measure errors of whole layers of gates across many qubits at once.
- **CLOPS** measures speed: how many circuit layers a system runs per second, including classical overhead.
- **Application benchmarks** run small versions of real algorithms and score the results.

## Common mistakes

- Trusting one number. A device can have a high QV and slow runtime, or great average errors with a few bad qubits.
- Comparing results from cherry-picked qubits with whole-chip averages.
- Forgetting drift. Error rates change over hours and days, so benchmarks need dates.

## Key takeaways

- $T_1$, $T_2$, gate and readout errors describe components.
- RB fits $A\,p^m+B$ and gives an error per Clifford free of SPAM errors.
- Quantum volume is $2^n$ for the largest square circuit with HOP above $\frac23$.
- Use several benchmarks together: quality, scale and speed.
$md$)
)
insert into public.lessons
  (course_id, title, slug, description, content, order_index, duration_minutes, is_published)
select course.id, d.title, d.slug, d.description, d.content, d.order_index, d.duration_minutes, false
from drafts d
cross join course
where not exists (select 1 from public.lessons l where l.slug = d.slug);

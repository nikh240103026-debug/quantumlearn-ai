-- ============================================================================
-- DRAFT course: Quantum Hardware & Physical Systems (6 lessons).
--
-- Everything is inserted UNPUBLISHED. Have an expert check the lessons, then
-- publish them in Admin → Lessons and the course in Admin → Courses.
-- Running this again changes nothing that already exists.
-- ============================================================================

insert into public.courses (title, slug, description, level, is_published, created_at)
select 'Quantum Hardware & Physical Systems', 'quantum-hardware-course',
       'How real qubits are built and controlled, and the trade-offs between the main hardware platforms.',
       'Intermediate', false, now() + interval '8 seconds'
where not exists (select 1 from public.courses where slug = 'quantum-hardware-course');

with course as (
  select id from public.courses where slug = 'quantum-hardware-course'
),
drafts (order_index, slug, title, description, duration_minutes, content) as (
  values
  (1, 'what-makes-a-good-qubit', 'What Makes a Good Qubit',
   'The DiVincenzo criteria, coherence times T1 and T2, and how to compare hardware.', 30,
$md$# What Makes a Good Qubit

## Learning objectives

- List the DiVincenzo criteria for a quantum computer.
- Explain what $T_1$ and $T_2$ measure.
- Estimate how errors add up over a circuit.

## From an idea to a device

In the fundamentals course a qubit was a perfect two-level system. A real qubit is a physical object: a tiny circuit, an atom, a photon or an electron. It is never perfectly isolated, and it is never controlled perfectly. Hardware design is the art of making those flaws small enough.

## The DiVincenzo criteria

In 2000 David DiVincenzo listed what any quantum computer needs:

1. **Well-defined qubits** that can be scaled to large numbers.
2. **Initialization** into a simple starting state such as $|0\dots0\rangle$.
3. **Long coherence times** compared with the time a gate takes.
4. **A universal set of gates**, for example all single-qubit gates plus one entangling gate.
5. **Measurement** of individual qubits.

Two more apply to quantum networks:

6. Converting stationary qubits into **flying qubits** (usually photons).
7. Sending flying qubits faithfully between places.

"Well-defined" matters more than it sounds. Most physical systems have many energy levels. We use only two, so the others must be far enough away that the qubit does not leak into them.

## Energy relaxation: T1

An excited qubit $|1\rangle$ tends to lose its energy to the environment and fall to $|0\rangle$. The chance that it is still excited after time $t$ is

$$P_1(t) = e^{-t/T_1}$$

$T_1$ is the **relaxation time**. It limits how long a qubit can hold a classical-looking bit.

## Dephasing: T2

A superposition $\alpha|0\rangle+\beta|1\rangle$ also carries a relative phase. Small random changes in the qubit frequency make that phase drift, and averaged over many runs the phase information fades. The coherence (the off-diagonal part of the density matrix) decays as

$$|\rho_{01}(t)| = |\rho_{01}(0)|\,e^{-t/T_2}$$

$T_2$ is the **coherence time**. Relaxation also destroys phase, which gives the relation

$$\frac{1}{T_2} = \frac{1}{2T_1} + \frac{1}{T_\phi}, \qquad\text{so}\qquad T_2 \le 2T_1$$

where $T_\phi$ describes pure dephasing. You may also see $T_2^*$: the decay measured without any correction. A **spin echo** (a $\pi$ pulse half-way through) undoes slow frequency drifts and gives a longer $T_2$.

## Speed matters as much as lifetime

A long $T_2$ alone is not enough. What counts is how many operations fit inside it:

$$\text{operations per coherence time} \approx \frac{T_2}{t_\text{gate}}$$

Other figures of merit:

- **Gate fidelity**: how close a real gate is to the ideal one. Error per gate $= 1 - F$.
- **SPAM errors**: state preparation and measurement errors.
- **Connectivity**: which pairs of qubits can interact directly.
- **Crosstalk and leakage**: unwanted effects on neighbours or on extra levels.

Typical numbers differ by platform and change quickly as devices improve, so treat any figure you read as a snapshot.

## Worked example

**Relaxation.** A qubit has $T_1 = 100\ \mu\text{s}$. After $10\ \mu\text{s}$:

$$P_1 = e^{-10/100} = e^{-0.1} \approx 0.905$$

About 9.5% of runs have already decayed.

**Errors over a circuit.** Each gate fails with probability $0.5\%$, and a circuit uses 200 gates. If errors are independent, the chance that no gate fails is

$$0.995^{200} = e^{200\ln 0.995} \approx e^{-1.00} \approx 0.37$$

Only about a third of runs are error-free. This is why error rates must fall, and why error correction is needed for long algorithms.

## Common mistakes

- "Longer $T_1$ always means a better qubit." Gate speed and fidelity matter too.
- "$T_2$ can be as long as we like compared with $T_1$." It is at most $2T_1$.
- Comparing qubit counts only. A few good qubits can beat many noisy ones.

## Key takeaways

- The DiVincenzo criteria: qubits, initialization, coherence, universal gates, measurement.
- $T_1$ is energy loss; $T_2$ is phase loss, and $T_2 \le 2T_1$.
- Compare platforms by error rates and by operations per coherence time.
$md$),
  (2, 'superconducting-qubits', 'Superconducting Qubits',
   'Josephson junctions, the transmon, and how microwave pulses control circuit qubits.', 35,
$md$# Superconducting Qubits

## Learning objectives

- Explain why a Josephson junction is needed to make a qubit from a circuit.
- Describe the transmon and its two energy scales $E_J$ and $E_C$.
- Explain why these chips run at millikelvin temperatures.

## A circuit that behaves like an atom

Cool certain metals, such as aluminium, and they become **superconducting**: current flows with no resistance. Electrons pair up and move together, so a whole circuit can behave as a single quantum object.

Start with an LC circuit: an inductor $L$ and a capacitor $C$. Quantum mechanically it is a harmonic oscillator with frequency $\omega = 1/\sqrt{LC}$ and energy levels

$$E_n = \hbar\omega\left(n+\tfrac12\right)$$

The levels are **evenly spaced**. A pulse that drives $|0\rangle\to|1\rangle$ would also drive $|1\rangle\to|2\rangle$, so we cannot pick out two levels. We need a nonlinear element.

## The Josephson junction

A Josephson junction is two superconductors separated by a very thin insulating barrier. Pairs of electrons tunnel through it. The current depends on the phase difference $\varphi$ across the junction:

$$I = I_c \sin\varphi$$

and its energy is $-E_J\cos\varphi$. For small $\varphi$ this is like an inductor, but the cosine makes it **nonlinear**. Replace the inductor by a junction, and the levels are no longer evenly spaced.

## The transmon

The most common design is the **transmon**: a junction shunted by a large capacitor. Its Hamiltonian is

$$H = 4E_C\,(n - n_g)^2 - E_J\cos\varphi$$

- $n$ is the number of electron pairs that have crossed the junction; $n_g$ is an offset set by stray charges.
- $E_C = e^2/2C$ is the charging energy; $E_J$ is the Josephson energy.

Transmons use $E_J/E_C$ of about 50 or more. Then the energy levels barely depend on $n_g$, so stray charge noise hardly matters. The approximate results are

$$\hbar\omega_{01} \approx \sqrt{8E_JE_C} - E_C, \qquad \alpha = \omega_{12}-\omega_{01} \approx -E_C/\hbar$$

The **anharmonicity** $\alpha$ is what separates $|1\rangle\to|2\rangle$ from $|0\rangle\to|1\rangle$. Pulses must be slow and smooth enough not to excite $|2\rangle$ (leakage).

## Control and readout

- **Single-qubit gates**: microwave pulses at the qubit frequency, typically a few GHz. The pulse length and phase set the rotation. Gates take tens of nanoseconds.
- **Two-qubit gates**: neighbouring qubits are coupled by capacitors, resonators or tunable couplers. Gates typically take tens to a few hundred nanoseconds.
- **Readout**: each qubit is coupled to a microwave resonator. The resonator frequency shifts slightly depending on whether the qubit is in $|0\rangle$ or $|1\rangle$ (**dispersive readout**), so a weak probe tone reveals the state.

## Why so cold?

The energy of one microwave photon must be much larger than thermal energy $k_BT$, or heat would randomly excite the qubit. Chips sit in a **dilution refrigerator** at around 10–20 mK.

## Worked example

**Qubit frequency.** Let $E_J/h = 20$ GHz and $E_C/h = 0.25$ GHz, so $E_J/E_C = 80$.

$$f_{01} \approx \sqrt{8\times20\times0.25} - 0.25 = \sqrt{40} - 0.25 \approx 6.32 - 0.25 = 6.07\ \text{GHz}$$

The anharmonicity is about $-250$ MHz, so $f_{12}\approx 5.82$ GHz.

**Temperature.** For a 5 GHz qubit, $hf/k_B = (6.63\times10^{-34}\times5\times10^{9})/(1.38\times10^{-23}) \approx 0.24$ K. The ratio of excited to ground population in thermal equilibrium is $e^{-hf/k_BT}$:

- at 20 mK: $e^{-0.24/0.02} = e^{-12}\approx 6\times10^{-6}$, negligible;
- at 4 K: $e^{-0.06}\approx 0.94$, almost a coin flip.

## Strengths and challenges

- **Strengths**: fast gates, made with chip fabrication methods, flexible circuit design.
- **Challenges**: coherence times of roughly tens to hundreds of microseconds (improving quickly), defects in materials, mostly nearest-neighbour connectivity, and a lot of wiring and cooling per qubit. No two fabricated qubits are exactly alike, so each must be calibrated.

## Common mistakes

- "Superconducting qubits are made of single atoms." They are circuits containing billions of atoms acting together.
- "A plain LC circuit is a qubit." Its evenly spaced levels make it an oscillator, not a two-level system.

## Key takeaways

- A Josephson junction adds the nonlinearity that makes two levels addressable.
- The transmon uses a large $E_J/E_C$ to suppress charge noise.
- Microwave photons and millikelvin temperatures go together.
$md$),
  (3, 'trapped-ion-qubits', 'Trapped-Ion Qubits',
   'Holding single ions with electric fields and entangling them through shared motion.', 30,
$md$# Trapped-Ion Qubits

## Learning objectives

- Explain how a Paul trap holds ions.
- Describe how qubits are stored in, and read out of, an ion.
- Explain how shared motion lets ions perform two-qubit gates.

## Atoms are identical qubits

Every atom of a given isotope is exactly the same. A qubit stored in an atom therefore needs no fabrication and no individual frequency tuning, which is a big advantage. Ions (atoms with one electron removed) carry charge, so electric fields can hold them in place.

## Trapping ions

A static electric field cannot hold a charge in all three directions at once (Earnshaw's theorem): it always leaks out in some direction. A **Paul trap** gets around this with a field that oscillates at radio frequency. The force flips fast enough that, averaged over time, the ion feels a restoring force toward the centre.

Ions in a trap repel each other and settle into a line, an **ion chain**, a few micrometres apart. The trap sits in ultra-high vacuum so that collisions with gas are rare.

## Storing the qubit

Two common choices:

- **Hyperfine qubits**: two ground-state levels split by the interaction between the electron and the nucleus, with gaps of a few GHz. For $^{171}\text{Yb}^+$ the gap is about 12.6 GHz. These levels do not decay, so $T_1$ is effectively unlimited, and $T_2$ can reach seconds or more with good shielding.
- **Optical qubits**: a ground level and a long-lived excited level, separated by an optical frequency.

## Cooling, gates and readout

- **Laser cooling** slows the ions until their motion is close to the quantum ground state.
- **Single-qubit gates** use microwaves or pairs of laser beams (Raman transitions).
- **Readout** uses state-dependent fluorescence. A laser makes one qubit state scatter many photons (bright) while the other scatters none (dark). A camera or photon counter tells them apart with very high fidelity.

## Two-qubit gates through motion

The ions in a chain move together, like masses on springs. Their shared vibration modes act as a **bus**. A laser force that depends on the qubit state pushes the ions, makes them move in a loop in position and momentum, and returns them to rest. The net effect is a phase that depends on both qubit states.

A widely used version is the **Mølmer–Sørensen gate**:

$$U_{MS}(\theta) = e^{-i\theta\, X\otimes X}$$

Because the shared motion reaches every ion in the chain, any pair can be entangled directly: **all-to-all connectivity**.

## Worked example

**The MS gate makes a Bell state.** Since $(X\otimes X)^2 = I$,

$$e^{-i\theta X\otimes X} = \cos\theta\, I - i\sin\theta\, X\otimes X$$

With $\theta = \pi/4$ and input $|00\rangle$, using $X\otimes X|00\rangle = |11\rangle$:

$$U_{MS}|00\rangle = \frac{1}{\sqrt2}\big(|00\rangle - i|11\rangle\big)$$

This is maximally entangled.

**Speed versus lifetime.** Suppose $T_2 = 1$ s and a two-qubit gate takes $100\ \mu$s. Then about $1/10^{-4} = 10^4$ gates fit in the coherence time. A superconducting qubit with $T_2 = 100\ \mu$s and $100$ ns gates also allows about $10^3$. But a circuit of $10^6$ gates takes about 100 s on the ions and 0.1 s on the circuit. The ratio, not the raw time, sets quality; the raw time sets how long you wait.

## Strengths and challenges

- **Strengths**: identical qubits, very long coherence, some of the highest reported gate and readout fidelities, all-to-all connectivity in a chain.
- **Challenges**: gates are slow (microseconds to hundreds of microseconds). Long chains have many crowded vibration modes, which makes gates harder. Scaling plans include moving ions between zones on a chip (shuttling) and linking separate traps with photons. Lasers must be very stable.

## Common mistakes

- "Ions are held by a static field." A static field cannot trap a charge in 3D.
- "Two ions must be neighbours to interact." The shared motion couples any pair in the chain.

## Key takeaways

- Paul traps use radio-frequency fields; ions form a chain.
- Hyperfine qubits give very long coherence; fluorescence gives clean readout.
- Shared motion makes entangling gates between any pair, at the cost of speed.
$md$),
  (4, 'photonic-quantum-computing', 'Photonic Quantum Computing',
   'Qubits made of light, interference at beam splitters, and why two-photon gates are hard.', 30,
$md$# Photonic Quantum Computing

## Learning objectives

- Describe common ways to encode a qubit in light.
- Compute the output of a Mach–Zehnder interferometer.
- Explain the Hong–Ou–Mandel effect and why photonic gates are probabilistic.

## Why light?

Photons barely interact with their surroundings, so they keep their quantum state well while they travel. They move at the speed of light through fibres and chips, which makes them the natural carrier for quantum networks. Much of the optics can run at room temperature, though the best single-photon detectors are superconducting and need cooling.

## Encoding a qubit

- **Polarization**: $|H\rangle$ and $|V\rangle$ (horizontal and vertical).
- **Dual-rail (path)**: one photon in one of two waveguides, $|0\rangle_L = |1,0\rangle$ and $|1\rangle_L = |0,1\rangle$, where $|a,b\rangle$ counts photons in each path.
- **Time-bin**: an early or a late pulse.
- **Continuous variables**: use the field amplitude of squeezed light instead of single photons.

## Single-qubit gates

For a dual-rail qubit, a **phase shifter** (a slightly longer path) adds $e^{i\varphi}$ to one rail, and a 50:50 **beam splitter** mixes the rails. With one common convention the beam splitter acts like a Hadamard:

$$B = \frac{1}{\sqrt2}\begin{pmatrix}1&1\\1&-1\end{pmatrix}$$

Beam splitters and phase shifters together make any single-qubit gate. Chips with many of them are called programmable interferometers.

## Worked example 1: the Mach–Zehnder interferometer

Send a photon into rail 0, then apply $B$, a phase $\varphi$ on rail 1, and $B$ again:

$$|0\rangle \xrightarrow{B} \frac{|0\rangle+|1\rangle}{\sqrt2} \xrightarrow{\varphi} \frac{|0\rangle+e^{i\varphi}|1\rangle}{\sqrt2} \xrightarrow{B} \frac{(1+e^{i\varphi})|0\rangle + (1-e^{i\varphi})|1\rangle}{2}$$

So $P(0) = \frac{|1+e^{i\varphi}|^2}{4} = \frac{2+2\cos\varphi}{4} = \cos^2\frac{\varphi}{2}$.

- $\varphi = 0$: the photon always exits rail 0.
- $\varphi = \pi$: it always exits rail 1.
- $\varphi = \pi/2$: 50:50.

## Worked example 2: Hong–Ou–Mandel interference

Now send two **identical** photons into a beam splitter, one in each input port $a$ and $b$. The beam splitter maps $a^\dagger \to (c^\dagger + d^\dagger)/\sqrt2$ and $b^\dagger \to (c^\dagger - d^\dagger)/\sqrt2$, where $a^\dagger$ creates a photon in port $a$. Then

$$a^\dagger b^\dagger \to \tfrac12\big(c^{\dagger2} - c^\dagger d^\dagger + d^\dagger c^\dagger - d^{\dagger2}\big) = \tfrac12\big(c^{\dagger2} - d^{\dagger2}\big)$$

The two ways of getting one photon in each output cancel. Using $c^{\dagger2}|0\rangle = \sqrt2|2\rangle$, the output is $\frac{1}{\sqrt2}(|2,0\rangle - |0,2\rangle)$: **the photons always leave together**. The dip in coincidence counts is a standard test that photons are truly identical, which every photonic computer needs.

## The hard part: two-qubit gates

Photons do not naturally interact, and materials that make them interact are far too weak at the single-photon level. Two ideas get around this:

- **Measurement-induced gates (KLM, 2001)**: extra photons, interference and detection make an effective interaction. The gate is **probabilistic**, but a detector signal tells you when it worked (it is heralded). A simple linear-optics CZ gate succeeds with probability $1/9$.
- **Measurement-based and fusion-based computing**: build a large entangled resource state (a cluster state) from small pieces joined by probabilistic "fusion" measurements, then compute by measuring single photons.

## Errors and resources

The main error is **photon loss**. Each component passes a photon with some probability, and these multiply. If every component transmits 99% and a photon passes 100 of them:

$$0.99^{100} = e^{100\ln 0.99} \approx e^{-1.0} \approx 0.37$$

Good sources matter too: many sources produce photons only at random times, so many copies are multiplexed to get one on demand.

**Boson sampling** is a special, non-universal task: sample the output pattern of many photons in a large interferometer. It is believed to be hard for classical computers and has been used in quantum advantage experiments.

## Common mistakes

- "Photonic computers need no cooling at all." Detectors and some sources usually do.
- "Beam splitters entangle photons into gates directly." Deterministic two-qubit gates need measurement and feed-forward, or a nonlinearity.

## Key takeaways

- Beam splitters and phases make any single-qubit gate.
- Identical photons interfere: HOM makes them bunch.
- Two-qubit gates are probabilistic and loss is the main enemy.
$md$),
  (5, 'neutral-atom-and-spin-qubits', 'Neutral-Atom and Spin Qubits',
   'Atoms held by laser tweezers and the Rydberg blockade; electron spins in silicon quantum dots.', 35,
$md$# Neutral-Atom and Spin Qubits

## Learning objectives

- Explain how optical tweezers build arrays of neutral atoms.
- Use the Rydberg blockade to explain a two-qubit gate.
- Describe a spin qubit in a quantum dot and how it is controlled.

## Part 1: Neutral atoms

### Holding atoms with light

Neutral atoms such as rubidium, caesium, strontium or ytterbium have no net charge, so a strongly focused laser beam, an **optical tweezer**, holds them instead. The light pulls the atom toward the brightest spot. Splitting one laser into many beams makes arrays of hundreds of traps or more.

Loading is random: each tweezer catches an atom only about half the time. A camera finds the filled sites, and moving tweezers **rearrange** atoms into a defect-free pattern.

The qubit is usually stored in two ground-state levels (hyperfine or nuclear spin) with long coherence. Lasers and microwaves perform single-qubit gates.

### Rydberg atoms

A **Rydberg state** has one electron in a very high level $n$. The atom becomes huge (its size grows like $n^2$) and very sensitive to its neighbours. Two Rydberg atoms at distance $r$ have an interaction energy

$$V(r) = \frac{C_6}{r^6}$$

### The Rydberg blockade

Drive both atoms toward the Rydberg state with a laser of Rabi frequency $\Omega$. If $V \gg \hbar\Omega$, the doubly excited state is shifted out of resonance, so **only one atom can be excited**. This holds within the **blockade radius**

$$R_b = \left(\frac{C_6}{\hbar\Omega}\right)^{1/6}$$

typically several micrometres, comparable to the atom spacing.

### A CZ gate from the blockade

Let only qubit state $|1\rangle$ couple to the Rydberg level. Apply a $\pi$ pulse to atom A, a $2\pi$ pulse to atom B, then a $\pi$ pulse to A. A full $2\pi$ round trip to the Rydberg state and back multiplies a state by $-1$.

- $|00\rangle$: nothing is excited, phase $+1$.
- $|01\rangle$: B makes the round trip, phase $-1$.
- $|10\rangle$: A makes the round trip ($\pi$ + $\pi$), phase $-1$.
- $|11\rangle$: A is in the Rydberg state, so B is **blocked**; only A's round trip counts, phase $-1$.

The result is $\text{diag}(1,-1,-1,-1)$. Applying $Z$ to both qubits gives $\text{diag}(1,1,1,-1)$, which is exactly CZ.

### Strengths and challenges

- **Strengths**: identical atoms, large arrays, atoms can be **moved** during a computation to change who talks to whom.
- **Challenges**: Rydberg states decay, which limits gate fidelity; atoms can be lost and must be reloaded; repeat rates are slower than for circuits.

## Part 2: Spin qubits

### An electron in a quantum dot

A **quantum dot** is a tiny region of a semiconductor, tens of nanometres across, where voltages on nearby gate electrodes trap single electrons. In a magnetic field $B$, the electron's spin up and spin down states differ in energy by the Zeeman splitting

$$\Delta E = g\mu_B B$$

These two states form the qubit.

### Control and readout

- **Single-qubit gates**: an oscillating magnetic field at the spin frequency (electron spin resonance), or an oscillating electric field combined with a small on-chip magnet.
- **Two-qubit gates**: lowering the barrier between neighbouring dots turns on the **exchange interaction** $J$, which couples the spins. Voltages switch it on and off.
- **Readout**: spin-to-charge conversion. Whether an electron can tunnel depends on its spin, and a nearby charge sensor detects the tunnelling.

### Why silicon

Natural silicon is mostly $^{28}$Si, which has no nuclear spin. Purifying it further removes $^{29}$Si, whose nuclear spins create magnetic noise, and coherence improves greatly. Silicon devices may also reuse the methods of the chip industry, and some run at around 1 K, warmer than superconducting qubits, which eases cooling.

**Challenges**: dots vary from one to the next, charge noise shifts their frequencies, and wiring a dense grid of tiny qubits is hard.

**Related**: colour centres such as the nitrogen-vacancy (NV) centre in diamond also hold spin qubits. They are used mainly for sensing and for quantum network nodes.

## Worked example

**Blockade scaling.** Halving the distance multiplies $V$ by $2^6 = 64$. Doubling $\Omega$ shrinks $R_b$ by only $2^{1/6}\approx 1.12$.

**Loading.** With 100 tweezers each filled with probability $1/2$, the chance all are filled is $2^{-100}$, essentially zero. The expected number is 50, which is why rearrangement is used.

**Spin frequency.** With $g\approx2$, $\mu_B = 9.27\times10^{-24}$ J/T and $B = 1$ T:

$$f = \frac{g\mu_B B}{h} = \frac{2\times9.27\times10^{-24}}{6.63\times10^{-34}} \approx 2.8\times10^{10}\ \text{Hz} = 28\ \text{GHz}$$

## Key takeaways

- Tweezers hold neutral atoms; rearrangement fills the array.
- The Rydberg blockade allows only one excitation nearby, which makes a CZ gate.
- Spin qubits use electron spins in dots; exchange couples them; purified silicon helps coherence.
$md$),
  (6, 'topological-qubits-and-the-road-ahead', 'Topological Qubits and the Road Ahead',
   'Anyons, Majorana modes, and what it will take to reach fault-tolerant machines.', 35,
$md$# Topological Qubits and the Road Ahead

## Learning objectives

- Explain what anyons are and why braiding them could protect a qubit.
- Describe Majorana zero modes and their limits.
- Estimate how many physical qubits a logical qubit needs.

## Anyons

Swap two identical particles and the state picks up a phase $e^{i\theta}$. In three dimensions only two cases exist: **bosons** ($\theta=0$) and **fermions** ($\theta=\pi$). In two dimensions, particle paths can wind around each other in ways that cannot be undone, and any phase is possible. Such particles are **anyons**. They appear as collective excitations in some 2D systems, for example in the fractional quantum Hall effect.

For **non-abelian anyons** something stronger happens. Several anyons share a set of states with the same energy, and swapping two of them applies a **unitary matrix** to that set, not just a phase. Moving anyons around each other, called **braiding**, performs gates.

## Why braiding protects information

- The information is stored in **where** the anyons are relative to each other, spread over a distance, not in any single local spot. Local noise cannot read or change it.
- The result of a braid depends only on its **topology** (which particle passed which side), not on the exact path or timing. Small control errors do not matter.

This is protection built into the physics, rather than added afterwards with error correction.

## Majorana zero modes

The leading candidate is the **Majorana zero mode**, predicted at the ends of special 1D topological superconductors. One proposal uses a semiconductor nanowire with strong spin–orbit coupling, a superconducting coating and a magnetic field.

Two Majorana modes $\gamma_1, \gamma_2$ together make one ordinary fermion mode, which is either **empty or filled**. That two-way choice (the **parity**) is stored non-locally across the two ends. Four Majorana modes with fixed total parity encode one qubit.

## Worked example: what a braid does

Exchanging two Majorana modes applies

$$U = e^{\frac{\pi}{4}\gamma_1\gamma_2}$$

Since $(\gamma_1\gamma_2)^2 = -1$, the operator $\gamma_1\gamma_2$ has eigenvalues $\pm i$, so the two parity states pick up $e^{\pm i\pi/4}$. Their relative phase is $e^{i\pi/2} = i$: the braid is an **S gate** (up to a global phase).

S is a Clifford gate. Braiding Majoranas gives only Clifford gates, which are **not universal** and can even be simulated efficiently on a classical computer. A T gate must be added another way, for example with **magic state** preparation. Some other anyons, such as Fibonacci anyons, would be universal by braiding alone, but they are even harder to find.

## Where things stand

Making and proving topological qubits has been very hard. Several claims of Majorana signatures have been disputed, and some have been corrected or withdrawn. Whether a working topological qubit has been demonstrated is still debated. Treat news in this area carefully and check the current status.

A related idea already works: the **surface code** and similar codes are topological in a mathematical sense, and they run on ordinary qubits such as superconducting circuits and neutral atoms.

## The road ahead: logical qubits

Every platform needs **quantum error correction** for long algorithms. Many noisy physical qubits make one more reliable **logical qubit**. For the surface code with distance $d$, a rough rule is

$$p_L \approx A\left(\frac{p}{p_\text{th}}\right)^{(d+1)/2}, \qquad \text{physical qubits} \approx 2d^2$$

where $p$ is the physical error rate and $p_\text{th}$ is the threshold, around 1% for this code. Below threshold, each increase of $d$ by 2 multiplies $p_L$ by another factor $p/p_\text{th}$.

**Worked example.** Take $p/p_\text{th} = 0.1$ and $A = 0.1$.

- $d=3$: $p_L \approx 0.1\times0.1^2 = 10^{-3}$, using about $18$ qubits.
- $d=5$: $p_L \approx 10^{-4}$, about $50$ qubits.
- $d=25$: $p_L \approx 0.1\times0.1^{13} = 10^{-14}$, about $1250$ qubits.

Useful algorithms may need hundreds to thousands of logical qubits, so millions of physical qubits is a common estimate. Better physical error rates cut that number sharply.

## Comparing the platforms

| Platform | Qubit | Typical gate speed | Main challenge |
|---|---|---|---|
| Superconducting | Circuit with Josephson junctions | Tens of ns | Coherence, wiring, cooling |
| Trapped ions | Levels of a single ion | Microseconds | Speed, scaling long chains |
| Photonic | Photon path or polarization | Fast, but probabilistic | Loss, photon sources |
| Neutral atoms | Levels of a trapped atom | Around a microsecond | Atom loss, Rydberg decay |
| Spin qubits | Electron spin in a dot | Tens of ns to microseconds | Variability, charge noise |
| Topological | Non-local parity of anyons | Not yet established | Making the qubit at all |

These are rough guides and change quickly. No platform has clearly won. Look for improvements in error rates, logical qubits and connectivity, not just qubit counts.

## Common mistakes

- "Topological qubits need no error correction." They would need much less, but non-Clifford gates and residual errors still need care.
- "More physical qubits always means a better computer." Error rates decide how many logical qubits you get.

## Key takeaways

- Non-abelian anyons store information non-locally; braiding performs gates.
- Majorana braiding gives only Clifford gates; T needs magic states.
- Logical qubits cost many physical qubits, and lower error rates shrink that cost.
$md$)
)
insert into public.lessons
  (course_id, title, slug, description, content, order_index, duration_minutes, is_published)
select course.id, d.title, d.slug, d.description, d.content, d.order_index, d.duration_minutes, false
from drafts d
cross join course
where not exists (select 1 from public.lessons l where l.slug = d.slug);

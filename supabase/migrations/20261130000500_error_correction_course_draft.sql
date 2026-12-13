-- ============================================================================
-- DRAFT course: Quantum Noise & Error Correction (6 lessons).
--
-- Everything is inserted UNPUBLISHED. Have an expert check the lessons, then
-- publish them in Admin → Lessons and the course in Admin → Courses.
-- Running this again changes nothing that already exists.
-- ============================================================================

insert into public.courses (title, slug, description, level, is_published, created_at)
select 'Quantum Noise & Error Correction', 'quantum-error-correction-course',
       'Why qubits fail and how codes, stabilizers and fault tolerance keep a computation correct.',
       'Advanced', false, now() + interval '9 seconds'
where not exists (select 1 from public.courses where slug = 'quantum-error-correction-course');

with course as (
  select id from public.courses where slug = 'quantum-error-correction-course'
),
drafts (order_index, slug, title, description, duration_minutes, content) as (
  values
  (1, 'noise-and-decoherence', 'Noise and Decoherence',
   'How the environment disturbs qubits, written as quantum channels, and what T1 and T2 measure.', 30,
$md$# Noise and Decoherence

## Learning objectives

- Describe noise as a quantum channel with Kraus operators.
- Tell the bit-flip, phase-flip, depolarizing and amplitude-damping channels apart.
- Explain what $T_1$ and $T_2$ measure.
- Say why error correction is harder for qubits than for bits.

## Two kinds of error

A **coherent** error is a wrong unitary, for example a rotation by $91^\circ$ instead of $90^\circ$. An **incoherent** error comes from the qubit interacting with its environment. The qubit becomes entangled with things we do not track, so its own state becomes mixed. This is **decoherence**.

A pure state can no longer describe the qubit. We use the density matrix $\rho$.

## Quantum channels

Any physical noise process can be written as

$$\rho \;\to\; \mathcal{E}(\rho) = \sum_k K_k\,\rho\,K_k^\dagger, \qquad \sum_k K_k^\dagger K_k = I$$

The $K_k$ are **Kraus operators**. The condition on the right keeps the trace equal to 1.

Common single-qubit channels, each with error probability $p$:

- **Bit flip:** $\mathcal{E}(\rho)=(1-p)\rho+pX\rho X$.
- **Phase flip:** $\mathcal{E}(\rho)=(1-p)\rho+pZ\rho Z$.
- **Depolarizing:** $\mathcal{E}(\rho)=(1-p)\rho+\frac{p}{3}(X\rho X+Y\rho Y+Z\rho Z)$. This equals $(1-\frac{4p}{3})\rho+\frac{4p}{3}\frac{I}{2}$, so the Bloch vector shrinks by the factor $1-\frac{4p}{3}$.

## Amplitude damping and T1

An excited qubit can lose energy and fall from $|1\rangle$ to $|0\rangle$. The Kraus operators are

$$K_0=\begin{pmatrix}1&0\\0&\sqrt{1-\gamma}\end{pmatrix},\qquad K_1=\begin{pmatrix}0&\sqrt{\gamma}\\0&0\end{pmatrix}$$

Working out $K_0\rho K_0^\dagger+K_1\rho K_1^\dagger$ gives

- $\rho_{11}\to(1-\gamma)\rho_{11}$ and $\rho_{00}\to\rho_{00}+\gamma\rho_{11}$;
- $\rho_{01}\to\sqrt{1-\gamma}\,\rho_{01}$.

Over time $\gamma=1-e^{-t/T_1}$. So the population of $|1\rangle$ decays as $e^{-t/T_1}$. $T_1$ is the **relaxation time**.

## Dephasing and T2

The off-diagonal entries $\rho_{01}$ hold the relative phase. They decay as $e^{-t/T_2}$. $T_2$ is the **coherence time**. Energy loss alone already shrinks $\rho_{01}$ by $\sqrt{1-\gamma}=e^{-t/2T_1}$, so always

$$T_2 \le 2T_1$$

Extra phase noise, such as a slowly drifting qubit frequency, makes $T_2$ shorter still.

## Worked example

A qubit in $|+\rangle$ goes through a phase-flip channel with $p=0.1$.

$$\rho=\frac12\begin{pmatrix}1&1\\1&1\end{pmatrix},\qquad Z\rho Z=\frac12\begin{pmatrix}1&-1\\-1&1\end{pmatrix}$$

$$\mathcal{E}(\rho)=0.9\rho+0.1\,Z\rho Z=\frac12\begin{pmatrix}1&0.8\\0.8&1\end{pmatrix}$$

- In the $Z$ basis, $P(0)=P(1)=0.5$, exactly as before. The noise is invisible there.
- In the $X$ basis, $P(+)=\langle+|\rho|+\rangle=\frac14(1+0.8+0.8+1)=0.9$. Before the noise it was 1.

Now a $T_2$ example. With $T_2=100\ \mu s$, after $50\ \mu s$ the off-diagonal entry is multiplied by $e^{-0.5}\approx0.61$.

## Why qubits are harder than bits

- **No cloning:** we cannot copy an unknown state to make backups.
- **Measurement disturbs:** looking at the data destroys the superposition.
- **Errors are continuous:** a small rotation is not simply "flipped" or "not flipped".

Later lessons show how codes get around all three.

## Common mistakes

- "Decoherence means the qubit flips." Pure dephasing changes no populations at all.
- "$T_2$ can be longer than $2T_1$." It cannot.
- Checking for noise only in the $Z$ basis. Phase errors show up only after a change of basis.

## Key takeaways

- Noise is a channel $\rho\to\sum_kK_k\rho K_k^\dagger$.
- $T_1$ measures energy loss; $T_2$ measures loss of phase, and $T_2\le2T_1$.
- Bit flips and phase flips are the two basic error types.
$md$),
  (2, 'bit-flip-and-phase-flip-codes', 'The Bit-Flip and Phase-Flip Codes',
   'Three-qubit codes that find an error by measuring parities, without reading the data.', 30,
$md$# The Bit-Flip and Phase-Flip Codes

## Learning objectives

- Encode one qubit into three without copying it.
- Measure a syndrome and read a syndrome table.
- Explain why the bit-flip code cannot fix phase errors, and how the phase-flip code does.

## The classical idea

Send each bit three times: $0\to000$, $1\to111$, and take a majority vote. If each bit flips independently with probability $p$, the vote fails only when two or three bits flip:

$$p_{\text{fail}} = 3p^2(1-p)+p^3 = 3p^2-2p^3$$

For $p=0.1$ this is $0.028$, better than $0.1$. The code helps whenever $p<\frac12$.

## Encoding a qubit

We cannot copy $\alpha|0\rangle+\beta|1\rangle$. Instead, two CNOTs from the data qubit onto two fresh $|0\rangle$ qubits give

$$\alpha|0\rangle+\beta|1\rangle \;\to\; \alpha|000\rangle+\beta|111\rangle$$

This is **not** three copies. Three copies would be $(\alpha|0\rangle+\beta|1\rangle)^{\otimes3}$, which contains terms like $|001\rangle$. The encoded state is entangled.

## Syndrome measurement

Measuring each qubit would destroy the superposition. Instead we measure two **parities**: $Z_1Z_2$ and $Z_2Z_3$. Each has value $+1$ if the two bits agree and $-1$ if they differ. Both $|000\rangle$ and $|111\rangle$ give $+1$ for both, so these measurements learn nothing about $\alpha$ and $\beta$.

In a circuit, a parity is measured with an ancilla in $|0\rangle$: a CNOT from each of the two data qubits onto the ancilla, then a measurement of the ancilla.

| Error | $Z_1Z_2$ | $Z_2Z_3$ | Correction |
|---|---|---|---|
| none | $+1$ | $+1$ | none |
| $X_1$ | $-1$ | $+1$ | $X_1$ |
| $X_2$ | $-1$ | $-1$ | $X_2$ |
| $X_3$ | $+1$ | $-1$ | $X_3$ |

## Worked example

An $X$ error hits qubit 2:

$$\alpha|000\rangle+\beta|111\rangle \;\to\; \alpha|010\rangle+\beta|101\rangle$$

- $Z_1Z_2$: in $|010\rangle$ bits 1 and 2 are $0,1$; in $|101\rangle$ they are $1,0$. Both differ, so the result is $-1$ for the whole state.
- $Z_2Z_3$: bits 2 and 3 are $1,0$ and $0,1$. Again $-1$.

The syndrome $(-1,-1)$ points to qubit 2. Applying $X_2$ gives back $\alpha|000\rangle+\beta|111\rangle$. The state was an eigenstate of both checks, so measuring them did not disturb it.

## The weak spot

A $Z$ error on any qubit gives

$$Z_1(\alpha|000\rangle+\beta|111\rangle)=\alpha|000\rangle-\beta|111\rangle$$

Both parities are still $+1$, so nothing is detected, and the logical state has changed. The bit-flip code protects against $X$ errors only.

## The phase-flip code

In the Hadamard basis, $Z$ acts like a bit flip: $Z|+\rangle=|-\rangle$ and $Z|-\rangle=|+\rangle$. So encode with the same CNOTs, then apply $H$ to all three qubits:

$$|0_L\rangle=|{+}{+}{+}\rangle,\qquad |1_L\rangle=|{-}{-}{-}\rangle$$

The checks become $X_1X_2$ and $X_2X_3$. A $Z$ error on qubit $j$ gives the same pattern as $X_j$ in the table above.

**Check:** $Z_3$ turns $\alpha|{+}{+}{+}\rangle+\beta|{-}{-}{-}\rangle$ into $\alpha|{+}{+}{-}\rangle+\beta|{-}{-}{+}\rangle$. Since $X|+\rangle=|+\rangle$ and $X|-\rangle=-|-\rangle$, $X_2X_3$ gives $(+1)(-1)=-1$ on the first term and $(-1)(+1)=-1$ on the second. $X_1X_2$ gives $+1$ on both. The syndrome $(+1,-1)$ says: apply $Z_3$.

## Common mistakes

- Measuring the data qubits to find the error. Only parities may be measured.
- Thinking encoding copies the state. It entangles it.
- Expecting two errors to be fixed. Two flips fool the majority, and the "correction" completes a logical error.

## Key takeaways

- A syndrome tells you which error happened, not what the data is.
- The bit-flip code fixes one $X$; the phase-flip code fixes one $Z$.
- Neither fixes both. The next lesson combines them.
$md$),
  (3, 'shor-and-steane-codes', 'The Shor and Steane Codes',
   'The first codes that correct any single-qubit error, and why that is enough.', 35,
$md$# The Shor and Steane Codes

## Learning objectives

- Explain why correcting $X$ and $Z$ is enough to correct any single-qubit error.
- Build the nine-qubit Shor code and read its syndromes.
- Build the seven-qubit Steane code from the classical Hamming code.

## Errors become discrete

Any operator on one qubit can be written as

$$E = e_0I+e_1X+e_2Y+e_3Z,\qquad Y=iXZ$$

When we measure the syndrome, the state collapses onto **one** of the terms $I, X, Y, Z$ on that qubit. So a code that corrects $X$, $Z$ and their product on any one qubit corrects every single-qubit error, even a small continuous rotation. This is the **digitization of errors**.

## The Shor code

Nest the two codes from the last lesson. First apply the phase-flip code, then protect each of its three qubits with the bit-flip code:

$$|0_L\rangle=\frac{1}{2\sqrt2}\big(|000\rangle+|111\rangle\big)^{\otimes3},\qquad |1_L\rangle=\frac{1}{2\sqrt2}\big(|000\rangle-|111\rangle\big)^{\otimes3}$$

Nine qubits form three **blocks**: qubits 1–3, 4–6 and 7–9.

**Bit-flip checks** (inside each block): $Z_1Z_2,\ Z_2Z_3,\ Z_4Z_5,\ Z_5Z_6,\ Z_7Z_8,\ Z_8Z_9$.

**Phase-flip checks** (between blocks): $X_1X_2X_3X_4X_5X_6$ and $X_4X_5X_6X_7X_8X_9$.

A $Z$ on any qubit of a block turns $|000\rangle+|111\rangle$ into $|000\rangle-|111\rangle$, a sign change of the block. The $X$ checks compare signs of neighbouring blocks.

| $Z$ error in | $X_1\cdots X_6$ | $X_4\cdots X_9$ |
|---|---|---|
| block 1 | $-1$ | $+1$ |
| block 2 | $-1$ | $-1$ |
| block 3 | $+1$ | $-1$ |

$Z_1$, $Z_2$ and $Z_3$ give the same syndrome. That is fine: they act the same way on the code, so applying $Z$ to any qubit of the block fixes it. A code like this is called **degenerate**.

## Worked example: a Y error

Let $Y_5=iX_5Z_5$ hit qubit 5.

- $Y$ anticommutes with $Z$, so $Z_4Z_5=-1$ and $Z_5Z_6=-1$. That points to $X$ on qubit 5.
- $Y$ anticommutes with $X$, and qubit 5 is in both $X$ checks, so both give $-1$. That points to a $Z$ in block 2.

Apply $X_5$ and $Z_5$. The leftover factor $i$ is a global phase and does not matter.

## The Steane code

The classical $[7,4,3]$ Hamming code has parity-check matrix

$$H=\begin{pmatrix}0&0&0&1&1&1&1\\0&1&1&0&0&1&1\\1&0&1&0&1&0&1\end{pmatrix}$$

Column $j$ is the number $j$ in binary. Use each row twice, once with $X$ and once with $Z$:

- $X_4X_5X_6X_7,\quad X_2X_3X_6X_7,\quad X_1X_3X_5X_7$
- $Z_4Z_5Z_6Z_7,\quad Z_2Z_3Z_6Z_7,\quad Z_1Z_3Z_5Z_7$

An $X$ error on qubit $j$ flips exactly the $Z$ checks whose row has a 1 in column $j$. So the three $Z$-check results, read top to bottom, spell $j$ in binary. The same holds for $Z$ errors and the $X$ checks.

The logical states are

$$|0_L\rangle=\frac{1}{\sqrt8}\sum_{c}|c\rangle,\qquad |1_L\rangle=X^{\otimes7}|0_L\rangle$$

where $c$ runs over the eight words $0000000,\ 0001111,\ 0110011,\ 0111100,\ 1010101,\ 1011010,\ 1100110,\ 1101001$.

## Worked example: reading a Steane syndrome

- $X_5$: $Z_4Z_5Z_6Z_7=-1$, $Z_2Z_3Z_6Z_7=+1$, $Z_1Z_3Z_5Z_7=-1$. Writing $-1$ as 1 gives $101=5$. Apply $X_5$.
- $Z_3$: the $X$ checks give $0,1,1$, so $011=3$. Apply $Z_3$.
- $Y_6$: both sets give $110=6$. Apply $Y_6$.

## Comparing the codes

Shor uses 9 qubits and 8 checks; Steane uses 7 qubits and 6 checks. Both have distance 3 and are written $[[9,1,3]]$ and $[[7,1,3]]$: physical qubits, logical qubits, distance. Any single error is corrected. The smallest such code uses 5 qubits.

The Steane code has a bonus: $H$, $X$, $Z$ and CNOT act on the logical qubit when applied to each physical qubit separately. ($S$ on every qubit gives the logical $S^\dagger$.)

## Common mistakes

- "A rotation by a tiny angle needs its own correction." Syndrome measurement turns it into $I$ or a Pauli error.
- "Different syndromes are needed for every error." Errors that act the same on the code may share one.

## Key takeaways

- Correcting $X$ and $Z$ on one qubit corrects every single-qubit error.
- Shor nests the phase-flip and bit-flip codes: 9 qubits.
- Steane uses the Hamming code twice: 7 qubits, and the syndrome spells the error position.
$md$),
  (4, 'stabilizer-formalism', 'The Stabilizer Formalism',
   'Describing codes by the Pauli operators that leave them unchanged.', 35,
$md$# The Stabilizer Formalism

## Learning objectives

- Decide quickly whether two Pauli strings commute.
- Describe a code by its stabilizer generators.
- Compute a syndrome from commutation alone.
- Find logical operators and the distance of a code.

## Pauli strings

A Pauli string on $n$ qubits is a tensor product of $I, X, Y, Z$, possibly with a factor $\pm1$ or $\pm i$, for example $X\otimes Z\otimes I = XZI$. Two Pauli strings always either **commute** or **anticommute**. The rule:

> Count the positions where both are non-identity and different. If the count is even, they commute; if odd, they anticommute.

Example: $XZZXI$ and $IXZZX$ differ at positions 2 and 4 (position 3 has $Z$ and $Z$). Two positions, so they commute.

## Stabilizers

A state $|\psi\rangle$ is **stabilized** by $g$ if $g|\psi\rangle=|\psi\rangle$. A stabilizer code is chosen by a group $S$ of commuting Pauli strings that does not contain $-I$. The code space is the set of states stabilized by every element of $S$.

If $S$ has $n-k$ independent generators on $n$ qubits, the code stores $k$ logical qubits. The three-qubit bit-flip code has $S=\langle Z_1Z_2,\ Z_2Z_3\rangle$: $n=3$, two generators, $k=1$.

## Worked example: a Bell state

$|\Phi^+\rangle=\frac{1}{\sqrt2}(|00\rangle+|11\rangle)$ is stabilized by $XX$ and $ZZ$:

- $XX$ swaps $|00\rangle$ and $|11\rangle$, so the sum is unchanged.
- $ZZ$ gives $(+1)(+1)$ on $|00\rangle$ and $(-1)(-1)$ on $|11\rangle$.

Their product is $XZ\otimes XZ=(-iY)\otimes(-iY)=-YY$. Check directly: $YY|00\rangle=(i|1\rangle)(i|1\rangle)=-|11\rangle$ and $YY|11\rangle=-|00\rangle$, so $YY|\Phi^+\rangle=-|\Phi^+\rangle$. Indeed $-YY$ stabilizes the state. Two generators on two qubits give $k=0$: a single state.

## Syndromes from commutation

Let an error $E$ hit a code state. For each generator $g$:

- if $E$ commutes with $g$, then $gE|\psi\rangle=E|\psi\rangle$ and $g$ reads $+1$;
- if $E$ anticommutes with $g$, then $gE|\psi\rangle=-E|\psi\rangle$ and $g$ reads $-1$.

So the syndrome is just the list of generators that $E$ anticommutes with. No state vectors are needed.

## Worked example: the five-qubit code

The generators are $XZZXI,\ IXZZX,\ XIXZZ,\ ZXIXZ$. Four generators on five qubits give $k=1$. Each entry below lists the four syndrome bits (1 means anticommutes):

| Qubit | $X$ | $Y$ | $Z$ |
|---|---|---|---|
| 1 | 0001 | 1011 | 1010 |
| 2 | 1000 | 1101 | 0101 |
| 3 | 1100 | 1110 | 0010 |
| 4 | 0110 | 1111 | 1001 |
| 5 | 0011 | 0111 | 0100 |

Check one entry: $Z$ on qubit 1 meets $X$ in the first generator (anticommute), $I$ in the second, $X$ in the third (anticommute), $Z$ in the fourth (commute). Result: 1010. All 15 syndromes are different and none is 0000, so every single-qubit error is corrected. There are exactly $2^4-1=15$ nonzero syndromes, so this code is as small as possible.

## Measuring a generator

To measure $g$: prepare an ancilla in $|+\rangle$, apply $g$ controlled on the ancilla, apply $H$ to the ancilla, and measure it. Outcome 0 means $+1$, outcome 1 means $-1$. For $Z$-type checks this reduces to CNOTs from the data qubits onto an ancilla in $|0\rangle$.

## Logical operators and distance

A **logical operator** commutes with every stabilizer but is not itself in $S$. It changes the encoded information without changing any syndrome. For the bit-flip code, $\bar X=X_1X_2X_3$ and $\bar Z=Z_1$.

The **distance** $d$ is the smallest weight of a logical operator. A code with distance $d$ is written $[[n,k,d]]$ and corrects $\lfloor (d-1)/2\rfloor$ errors. The bit-flip code has $\bar Z=Z_1$ of weight 1, so as a full quantum code it is $[[3,1,1]]$: it corrects no arbitrary error, only $X$ errors.

## CSS codes

When every generator is all-$X$ or all-$Z$, the code is a **CSS code** (Calderbank–Shor–Steane). The Shor, Steane and surface codes are all CSS codes. Bit flips and phase flips are then found separately.

## Common mistakes

- Counting all positions where the strings differ. Positions with an $I$ do not count.
- Forgetting signs: $-YY$, not $YY$, stabilizes $|\Phi^+\rangle$.
- Calling the bit-flip code distance 3. Against all Pauli errors its distance is 1.

## Key takeaways

- A code is the common $+1$ space of a commuting Pauli group.
- The syndrome is which generators the error anticommutes with.
- Logical operators commute with $S$ but are not in it; their minimum weight is the distance.
$md$),
  (5, 'surface-codes', 'Surface Codes',
   'A code laid out on a grid, with local checks and a high threshold.', 35,
$md$# Surface Codes

## Learning objectives

- Describe the layout and checks of a distance-3 surface code.
- Read a surface-code syndrome and see why decoding is a matching problem.
- Estimate how the logical error rate falls as the distance grows.

## Why a grid?

Real chips connect each qubit only to its neighbours. The surface code needs nothing more: every check acts on at most four neighbouring qubits. It also tolerates a high physical error rate, about 1% per operation. These two facts make it the leading choice for superconducting hardware.

## The distance-3 layout

Put nine data qubits on a $3\times3$ grid:

$$\begin{matrix}1&2&3\\4&5&6\\7&8&9\end{matrix}$$

The checks sit on the squares between them, in a checkerboard of $X$ and $Z$ types, with half-squares on the edges:

- $X$ checks: $X_1X_2X_4X_5,\ X_5X_6X_8X_9,\ X_2X_3,\ X_7X_8$
- $Z$ checks: $Z_1Z_4,\ Z_2Z_3Z_5Z_6,\ Z_4Z_5Z_7Z_8,\ Z_6Z_9$

Every $X$ check overlaps every $Z$ check on 0 or 2 qubits, so all checks commute. Eight checks on nine qubits leave one logical qubit. Each check is measured by its own ancilla, so the patch uses $9+8=17$ qubits. In general a distance-$d$ patch uses $d^2$ data and $d^2-1$ ancilla qubits.

## Logical operators

$\bar Z=Z_1Z_2Z_3$ (the top row) and $\bar X=X_1X_4X_7$ (the left column). Check $\bar Z$: it overlaps $X_1X_2X_4X_5$ on $\{1,2\}$ and $X_2X_3$ on $\{2,3\}$, and misses the other two $X$ checks, so it commutes with all of them. $\bar X$ and $\bar Z$ share only qubit 1, so they anticommute, as logical $X$ and $Z$ must. Both have weight 3, so $d=3$.

## Syndrome table for X errors

Name the $Z$ checks $A=Z_1Z_4$, $B=Z_2Z_3Z_5Z_6$, $C=Z_4Z_5Z_7Z_8$, $D=Z_6Z_9$. An $X$ error lights up the $Z$ checks that contain its qubit:

| Error | Checks with $-1$ |
|---|---|
| $X_1$ | $A$ |
| $X_2$ or $X_3$ | $B$ |
| $X_4$ | $A, C$ |
| $X_5$ | $B, C$ |
| $X_6$ | $B, D$ |
| $X_7$ or $X_8$ | $C$ |
| $X_9$ | $D$ |

$X_2$ and $X_3$ share a syndrome, but $X_2X_3$ is a stabilizer, so fixing either one works. The same holds for $X_7$ and $X_8$. $Z$ errors are found the same way by the $X$ checks.

## Decoding is matching

A chain of errors lights up checks only at its **ends**. The decoder sees the lit checks and guesses the shortest chain that explains them. A standard method is **minimum-weight perfect matching**. The guess is right if the guess and the true error together form a stabilizer, and wrong if they form a logical operator.

## Worked example: when d = 3 fails

Errors $X_1$ and $X_4$ both hit. $X_1$ lights $A$; $X_4$ lights $A$ and $C$. Check $A$ is flipped twice, so only $C$ shows. The decoder picks a single error, say $X_7$. The total is $X_1X_4X_7=\bar X$: a logical error. Two errors beat a distance-3 code, as expected.

## Scaling with distance

Below threshold, a useful rule of thumb is

$$p_L \approx A\left(\frac{p}{p_{\text{th}}}\right)^{(d+1)/2}$$

Take $A=0.1$ and $p/p_{\text{th}}=0.1$:

| $d$ | Qubits $2d^2-1$ | $p_L$ per round |
|---|---|---|
| 3 | 17 | $10^{-3}$ |
| 5 | 49 | $10^{-4}$ |
| 7 | 97 | $10^{-5}$ |

Each step of 2 in distance divides $p_L$ by 10. To reach $10^{-12}$ we need $(d+1)/2=11$, so $d=21$ and $2\cdot21^2-1=881$ qubits for one logical qubit. In 2024 Google reported a distance-7 surface code whose logical error rate roughly halved with each step of 2 in distance, the first clear demonstration below threshold.

## Measurement errors

Ancilla readouts are noisy too. So the checks are measured repeatedly, about $d$ rounds, and the decoder looks for chains in space **and time**.

## Common mistakes

- "One logical qubit needs 9 qubits." With ancillas it is 17, and practical distances need hundreds.
- "Every lit check marks an error." Lit checks mark the ends of error chains.
- "Bigger is always better." Only below threshold does a larger patch help.

## Key takeaways

- Weight-4 local checks on a grid; $2d^2-1$ qubits per patch.
- Decoding pairs up lit checks with short chains.
- Below threshold, each increase of the distance by 2 multiplies $p_L$ by about $p/p_{\text{th}}$.
$md$),
  (6, 'fault-tolerance-and-thresholds', 'Fault Tolerance and the Threshold Theorem',
   'Computing on encoded qubits with noisy gates, and why a low enough error rate is all we need.', 35,
$md$# Fault Tolerance and the Threshold Theorem

## Learning objectives

- Explain why error correction must itself be fault tolerant.
- Track how errors spread through a CNOT.
- Say what transversal gates and magic states are for.
- Compute logical error rates for a concatenated code.

## The problem

Syndrome measurement uses gates and ancillas, and they are noisy too. A careless circuit can turn one fault into several errors in the same code block, and then the code fails. A procedure is **fault tolerant** if any single fault leads to at most one error per block, which the code can then correct.

## How errors spread

A CNOT copies $X$ errors forward and $Z$ errors backward:

$$\text{CNOT}\,(X\otimes I)\,\text{CNOT}=X\otimes X,\qquad \text{CNOT}\,(I\otimes Z)\,\text{CNOT}=Z\otimes Z$$

(control first, target second). Suppose one ancilla is the control of four CNOTs onto four data qubits, to measure $X_1X_2X_3X_4$. An $X$ fault on the ancilla after the second CNOT is copied onto data qubits 3 and 4: two errors from one fault. Remedies include **cat-state ancillas** (Shor), **flag qubits** that detect such faults, and code layouts like the surface code, where the order of the CNOTs is chosen so that these errors stay harmless.

## Transversal gates

A **transversal** gate acts on qubit $j$ of one block only together with qubit $j$ of another block. One fault then touches at most one qubit per block. In the Steane code, $H$, $S$ and CNOT can be done transversally.

But the **Eastin–Knill theorem** says no code has a universal set of transversal gates. Something else is needed, usually for the $T$ gate.

## Magic states

Prepare many noisy copies of $|T\rangle=T|+\rangle$, purify them with a **distillation** circuit, then use one copy with Clifford gates and a measurement to apply $T$. The 15-to-1 protocol turns 15 states with error $p$ into one with error about $35p^3$. For $p=10^{-3}$ that is $3.5\times10^{-8}$. Magic-state factories take a large share of the qubits in most resource estimates.

## Concatenation

Encode each qubit of a code again with the same code. If a level fails with probability $p$, one level up fails with about $cp^2$, since two faults are needed. After $k$ levels:

$$p_k=\frac{(cp)^{2^k}}{c}=p_{\text{th}}\left(\frac{p}{p_{\text{th}}}\right)^{2^k},\qquad p_{\text{th}}=\frac1c$$

## Worked example

Let $c=100$, so $p_{\text{th}}=10^{-2}$, and $p=10^{-3}$.

| Level $k$ | $p_k$ | Steane qubits $7^k$ |
|---|---|---|
| 0 | $10^{-3}$ | 1 |
| 1 | $100\cdot(10^{-3})^2=10^{-4}$ | 7 |
| 2 | $100\cdot(10^{-4})^2=10^{-6}$ | 49 |
| 3 | $100\cdot(10^{-6})^2=10^{-10}$ | 343 |

The error falls doubly exponentially while the size grows only exponentially in $k$. Now try $p=2\times10^{-2}$, above threshold: $p_1=100\cdot(0.02)^2=0.04$. The error got **worse**.

## The threshold theorem

> If every physical operation fails with probability below a constant $p_{\text{th}}$, a computation of any length can be run with any desired accuracy, using an overhead that grows only polylogarithmically with the size of the computation.

It was proved in the late 1990s by several groups, including Aharonov and Ben-Or, Knill, Laflamme and Zurek, and Kitaev. The threshold is not one universal number. It depends on the code and the noise model: early estimates for concatenated codes were around $10^{-5}$ to $10^{-4}$, while the surface code reaches about $10^{-2}$.

## Correction versus mitigation

**Error mitigation** reduces bias in measured averages, for example by running at several noise levels and extrapolating to zero noise. It needs no extra qubits, but its cost in shots grows quickly with circuit size. **Error correction** removes errors as they happen and scales to long computations, at a cost in qubits.

## Common mistakes

- "Below threshold, errors vanish." They become as rare as we like, at a cost.
- "Transversal gates give everything." Eastin–Knill rules that out.
- "The threshold is 1%." It depends on the code, the circuits and the noise.

## Key takeaways

- Fault tolerance stops one fault from becoming many errors in a block.
- Transversal Clifford gates plus distilled magic states give a universal gate set.
- Below threshold, concatenation drives $p_k$ down as $(p/p_{\text{th}})^{2^k}$.
$md$)
)
insert into public.lessons
  (course_id, title, slug, description, content, order_index, duration_minutes, is_published)
select course.id, d.title, d.slug, d.description, d.content, d.order_index, d.duration_minutes, false
from drafts d
cross join course
where not exists (select 1 from public.lessons l where l.slug = d.slug);

-- ============================================================================
-- DRAFT course: Quantum Information & Communication (6 lessons).
--
-- Everything is inserted UNPUBLISHED. Have an expert check the lessons, then
-- publish them in Admin → Lessons and the course in Admin → Courses.
-- Running this again changes nothing that already exists.
-- ============================================================================

insert into public.courses (title, slug, description, level, is_published, created_at)
select 'Quantum Information & Communication', 'quantum-information-course',
       'How quantum states carry, protect and share information, from entropy to quantum key distribution.',
       'Intermediate', false, now() + interval '7 seconds'
where not exists (select 1 from public.courses where slug = 'quantum-information-course');

with course as (
  select id from public.courses where slug = 'quantum-information-course'
),
drafts (order_index, slug, title, description, duration_minutes, content) as (
  values
  (1, 'density-matrices-and-mixed-states', 'Density Matrices and Mixed States',
   'Describing a qubit when you are not sure which state it is in.', 30,
$md$# Density Matrices and Mixed States

## Learning objectives

- Write the density matrix of a pure state and of a mixture.
- Compute probabilities and the purity from a density matrix.
- Tell a superposition from a mixture.
- Find the state of one qubit of an entangled pair with the partial trace.

## Why state vectors are not enough

A state vector $|\psi\rangle$ describes a qubit we know exactly. Often we do not. A source might send $|0\rangle$ with probability $\frac34$ and $|+\rangle$ with probability $\frac14$. This is an **ensemble** $\{p_i, |\psi_i\rangle\}$, and no single state vector gives the right predictions for it.

## The density matrix

We combine the ensemble into one matrix:

$$\rho = \sum_i p_i\,|\psi_i\rangle\langle\psi_i|$$

For a pure state this is just $\rho = |\psi\rangle\langle\psi|$. Every density matrix is

- **Hermitian:** $\rho^\dagger = \rho$;
- **positive:** $\langle\phi|\rho|\phi\rangle \ge 0$ for every $|\phi\rangle$;
- **normalized:** $\operatorname{Tr}\rho = 1$.

The rules from state vectors carry over:

- probability of outcome $|m\rangle$: $P(m) = \langle m|\rho|m\rangle$, the diagonal entry in that basis;
- expectation value: $\langle A\rangle = \operatorname{Tr}(\rho A)$;
- a gate $U$ maps $\rho \to U\rho U^\dagger$.

## Pure or mixed?

The **purity** $\operatorname{Tr}(\rho^2)$ tells them apart. It equals $1$ for a pure state and is smaller for a mixture. The most mixed qubit is $\rho = \frac{I}{2}$, with purity $\frac12$.

On the Bloch sphere, every qubit density matrix can be written

$$\rho = \tfrac12\big(I + r_xX + r_yY + r_zZ\big),\qquad |\vec r| \le 1$$

Pure states lie on the surface ($|\vec r|=1$); mixed states lie inside, and $\frac I2$ is the center. The purity is $\frac{1+|\vec r|^2}{2}$.

## Different mixtures, same matrix

An equal mixture of $|0\rangle$ and $|1\rangle$ gives $\frac I2$. So does an equal mixture of $|+\rangle$ and $|-\rangle$. No measurement can tell these two preparations apart, because every prediction comes from $\rho$. The density matrix holds everything that can be observed.

## Mixed states from entanglement

For two qubits in state $\rho_{AB}$, the state of $A$ alone is the **partial trace** over $B$:

$$\rho_A = \operatorname{Tr}_B\,\rho_{AB} = \sum_j \big(I\otimes\langle j|\big)\,\rho_{AB}\,\big(I\otimes|j\rangle\big)$$

In practice: each term $|a\,b\rangle\langle c\,d|$ becomes $|a\rangle\langle c|$ if $b=d$ and disappears otherwise. For the Bell state $|\Phi^+\rangle = \frac{|00\rangle+|11\rangle}{\sqrt2}$, only $|00\rangle\langle00|$ and $|11\rangle\langle11|$ survive, so $\rho_A = \frac I2$. The pair is in a pure state, yet each qubit alone is maximally mixed.

## Worked example

Take the ensemble $\frac34$ of $|0\rangle$ and $\frac14$ of $|+\rangle$:

$$\rho = \frac34\begin{pmatrix}1&0\\0&0\end{pmatrix} + \frac14\cdot\frac12\begin{pmatrix}1&1\\1&1\end{pmatrix} = \begin{pmatrix}\frac78&\frac18\\[2pt]\frac18&\frac18\end{pmatrix}$$

- Trace: $\frac78+\frac18 = 1$.
- $P(0) = \frac78$.
- $P(+) = \frac12(\rho_{00}+\rho_{01}+\rho_{10}+\rho_{11}) = \frac12\cdot\frac{10}{8} = \frac58$. Directly: $\frac34\cdot\frac12 + \frac14\cdot1 = \frac58$.
- Purity: $\left(\frac78\right)^2 + 2\left(\frac18\right)^2 + \left(\frac18\right)^2 = \frac{52}{64} = \frac{13}{16}$, so the state is mixed.
- Bloch vector: $r_z = \rho_{00}-\rho_{11} = \frac34$, $r_x = 2\,\mathrm{Re}\,\rho_{01} = \frac14$, $r_y=0$. Then $\frac{1+|\vec r|^2}{2} = \frac{1+10/16}{2} = \frac{13}{16}$, as before.

## Common mistakes

- "A mixture is the same as a superposition." $|+\rangle$ and $\frac I2$ both give 50/50 in the $Z$ basis, but measuring in the $X$ basis gives $+$ every time for $|+\rangle$ and 50/50 for $\frac I2$.
- "The ensemble can be read off from $\rho$." Many ensembles give the same $\rho$.
- Treating off-diagonal entries as probabilities. They describe coherence, and they change when you change basis.

## Key takeaways

- $\rho = \sum_i p_i|\psi_i\rangle\langle\psi_i|$ describes pure and mixed states alike.
- $\operatorname{Tr}(\rho^2) = 1$ exactly for pure states.
- Part of an entangled pure state is a mixed state, found with the partial trace.
$md$),
  (2, 'quantum-entropy', 'Von Neumann Entropy and Quantum Information',
   'Measuring uncertainty and entanglement in bits.', 30,
$md$# Von Neumann Entropy and Quantum Information

## Learning objectives

- Compute the Shannon entropy of a probability distribution.
- Compute the von Neumann entropy of a density matrix from its eigenvalues.
- Use entropy to measure the entanglement of a pure two-part state.
- State what the Holevo bound says about one qubit.

## Shannon entropy

For outcomes with probabilities $p_i$, the **Shannon entropy** is

$$H(p) = -\sum_i p_i\log_2 p_i$$

measured in bits (with $0\log 0 = 0$). A fair coin has $H = 1$. A coin that always lands heads has $H = 0$. Shannon showed that a long message from such a source can be compressed to about $H$ bits per symbol, and no further.

## Von Neumann entropy

The quantum version uses the density matrix:

$$S(\rho) = -\operatorname{Tr}(\rho\log_2\rho) = -\sum_i \lambda_i\log_2\lambda_i$$

where $\lambda_i$ are the **eigenvalues** of $\rho$. Some facts:

- $S = 0$ exactly for pure states.
- For a system of dimension $d$, $S \le \log_2 d$, with equality for $\frac Id$. One qubit has at most 1 bit of entropy.
- $S(U\rho U^\dagger) = S(\rho)$: gates do not change it.

Use the eigenvalues, not the diagonal in some basis. The state $|+\rangle$ measured in the $Z$ basis gives a fair coin, with Shannon entropy 1, yet $S(|+\rangle\langle+|) = 0$. Measuring in a basis never gives less than $S(\rho)$; the eigenbasis gives exactly $S(\rho)$.

## Entanglement entropy

For a pure state of two parts, $|\psi\rangle_{AB}$, the two reduced states have the same nonzero eigenvalues, so $S(\rho_A) = S(\rho_B)$. This number is the **entanglement entropy**.

- Product state: $S(\rho_A) = 0$.
- Bell state: $\rho_A = \frac I2$, so $S(\rho_A) = 1$. One Bell pair is called one **ebit**.

## Quantum correlations break classical rules

For classical variables, $H(X,Y) \ge H(X)$: the whole is never less uncertain than a part. For a Bell state, $S(AB) = 0$ but $S(A) = 1$. The **conditional entropy** $S(A|B) = S(AB) - S(B) = -1$ is negative, which never happens classically.

The **mutual information** $I(A{:}B) = S(A)+S(B)-S(AB)$ is $2$ for a Bell state. Two classically correlated bits reach at most 1.

## Compression and the Holevo bound

- **Schumacher compression:** $n$ copies of a source with density matrix $\rho$ can be stored in about $nS(\rho)$ qubits.
- **Holevo bound:** if Alice encodes a message into states $\rho_x$ with probabilities $p_x$, Bob can learn at most $\chi$ bits, where

  $$\chi = S\Big(\sum_x p_x\rho_x\Big) - \sum_x p_x S(\rho_x)$$

  Since $\chi \le \log_2 d$, **one qubit carries at most one classical bit**, although its amplitudes are continuous.

## Worked example

Take $|\psi\rangle = \frac{\sqrt3}{2}|00\rangle + \frac12|11\rangle$. Tracing out $B$:

$$\rho_A = \frac34|0\rangle\langle0| + \frac14|1\rangle\langle1|$$

It is already diagonal, so the eigenvalues are $\frac34$ and $\frac14$:

$$S(\rho_A) = -\tfrac34\log_2\tfrac34 - \tfrac14\log_2\tfrac14 = \tfrac34(2-\log_2 3) + \tfrac12 \approx 0.311 + 0.500 = 0.811$$

using $\log_2 3 \approx 1.585$. The state is entangled, but less than a Bell pair (1 bit).

## Common mistakes

- Taking the Shannon entropy of the diagonal in the wrong basis instead of the eigenvalues.
- Thinking a qubit can store unlimited classical data because $\alpha$ and $\beta$ are continuous. The Holevo bound says no.
- Using $S(\rho_A)$ as a measure of entanglement for mixed $\rho_{AB}$. Then it also counts classical noise.

## Key takeaways

- $S(\rho)$ is the Shannon entropy of the eigenvalues of $\rho$.
- For pure two-part states, $S(\rho_A)$ measures entanglement in ebits.
- Quantum conditional entropy can be negative.
- One qubit carries at most one bit of classical information.
$md$),
  (3, 'no-cloning-theorem', 'The No-Cloning Theorem',
   'Why an unknown quantum state cannot be copied.', 25,
$md$# The No-Cloning Theorem

## Learning objectives

- State the no-cloning theorem.
- Prove it in two ways: with inner products and with linearity.
- Say what it does not forbid.
- Connect it to secure communication and to faster-than-light signalling.

## The statement

There is no device that takes an **unknown** state $|\psi\rangle$ and a blank qubit $|0\rangle$ and outputs two copies:

$$U\,|\psi\rangle|0\rangle = |\psi\rangle|\psi\rangle \quad\text{for every }|\psi\rangle \qquad\text{(impossible)}$$

## Proof with inner products

Suppose $U$ copies two states $|\psi\rangle$ and $|\phi\rangle$. Unitaries preserve inner products, so compare before and after:

$$\langle\psi|\phi\rangle\,\langle0|0\rangle = \langle\psi|\phi\rangle^2$$

So $\langle\psi|\phi\rangle$ is $0$ or $1$. The two states must be orthogonal or identical. A single device can only copy a set of mutually orthogonal states.

The argument still works if the machine uses an extra environment that ends in a state depending on $|\psi\rangle$. Then $s = s^2\langle E_\psi|E_\phi\rangle$ with $s=\langle\psi|\phi\rangle$. If $s\ne0$, then $1 = |s|\,|\langle E_\psi|E_\phi\rangle| \le |s|$, so $|s| = 1$.

## Proof with linearity

A CNOT copies basis states: $|0\rangle|0\rangle\to|00\rangle$ and $|1\rangle|0\rangle\to|11\rangle$. By linearity,

$$\text{CNOT}\,|+\rangle|0\rangle = \frac{|00\rangle+|11\rangle}{\sqrt2}$$

But two copies would be

$$|+\rangle|+\rangle = \tfrac12\big(|00\rangle+|01\rangle+|10\rangle+|11\rangle\big)$$

These are different. A linear map that copies $|0\rangle$ and $|1\rangle$ makes an entangled pair from $|+\rangle$, not two copies.

## Worked example

How good is the CNOT "copier" on $|+\rangle$?

- Overlap with the ideal output: $\langle{+}{+}|\Phi^+\rangle = \frac12\cdot\frac{1}{\sqrt2}(1+1) = \frac1{\sqrt2}$, so the fidelity is $\left|\frac1{\sqrt2}\right|^2 = \frac12$.
- Each output qubit alone is $\frac I2$ (from the Bell state). Its fidelity with $|+\rangle$ is $\langle+|\tfrac I2|+\rangle = \frac12$.

Check the inner-product proof too: $|0\rangle$ and $|+\rangle$ have overlap $\frac1{\sqrt2}$, and $\frac1{\sqrt2}\ne\frac12 = \left(\frac1{\sqrt2}\right)^2$. No machine copies both.

## What is still allowed

- **Copying known states.** If you know $|\psi\rangle$, you can prepare as many as you like.
- **Copying classical information**, or any fixed orthogonal set, such as $|0\rangle$ and $|1\rangle$.
- **Approximate cloning.** The best universal $1\to2$ qubit cloner gives each copy fidelity $\frac56$.
- **Moving a state.** Teleportation transfers $|\psi\rangle$ but destroys the original.

## Why it matters

- **No faster-than-light signals.** If Bob could clone his half of an entangled pair, he could tell which basis Alice measured in and receive a message instantly. No-cloning blocks this.
- **Security.** An eavesdropper cannot copy the qubits in quantum key distribution and measure the copies later.
- **No simple backups.** Quantum error correction cannot just store copies; it spreads information over entangled qubits.
- **No amplifiers.** Quantum signals in fibre cannot be boosted like classical ones, which is why quantum networks need repeaters.

## Common mistakes

- "No-cloning means you cannot make the same state twice." You can, if you know how it was prepared.
- "CNOT is a copier." Only for basis states.

## Key takeaways

- Unitaries preserve inner products, so only orthogonal states can be copied perfectly.
- Linearity turns attempted copies into entanglement.
- No-cloning protects QKD and prevents faster-than-light signalling.
$md$),
  (4, 'teleportation-and-superdense-coding', 'Teleportation and Superdense Coding',
   'Trading entanglement for communication, with the full algebra.', 35,
$md$# Teleportation and Superdense Coding

## Learning objectives

- Work through the teleportation protocol step by step.
- Explain why it needs two classical bits and does not break relativity.
- Run superdense coding and decode all four messages.
- State the resources each protocol uses.

## The Bell basis

The four Bell states form a basis of two qubits:

$$|\Phi^\pm\rangle = \frac{|00\rangle\pm|11\rangle}{\sqrt2},\qquad |\Psi^\pm\rangle = \frac{|01\rangle\pm|10\rangle}{\sqrt2}$$

Inverting these gives $|00\rangle = \frac{\Phi^++\Phi^-}{\sqrt2}$, $|11\rangle = \frac{\Phi^+-\Phi^-}{\sqrt2}$, $|01\rangle = \frac{\Psi^++\Psi^-}{\sqrt2}$, $|10\rangle = \frac{\Psi^+-\Psi^-}{\sqrt2}$.

A **Bell measurement** is a CNOT, then $H$ on the first qubit, then a measurement of both. It maps $\Phi^+\to00$, $\Psi^+\to01$, $\Phi^-\to10$, $\Psi^-\to11$.

## Teleportation

Alice holds qubit 1 in an unknown state $|\psi\rangle = \alpha|0\rangle+\beta|1\rangle$. She and Bob share $|\Phi^+\rangle$ on qubits 2 (Alice) and 3 (Bob). The total state is

$$|\psi\rangle_1|\Phi^+\rangle_{23} = \tfrac1{\sqrt2}\big(\alpha|000\rangle + \alpha|011\rangle + \beta|100\rangle + \beta|111\rangle\big)$$

Rewrite qubits 1 and 2 in the Bell basis and collect terms:

$$= \tfrac12\Big[\,|\Phi^+\rangle(\alpha|0\rangle+\beta|1\rangle) + |\Phi^-\rangle(\alpha|0\rangle-\beta|1\rangle) + |\Psi^+\rangle(\alpha|1\rangle+\beta|0\rangle) + |\Psi^-\rangle(\alpha|1\rangle-\beta|0\rangle)\Big]$$

Nothing has happened yet; this is the same state written differently. Now:

1. Alice does a Bell measurement on qubits 1 and 2 and gets two bits $m_1m_2$.
2. She sends $m_1m_2$ to Bob over an ordinary channel.
3. Bob applies $X^{m_2}$, then $Z^{m_1}$.

| Alice gets | Bob holds | Bob applies |
|---|---|---|
| 00 ($\Phi^+$) | $\alpha\lvert 0\rangle+\beta\lvert 1\rangle$ | nothing |
| 01 ($\Psi^+$) | $\alpha\lvert 1\rangle+\beta\lvert 0\rangle$ | $X$ |
| 10 ($\Phi^-$) | $\alpha\lvert 0\rangle-\beta\lvert 1\rangle$ | $Z$ |
| 11 ($\Psi^-$) | $\alpha\lvert 1\rangle-\beta\lvert 0\rangle$ | $X$, then $Z$ |

In every case Bob ends with $\alpha|0\rangle+\beta|1\rangle$.

## Why nothing breaks

- Each outcome has probability $\left|\frac12\right|^2 = \frac14$, whatever $\alpha$ and $\beta$ are. Alice learns nothing about $|\psi\rangle$.
- Before the bits arrive, Bob's qubit is an equal mix of the four states in the table, which is $\frac I2$. He learns nothing either, so no signal goes faster than light.
- Alice's qubits are left in a basis state. The original is gone, so no-cloning holds.
- **Resources:** 1 ebit + 2 classical bits $\Rightarrow$ 1 qubit moved.

## Worked example: teleportation

Let $|\psi\rangle = \frac35|0\rangle+\frac45|1\rangle$ and suppose Alice measures $11$. Bob holds $\frac35|1\rangle-\frac45|0\rangle$.

- $X$ gives $\frac35|0\rangle-\frac45|1\rangle$.
- $Z$ gives $\frac35|0\rangle+\frac45|1\rangle$. This is $|\psi\rangle$.

## Superdense coding

Now Alice wants to send two classical bits $b_1b_2$ by sending **one** qubit. They share $|\Phi^+\rangle$; Alice holds the first qubit.

1. Alice applies $Z^{b_1}X^{b_2}$ to her qubit ($X$ first).
2. She sends her qubit to Bob.
3. Bob does a Bell measurement on both qubits.

| Bits | Alice applies | Shared state | Bob reads |
|---|---|---|---|
| 00 | $I$ | $\Phi^+$ | 00 |
| 01 | $X$ | $\Psi^+$ | 01 |
| 10 | $Z$ | $\Phi^-$ | 10 |
| 11 | $X$, then $Z$ | $\Psi^-$ | 11 |

**Resources:** 1 ebit + 1 qubit sent $\Rightarrow$ 2 classical bits. Without shared entanglement the Holevo bound limits one qubit to one bit.

## Worked example: superdense coding

Alice sends $11$. $X$ on her qubit: $\frac{|10\rangle+|01\rangle}{\sqrt2}$. Then $Z$: $\frac{-|10\rangle+|01\rangle}{\sqrt2} = |\Psi^-\rangle$. Bob's CNOT gives $\frac{|01\rangle-|11\rangle}{\sqrt2} = |-\rangle|1\rangle$, and $H$ gives $|1\rangle|1\rangle$. He reads $11$.

## Common mistakes

- "Teleportation is instant." Bob must wait for the two bits.
- "Teleportation copies the state." The original is destroyed.
- Mixing up which bit controls which correction. In this layout $m_2$ (the second qubit) decides $X$ and $m_1$ decides $Z$.

## Key takeaways

- Teleportation: 1 ebit + 2 bits moves 1 qubit.
- Superdense coding: 1 ebit + 1 qubit sends 2 bits.
- Both rest on rewriting states in the Bell basis.
$md$),
  (5, 'quantum-key-distribution', 'Quantum Key Distribution: BB84 and E91',
   'Sharing a secret key whose security comes from physics.', 35,
$md$# Quantum Key Distribution: BB84 and E91

## Learning objectives

- Run the BB84 protocol on a short example.
- Explain why an eavesdropper causes errors.
- Describe how E91 uses entanglement and a Bell test.
- Name the practical limits of QKD.

## The problem

The **one-time pad** is perfectly secure: add a random key to the message, bit by bit, and use the key once. The hard part is sharing the key. Today's public-key methods rely on problems such as factoring, which Shor's algorithm could break. **Quantum key distribution (QKD)** shares a key so that any eavesdropping can be detected.

QKD needs a quantum channel and an **authenticated** classical channel. Anyone can listen to the classical channel, but nobody can change its messages.

## BB84

Bennett and Brassard proposed this in 1984. It uses two bases:

- $Z$ basis: $|0\rangle$ for bit 0, $|1\rangle$ for bit 1;
- $X$ basis: $|+\rangle$ for bit 0, $|-\rangle$ for bit 1.

1. Alice picks a random bit and a random basis for each qubit, and sends the state.
2. Bob measures each qubit in a random basis.
3. They announce their **bases** (not the bits) and keep only the positions where the bases match. This is **sifting**; about half survive.
4. They compare a random sample of the kept bits to estimate the error rate, then discard the sample.
5. **Error correction** fixes the remaining differences, and **privacy amplification** shortens the key so Eve's partial knowledge becomes negligible.

## Worked example

| Position | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Alice bit | 0 | 1 | 1 | 0 | 1 | 0 | 0 | 1 |
| Alice basis | Z | X | X | Z | Z | X | Z | X |
| State sent | $\lvert 0\rangle$ | $\lvert -\rangle$ | $\lvert -\rangle$ | $\lvert 0\rangle$ | $\lvert 1\rangle$ | $\lvert +\rangle$ | $\lvert 0\rangle$ | $\lvert -\rangle$ |
| Bob basis | Z | Z | X | X | Z | X | X | Z |
| Match? | yes | no | yes | no | yes | yes | no | no |

Without noise or Eve, Bob's results at positions 1, 3, 5, 6 equal Alice's bits. The sifted key is $0110$. At the other positions Bob's results are random and are thrown away.

## Catching an eavesdropper

In the simplest attack, Eve measures each qubit in a random basis and resends what she found.

- Half the time she picks the right basis and causes no change.
- Half the time she picks the wrong one. Her resent state is then in the wrong basis, and Bob (in Alice's basis) gets a random result, wrong with probability $\frac12$.

So she causes errors in $\frac12\cdot\frac12 = \frac14$ of the sifted bits. Checking $20$ bits, the chance that she causes no error at all is $\left(\frac34\right)^{20}\approx 0.003$.

Any attack that gains information disturbs the states, which is the deep reason, linked to no-cloning. With standard post-processing, BB84 can still give a secret key if the error rate is below about $11\%$; above that, Alice and Bob abort.

## E91

Ekert proposed in 1991 a protocol based on entanglement.

1. A source sends one qubit of each Bell pair to Alice and one to Bob.
2. Each picks a measurement direction at random from a small set.
3. When their directions match, their results are perfectly correlated and become key bits. For $|\Phi^+\rangle$ this holds in both the $Z$ and $X$ bases, since $|\Phi^+\rangle = \frac{|{+}{+}\rangle+|{-}{-}\rangle}{\sqrt2}$.
4. The other combinations are used to compute the **CHSH** value $S$. Local hidden variables give $|S|\le2$; ideal Bell pairs give $2\sqrt2\approx2.83$.

A clear violation shows the pairs are strongly entangled with each other, and entanglement this strong cannot also be shared with Eve. If $S$ falls too low, they abort. Even the source does not need to be trusted.

## In practice

- Single photons are lost in fibre, about $0.2$ dB per km. Over $100$ km only about $1\%$ arrive, so rates fall fast with distance.
- Longer links use trusted relay nodes or satellites. In 2017 the Micius satellite distributed entangled photons to ground stations about 1,200 km apart.
- Real devices leak information through side channels, and weak laser pulses that sometimes contain two photons need extra measures (decoy states).

## Common mistakes

- "QKD sends the message." It only shares a key.
- "QKD needs no authentication." Without it, Eve can pretend to be Bob.
- "QKD is unhackable." The physics is sound; the hardware can be attacked.

## Key takeaways

- BB84: random bases, sift, check errors, then correct and amplify.
- Intercept-resend causes a 25% error rate on the sifted key.
- E91 uses Bell pairs and certifies security with a CHSH test.
$md$),
  (6, 'quantum-channels-and-networks', 'Quantum Channels and Quantum Networks',
   'How noise acts on qubits, and how entanglement is sent over long distances.', 35,
$md$# Quantum Channels and Quantum Networks

## Learning objectives

- Write a quantum channel in Kraus form and check it.
- Apply the bit-flip, dephasing, depolarizing and amplitude-damping channels.
- Explain why quantum signals cannot simply be amplified.
- Describe entanglement swapping and quantum repeaters.

## What a channel is

A **quantum channel** is any physical process from one state to another: a noisy gate, an optical fibre, storage in memory. Mathematically it is a linear map on density matrices that keeps them valid, even when the system is entangled with something else (it is **completely positive and trace preserving**, CPTP).

Every channel can be written in **Kraus form**:

$$\mathcal E(\rho) = \sum_k K_k\,\rho\,K_k^\dagger,\qquad \sum_k K_k^\dagger K_k = I$$

The second condition keeps the trace equal to 1. Every channel also arises from a unitary on the system plus an environment, followed by tracing out the environment. Noise is entanglement with things we do not control.

## Four common channels

- **Bit flip:** $\mathcal E(\rho) = (1-p)\rho + pX\rho X$. Kraus operators $\sqrt{1-p}\,I$ and $\sqrt p\,X$.
- **Dephasing (phase flip):** $\mathcal E(\rho) = (1-p)\rho + pZ\rho Z$. Diagonal entries stay; off-diagonal entries are multiplied by $1-2p$. Superpositions fade into mixtures.
- **Depolarizing:** $\mathcal E(\rho) = (1-p)\rho + p\frac I2$. The Bloch vector shrinks by the factor $1-p$. Equivalently, $\left(1-\frac{3p}4\right)\rho + \frac p4\big(X\rho X+Y\rho Y+Z\rho Z\big)$.
- **Amplitude damping** (energy loss, as in $T_1$ decay):

  $$K_0 = \begin{pmatrix}1&0\\0&\sqrt{1-\gamma}\end{pmatrix},\qquad K_1 = \begin{pmatrix}0&\sqrt\gamma\\0&0\end{pmatrix}$$

  Check: $K_0^\dagger K_0 + K_1^\dagger K_1 = \mathrm{diag}(1,1-\gamma) + \mathrm{diag}(0,\gamma) = I$. It sends $|1\rangle\langle1|$ to $\gamma|0\rangle\langle0| + (1-\gamma)|1\rangle\langle1|$.

## Worked example

**Depolarizing with $p = 0.2$ on $|0\rangle$:**

$$\mathcal E(|0\rangle\langle0|) = 0.8\begin{pmatrix}1&0\\0&0\end{pmatrix} + 0.2\begin{pmatrix}0.5&0\\0&0.5\end{pmatrix} = \begin{pmatrix}0.9&0\\0&0.1\end{pmatrix}$$

The fidelity with $|0\rangle$ is $0.9$, and the Bloch vector has length $r_z = 0.9-0.1 = 0.8 = 1-p$.

**Dephasing with $p = 0.1$ on $|+\rangle$:** the off-diagonal entries go from $\frac12$ to $0.8\cdot\frac12 = 0.4$. Then $P(+) = \frac12(1 + 2\cdot0.4) = 0.9$.

## Capacity

A channel's **quantum capacity** is the number of qubits per use it can carry reliably with the best error-correcting code. A neat example is the **erasure channel**, which loses the qubit with probability $\varepsilon$ and tells Bob so. Its quantum capacity is $1-2\varepsilon$ for $\varepsilon\le\frac12$. At $\varepsilon=\frac12$ it is zero: if Bob could recover the state, the environment, which sees exactly the same channel, could too, and that would clone it.

## Why long-distance quantum links are hard

Fibre loses about $0.2$ dB per km. Over $L$ km the fraction of photons that arrive is $10^{-0.02L}$:

- $100$ km: $10^{-2}$, one in a hundred;
- $1000$ km: $10^{-20}$, essentially none.

Classical networks fix this with amplifiers. An amplifier would copy an unknown quantum state, which no-cloning forbids.

## Entanglement swapping and repeaters

**Entanglement swapping** is teleportation applied to half of a Bell pair. Node A shares $|\Phi^+\rangle$ with B, and B shares another $|\Phi^+\rangle$ with C. B does a Bell measurement on its two qubits. Each of the four results has probability $\frac14$, and A and C are left in the Bell state matching B's result. After B sends the result, a Pauli correction gives A and C a $|\Phi^+\rangle$, although their qubits never met.

A **quantum repeater** chain:

1. creates entanglement over short links;
2. stores it in **quantum memories** until neighbouring links succeed;
3. joins links by swapping;
4. improves noisy pairs by **entanglement distillation** (many weak pairs into fewer good ones).

The shared pairs can then be used for teleportation or QKD. In 2021 QuTech in Delft ran a three-node network of this kind.

## Common mistakes

- "Noise is just random gate errors." Channels also describe loss, decay and leakage of information to the environment.
- "Swapping sends information faster than light." A and C need B's classical result.
- Forgetting to check $\sum_k K_k^\dagger K_k = I$.

## Key takeaways

- Channels are CPTP maps, written with Kraus operators.
- Depolarizing shrinks the Bloch vector; dephasing kills off-diagonal terms.
- No-cloning rules out amplifiers, so networks use repeaters built on entanglement swapping.
$md$)
)
insert into public.lessons
  (course_id, title, slug, description, content, order_index, duration_minutes, is_published)
select course.id, d.title, d.slug, d.description, d.content, d.order_index, d.duration_minutes, false
from drafts d
cross join course
where not exists (select 1 from public.lessons l where l.slug = d.slug);

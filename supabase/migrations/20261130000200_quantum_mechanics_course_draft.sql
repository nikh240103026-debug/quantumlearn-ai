-- ============================================================================
-- DRAFT course: Quantum Mechanics Foundations (6 lessons).
--
-- Everything is inserted UNPUBLISHED. Have an expert check the lessons, then
-- publish them in Admin → Lessons and the course in Admin → Courses.
-- Running this again changes nothing that already exists.
-- ============================================================================

insert into public.courses (title, slug, description, level, is_published, created_at)
select 'Quantum Mechanics Foundations', 'quantum-mechanics-foundations-course',
       'The physics behind qubits: waves, the Schrödinger equation, the postulates and spin.',
       'Beginner', false, now() + interval '2 seconds'
where not exists (select 1 from public.courses where slug = 'quantum-mechanics-foundations-course');

with course as (
  select id from public.courses where slug = 'quantum-mechanics-foundations-course'
),
drafts (order_index, slug, title, description, duration_minutes, content) as (
  values
  (1, 'wave-particle-duality', 'Wave–Particle Duality and the Double Slit',
   'Why light and electrons behave as waves and as particles, and why amplitudes add.', 30,
$md$# Wave–Particle Duality and the Double Slit

## Learning objectives

- Use $E=hf$ and $\lambda=h/p$ for photons and matter.
- Explain the double-slit pattern with amplitudes, not probabilities.
- Say why knowing the path destroys interference.
- Connect "two paths" to the two basis states of a qubit.

## Light comes in lumps

In the photoelectric effect, light knocks electrons out of a metal. Brighter light gives **more** electrons, not faster ones. Only the colour (frequency) sets their energy. Einstein explained this with light quanta, now called photons, each with energy and momentum

$$E = hf = \frac{hc}{\lambda}, \qquad p = \frac{h}{\lambda}$$

where $h\approx 6.626\times10^{-34}\ \text{J s}$ is Planck's constant. A handy form is $hc\approx 1240\ \text{eV nm}$, so a green photon of $500\ \text{nm}$ carries $1240/500\approx 2.48\ \text{eV}$.

## Matter has a wavelength

De Broglie turned the second formula around: any particle with momentum $p$ has a wavelength

$$\lambda = \frac{h}{p}$$

Electrons fired at a crystal give diffraction patterns, exactly as X-rays do. Neutrons, atoms and even large molecules have shown interference too.

## The double slit, one particle at a time

Send particles through two narrow slits a distance $d$ apart, onto a screen at distance $L$. For small angles the bright fringes are spaced by

$$\Delta y = \frac{\lambda L}{d}$$

Now turn the source down so that only one particle is in the apparatus at a time. Each one lands as a single dot at a random place. After thousands of dots, the fringe pattern appears. So each particle is detected **like a particle**, but where it can land is decided **like a wave**.

## Amplitudes add, then you square

Quantum mechanics gives each path a complex **amplitude**, $\psi_1$ through slit 1 and $\psi_2$ through slit 2. With both slits open, the amplitudes add, and the probability is the squared magnitude of the sum:

$$P = |\psi_1+\psi_2|^2 = |\psi_1|^2 + |\psi_2|^2 + 2\,\text{Re}(\psi_1^*\psi_2)$$

The last term is the **interference term**. Where the two amplitudes have opposite phase it is negative, and there are places the particle never lands, even though each slit alone would send it there.

## Which-path information

Put a detector at the slits that records which way each particle went. The fringes vanish and you get $|\psi_1|^2+|\psi_2|^2$, two plain humps. The particle's path is now linked to the detector's state, so the two paths can no longer interfere. This link is a first look at **entanglement** and **decoherence**.

## The link to qubits

"Through slit 1" and "through slit 2" are two distinguishable alternatives, like $|0\rangle$ and $|1\rangle$. A particle that is not observed in between is in a superposition of both, and the screen measures something that depends on their **relative phase**. Quantum algorithms work the same way: they arrange for the amplitudes of wrong answers to cancel.

## Worked example

**An electron.** Accelerate an electron through $100\ \text{V}$. Its kinetic energy is $100\ \text{eV}=1.602\times10^{-17}\ \text{J}$, so

$$p=\sqrt{2mE}=\sqrt{2(9.109\times10^{-31})(1.602\times10^{-17})}\approx 5.40\times10^{-24}\ \text{kg m/s}$$

$$\lambda = \frac{6.626\times10^{-34}}{5.40\times10^{-24}} \approx 1.23\times10^{-10}\ \text{m} = 0.123\ \text{nm}$$

That is about the spacing of atoms in a crystal, which is why crystals diffract electrons.

**A baseball.** With $m=0.145\ \text{kg}$ and $v=40\ \text{m/s}$, $p=5.8\ \text{kg m/s}$ and $\lambda\approx1.1\times10^{-34}\ \text{m}$. No slit is that small, so we never see a baseball interfere.

**Fringes of light.** With $\lambda=500\ \text{nm}$, $d=0.1\ \text{mm}$ and $L=1\ \text{m}$: $\Delta y = (5\times10^{-7})(1)/(10^{-4}) = 5\ \text{mm}$.

## Common mistakes

- "The particle splits in two." Every detection finds one whole particle at one place.
- "Probabilities from the two slits add." Amplitudes add; probabilities do not.
- "A conscious observer is needed to destroy fringes." Any physical record of the path is enough.

## Key takeaways

- $E=hf$ and $\lambda=h/p$ link particle and wave properties.
- Each run gives one dot; the pattern of many dots shows interference.
- Add amplitudes, then square. The cross term is interference.
- Which-path information removes interference.
$md$),
  (2, 'schrodinger-equation', 'The Schrödinger Equation',
   'How a wave function changes in time, and where energy levels come from.', 35,
$md$# The Schrödinger Equation

## Learning objectives

- Read the time-dependent Schrödinger equation term by term.
- Use $|\psi|^2$ as a probability density.
- Find stationary states and energy levels for a particle in a box.
- Explain how two energy levels become a qubit.

## The wave function

A particle moving along a line is described by a complex function $\psi(x,t)$. It is not something you can measure directly. Its squared magnitude is a **probability density**: the chance of finding the particle between $x$ and $x+dx$ is $|\psi(x,t)|^2\,dx$. So the total must be one:

$$\int_{-\infty}^{\infty}|\psi(x,t)|^2\,dx = 1$$

## The equation

The wave function changes in time according to

$$i\hbar\,\frac{\partial\psi}{\partial t} = \hat H\psi, \qquad \hat H = -\frac{\hbar^2}{2m}\frac{\partial^2}{\partial x^2} + V(x)$$

- $\hbar = h/2\pi$ is the reduced Planck constant.
- $\hat H$ is the **Hamiltonian**, the energy operator. The first term is kinetic energy, the second is potential energy.
- The factor $i$ makes the solution oscillate instead of decay, so the total probability stays one.

Two features matter most for quantum computing. The equation is **linear**: if $\psi_1$ and $\psi_2$ are solutions, so is $a\psi_1+b\psi_2$. And it is **deterministic**: given $\psi$ now, $\psi$ later is fixed. Randomness enters only when you measure.

## Stationary states

Look for solutions of the form $\psi(x,t)=\varphi(x)\,e^{-iEt/\hbar}$. Substituting gives the **time-independent** equation

$$\hat H\varphi = E\varphi$$

This is an eigenvalue problem. The allowed values of $E$ are the energy levels. For a stationary state, $|\psi|^2=|\varphi|^2$ does not change in time: the phase $e^{-iEt/\hbar}$ is global.

## Particle in a box

Let $V=0$ for $0<x<L$ and $V=\infty$ outside. The wave function must vanish at the walls, so it must fit a whole number of half-waves into the box:

$$\varphi_n(x)=\sqrt{\frac{2}{L}}\sin\frac{n\pi x}{L}, \qquad E_n=\frac{n^2h^2}{8mL^2}, \qquad n=1,2,3,\dots$$

Energy is **quantized** because of the boundary conditions. The lowest energy is not zero: a confined particle always moves a little.

## Superpositions of levels

A sum of two stationary states is not stationary:

$$\psi = c_1\varphi_1e^{-iE_1t/\hbar} + c_2\varphi_2e^{-iE_2t/\hbar}$$

The **relative** phase $e^{-i(E_2-E_1)t/\hbar}$ turns, and the probability density sloshes back and forth at frequency $f=(E_2-E_1)/h$.

## From levels to a qubit

Keep only the two lowest levels and call them $|0\rangle$ and $|1\rangle$. In the box the gaps are unequal: $E_2-E_1=3E_1$ but $E_3-E_2=5E_1$. Light or a microwave pulse tuned to the first gap therefore does not drive the second one. Superconducting transmon qubits rely on the same idea, called **anharmonicity**.

## Worked example

An electron in a box of width $L=1\ \text{nm}$:

$$E_1=\frac{(6.626\times10^{-34})^2}{8(9.109\times10^{-31})(10^{-9})^2}=\frac{4.390\times10^{-67}}{7.287\times10^{-48}}\approx 6.02\times10^{-20}\ \text{J}\approx 0.376\ \text{eV}$$

Then $E_2=4E_1\approx1.50\ \text{eV}$, and the gap is $3E_1\approx1.13\ \text{eV}$. A photon that matches it has

$$\lambda=\frac{1240\ \text{eV nm}}{1.13\ \text{eV}}\approx 1100\ \text{nm}$$

in the near infrared. Quantum dots work this way: smaller boxes give larger gaps and bluer light.

## Common mistakes

- "$\psi$ is the probability." The probability density is $|\psi|^2$.
- "The phase $e^{-iEt/\hbar}$ changes what we measure." Alone it is global and invisible. Only differences between levels matter.
- "The Schrödinger equation is random." It is deterministic. Measurement is a separate rule.

## Key takeaways

- $i\hbar\,\partial_t\psi=\hat H\psi$ is linear and deterministic.
- Stationary states solve $\hat H\varphi=E\varphi$; confinement quantizes $E$.
- A superposition of two levels has a relative phase that turns at $(E_2-E_1)/h$.
- Two well-separated levels make a qubit.
$md$),
  (3, 'postulates-of-quantum-mechanics', 'The Postulates of Quantum Mechanics',
   'The short list of rules that every quantum system, and every qubit, obeys.', 35,
$md$# The Postulates of Quantum Mechanics

## Learning objectives

- State the postulates for states, observables, measurement, dynamics and composite systems.
- Check that a matrix is Hermitian and that an operator is unitary.
- Compute probabilities and an expectation value for a measurement other than $Z$.

## Why postulates?

The wave function of a particle and the state of a qubit look different, but they follow the same rules. A handful of postulates covers all of quantum mechanics. Everything in a quantum computer follows from them.

## 1. States

The state of an isolated system is a **unit vector** $|\psi\rangle$ in a complex vector space with an inner product $\langle\phi|\psi\rangle$ (a Hilbert space). For a qubit the space is $\mathbb{C}^2$. Vectors that differ only by a global phase, $e^{i\gamma}|\psi\rangle$, describe the same physical state.

## 2. Observables

Every measurable quantity corresponds to a **Hermitian** operator, one with $A=A^\dagger$ (equal to its conjugate transpose). Hermitian operators have

- **real** eigenvalues, which are the possible results, and
- **orthogonal** eigenvectors, which form a basis.

For example $Y=\begin{pmatrix}0&-i\\ i&0\end{pmatrix}$ is Hermitian: transpose it and conjugate each entry, and you get $Y$ back.

## 3. Measurement

Write $A=\sum_k a_k|a_k\rangle\langle a_k|$. Measuring $A$ on $|\psi\rangle$

- gives result $a_k$ with probability $P(a_k)=|\langle a_k|\psi\rangle|^2$ (the **Born rule**),
- leaves the system in $|a_k\rangle$ just afterwards.

If several eigenvectors share one eigenvalue, the state is projected onto that whole eigenspace and renormalized. The average over many runs is the **expectation value**

$$\langle A\rangle = \langle\psi|A|\psi\rangle = \sum_k a_k\,P(a_k)$$

## 4. Dynamics

Between measurements, a closed system evolves by a **unitary** operator, $U^\dagger U=I$:

$$|\psi(t)\rangle = U(t)|\psi(0)\rangle, \qquad U(t)=e^{-iHt/\hbar}$$

for a constant Hamiltonian $H$. This is the Schrödinger equation in vector form. Unitary maps preserve lengths, so probabilities still add up to one. Every quantum gate is a unitary.

## 5. Composite systems

The state space of two systems is the **tensor product** of their spaces. Two qubits live in $\mathbb{C}^2\otimes\mathbb{C}^2=\mathbb{C}^4$, $n$ qubits in a space of dimension $2^n$. States that are not products, such as $\frac{1}{\sqrt2}(|00\rangle+|11\rangle)$, are **entangled**.

## Incompatible observables

If $AB\ne BA$, the two observables have no common eigenbasis, and a state cannot have sharp values of both. The **commutator** $[A,B]=AB-BA$ bounds the spreads:

$$\Delta A\,\Delta B \ \ge\ \tfrac12\big|\langle[A,B]\rangle\big|$$

Position and momentum obey $[x,p]=i\hbar$, which gives Heisenberg's $\Delta x\,\Delta p\ge\hbar/2$.

## Worked example

Take $|\psi\rangle=\frac{\sqrt3}{2}|0\rangle+\frac12|1\rangle$ and measure $X=\begin{pmatrix}0&1\\1&0\end{pmatrix}$. Its eigenvectors are $|+\rangle$ (result $+1$) and $|-\rangle$ (result $-1$).

$$\langle +|\psi\rangle=\frac{1}{\sqrt2}\Big(\frac{\sqrt3}{2}+\frac12\Big)=\frac{\sqrt3+1}{2\sqrt2}$$

$$P(+1)=\frac{(\sqrt3+1)^2}{8}=\frac{4+2\sqrt3}{8}=\frac{2+\sqrt3}{4}\approx0.933, \qquad P(-1)=\frac{2-\sqrt3}{4}\approx0.067$$

So $\langle X\rangle\approx0.933-0.067=0.866$. Check directly: $\langle\psi|X|\psi\rangle=2\cdot\frac{\sqrt3}{2}\cdot\frac12=\frac{\sqrt3}{2}\approx0.866$. For the same state, $\langle Z\rangle=\frac34-\frac14=\frac12$.

Hardware usually measures only $Z$. To measure $X$, apply $H$ first, since $H$ maps $|+\rangle\to|0\rangle$ and $|-\rangle\to|1\rangle$.

## Common mistakes

- "The result of measuring $X$ is $X|\psi\rangle$." The result is an eigenvalue. $X|\psi\rangle$ is just another vector.
- "The expectation value is a possible result." Here $\langle X\rangle=0.866$, but every single run gives $+1$ or $-1$.
- "Measurement is unitary." It is not reversible; it is a separate postulate.

## Key takeaways

- States are unit vectors; global phase does not matter.
- Observables are Hermitian; results are their eigenvalues.
- Probabilities follow the Born rule; the state collapses to the eigenvector found.
- Closed systems evolve unitarily; systems combine by tensor product.
$md$),
  (4, 'spin-and-stern-gerlach', 'Spin and the Stern–Gerlach Experiment',
   'The experiment that found spin, and why a spin-½ particle is a natural qubit.', 30,
$md$# Spin and the Stern–Gerlach Experiment

## Learning objectives

- Describe the Stern–Gerlach experiment and its surprising result.
- Predict the outcomes of sequential spin measurements.
- Write the spin state along any direction in the $xz$-plane.
- Explain why spin-½ is a qubit.

## The experiment

In 1922 Otto Stern and Walther Gerlach sent a beam of silver atoms through a magnet whose field grows strongly along $z$. A tiny magnet with moment $\mu_z$ feels a force

$$F_z=\mu_z\,\frac{\partial B_z}{\partial z}$$

Classically the atoms' moments point in random directions, so the beam should smear into a continuous band. Instead it split into **exactly two** spots. The magnetic moment along $z$ is quantized and takes only two values.

## What spin is

A silver atom has one unpaired electron, and its moment comes from the electron's **spin**: an intrinsic angular momentum. Measured along any axis, the spin component of an electron is

$$S_z=+\frac{\hbar}{2}\ \ \text{or}\ \ -\frac{\hbar}{2}$$

We call these states $|{\uparrow}\rangle$ and $|{\downarrow}\rangle$. The electron is not a little spinning ball: as far as we know it has no size at all, and a spinning charged ball small enough would need a surface faster than light. Spin is simply a property that behaves like angular momentum.

## Sequential measurements

Call an apparatus oriented along $z$ "SG-$z$". Block one output beam and send the other on.

1. **SG-$z$, keep up, then SG-$z$ again:** every atom comes out up. Repeating a measurement gives the same result.
2. **SG-$z$, keep up, then SG-$x$:** half go $+x$, half $-x$. A definite $z$ value says nothing about $x$.
3. **SG-$z$ up, SG-$x$ keep $+x$, then SG-$z$:** half up, half down again. Measuring $x$ wiped out the earlier $z$ information.

Step 3 shows that an atom cannot keep a fixed value of $S_z$ through a measurement of $S_x$. Quantum mechanics explains why: $|{+x}\rangle=\frac{1}{\sqrt2}(|{\uparrow}\rangle+|{\downarrow}\rangle)$ is an equal superposition of up and down, so it has no definite $z$ value to remember.

## Spin along any direction

Tilt the apparatus by an angle $\theta$ from $z$ toward $x$. The state that always passes as "up" along this axis is

$$|{+n}\rangle=\cos\tfrac\theta2\,|{\uparrow}\rangle+\sin\tfrac\theta2\,|{\downarrow}\rangle$$

So an atom prepared in $|{\uparrow}\rangle$ passes the tilted apparatus as "up" with probability

$$P=|\langle{+n}|{\uparrow}\rangle|^2=\cos^2\tfrac\theta2$$

Note the **half angles**. At $\theta=90^\circ$ (the $x$-axis) $P=\frac12$. At $\theta=180^\circ$ the axis points down and $P=0$: up and down are opposite in space but **orthogonal** as vectors. This is why the Bloch sphere uses half angles.

## Spin as a qubit

A spin-½ particle has exactly two outcomes along any axis, so its state space is $\mathbb{C}^2$, the same as a qubit. Set $|0\rangle=|{\uparrow}\rangle$ and $|1\rangle=|{\downarrow}\rangle$. The SG direction plays the role of the measurement basis. Electron spins in silicon, nuclear spins in molecules and the spins of trapped ions are all used as qubits.

## Worked example

1000 atoms leave an oven, pass SG-$z$, and only the up beam is kept: about 500 atoms, all $|{\uparrow}\rangle$.

- Through an apparatus tilted $60^\circ$: $P=\cos^2 30^\circ=\frac34$, so about 375 exit "up" and 125 "down".
- Instead, through SG-$x$, keeping $+x$: about 250 atoms. Then SG-$z$: about 125 up and 125 down.

## Common mistakes

- "The second SG-$z$ just reads a value the atom kept all along." After SG-$x$ the atom is in $|{+x}\rangle$, which has no definite $z$ value.
- "Opposite directions in space are opposite vectors." $|{\uparrow}\rangle$ and $|{\downarrow}\rangle$ are orthogonal, not negatives of each other.
- "Spin is the electron rotating." It is intrinsic angular momentum with no classical picture.

## Key takeaways

- The SG beam splits into two: spin components are quantized to $\pm\hbar/2$.
- Measuring along one axis randomizes the other.
- $P(\text{up along }n)=\cos^2(\theta/2)$ for a state prepared up along $z$.
- A spin-½ particle is a physical qubit.
$md$),
  (5, 'angular-momentum-and-pauli-matrices', 'Angular Momentum and the Pauli Matrices',
   'The algebra of angular momentum, and the Pauli matrices that describe spin and qubit gates.', 35,
$md$# Angular Momentum and the Pauli Matrices

## Learning objectives

- State the commutation relations of angular momentum and the allowed eigenvalues.
- Write the spin operators of spin-½ with Pauli matrices.
- Use the main Pauli identities.
- Connect rotations of spin to the gates $R_x$, $R_y$, $R_z$.

## The angular momentum algebra

In quantum mechanics the components of angular momentum are operators that do not commute:

$$[J_x,J_y]=i\hbar J_z,\qquad [J_y,J_z]=i\hbar J_x,\qquad [J_z,J_x]=i\hbar J_y$$

So no state has sharp values of two different components (except when all are zero). But the total $J^2=J_x^2+J_y^2+J_z^2$ commutes with each component, so we can label states by $J^2$ and one component, usually $J_z$.

## Allowed values

From the commutators alone one can show

$$J^2 \to \hbar^2 j(j+1),\qquad J_z \to \hbar m,\qquad m=-j,\,-j+1,\,\dots,\,j$$

with $j=0,\frac12,1,\frac32,\dots$. There are $2j+1$ values of $m$. Orbital angular momentum, from motion in space, has only whole-number $j$ (written $\ell$). Spin can be half-integer. The electron has $j=s=\frac12$, so $m=\pm\frac12$: the two spots of Stern–Gerlach.

## Spin-½ and the Pauli matrices

In the basis $|{\uparrow}\rangle,|{\downarrow}\rangle$ the spin operators are $S_i=\frac\hbar2\sigma_i$, with

$$\sigma_x=\begin{pmatrix}0&1\\1&0\end{pmatrix},\quad \sigma_y=\begin{pmatrix}0&-i\\ i&0\end{pmatrix},\quad \sigma_z=\begin{pmatrix}1&0\\0&-1\end{pmatrix}$$

In quantum computing these are the gates $X$, $Y$ and $Z$.

## Pauli identities

- Each is Hermitian and unitary, with eigenvalues $\pm1$ and trace $0$.
- $\sigma_x^2=\sigma_y^2=\sigma_z^2=I$.
- $\sigma_x\sigma_y=i\sigma_z$, $\sigma_y\sigma_z=i\sigma_x$, $\sigma_z\sigma_x=i\sigma_y$.
- Different Paulis **anticommute**: $\sigma_x\sigma_y=-\sigma_y\sigma_x$, so $[\sigma_x,\sigma_y]=2i\sigma_z$.

Check one product:

$$\sigma_x\sigma_y=\begin{pmatrix}0&1\\1&0\end{pmatrix}\begin{pmatrix}0&-i\\ i&0\end{pmatrix}=\begin{pmatrix}i&0\\0&-i\end{pmatrix}=i\sigma_z$$

Then $[S_x,S_y]=\frac{\hbar^2}{4}\cdot2i\sigma_z=i\hbar S_z$, as the algebra requires. Also $S^2=\frac{\hbar^2}{4}(3I)=\frac34\hbar^2 I=\hbar^2\cdot\frac12\cdot\frac32\,I$, matching $j(j+1)$ with $j=\frac12$.

## Every 2×2 observable

$I,\sigma_x,\sigma_y,\sigma_z$ form a basis: any Hermitian $2\times2$ matrix is $a_0I+a_x\sigma_x+a_y\sigma_y+a_z\sigma_z$ with real coefficients. The spin along a unit vector $\vec n$ is $\vec n\cdot\vec\sigma$, with eigenvalues $\pm1$ for every direction.

## Rotations

Rotating a spin by angle $\theta$ about axis $\vec n$ is the unitary

$$R_{\vec n}(\theta)=e^{-i\theta\,\vec n\cdot\vec\sigma/2}=\cos\tfrac\theta2\,I-i\sin\tfrac\theta2\,(\vec n\cdot\vec\sigma)$$

These are the gates $R_x$, $R_y$, $R_z$. For example $R_x(\pi)=-iX$, which is $X$ up to a global phase. A full turn gives $R(2\pi)=-I$: a spin-½ state picks up a minus sign and needs $720^\circ$ to return exactly. The sign is global for a lone spin but shows up in interference experiments with neutrons.

## Worked example

Take $\vec n=(\sin\theta,0,\cos\theta)$, tilted by $\theta$ from $z$ toward $x$:

$$\vec n\cdot\vec\sigma=\begin{pmatrix}\cos\theta&\sin\theta\\ \sin\theta&-\cos\theta\end{pmatrix}$$

Try the vector $(\cos\frac\theta2,\sin\frac\theta2)$. The first entry of the product is $\cos\theta\cos\frac\theta2+\sin\theta\sin\frac\theta2=\cos(\theta-\frac\theta2)=\cos\frac\theta2$. The second is $\sin\theta\cos\frac\theta2-\cos\theta\sin\frac\theta2=\sin\frac\theta2$. So it is the $+1$ eigenvector, exactly the $|{+n}\rangle$ from the Stern–Gerlach lesson. At $\theta=90^\circ$ it gives $\frac{1}{\sqrt2}(1,1)$, the eigenvector of $\sigma_x$.

## Common mistakes

- "$S_z$ has eigenvalues $\pm1$." Those are the eigenvalues of $\sigma_z$. $S_z$ has $\pm\hbar/2$.
- "$J^2$ for spin-½ is $\hbar^2/4$." It is $\frac34\hbar^2$, because $J^2$ includes all three components.
- "A $360^\circ$ rotation is the identity." For spin-½ it is $-I$.

## Key takeaways

- $[J_x,J_y]=i\hbar J_z$ fixes the spectrum: $\hbar^2j(j+1)$ and $\hbar m$.
- Spin-½ operators are $\frac\hbar2$ times the Pauli matrices.
- Paulis square to $I$, anticommute, and multiply as $\sigma_x\sigma_y=i\sigma_z$.
- Rotations $e^{-i\theta\,\vec n\cdot\vec\sigma/2}$ are the single-qubit rotation gates.
$md$),
  (6, 'two-level-systems', 'Two-Level Systems and Time Evolution',
   'How a qubit evolves under a Hamiltonian: precession, tunnelling and Rabi oscillations.', 35,
$md$# Two-Level Systems and Time Evolution

## Learning objectives

- Write the Hamiltonian of a two-level system with Pauli matrices.
- Find how a state evolves under a constant Hamiltonian.
- Explain precession and Rabi oscillations, and how they make gates.
- Estimate energies and pulse times for a real qubit.

## Any two-level Hamiltonian

Every Hermitian $2\times2$ matrix can be written with Pauli matrices, so any two-level Hamiltonian is

$$H=E_0I+\frac{\hbar\Omega}{2}\,\vec n\cdot\vec\sigma$$

The $E_0I$ term only adds a global phase. The rest has eigenvalues $\pm\hbar\Omega/2$, so the energy gap is $\hbar\Omega$. By the rotation formula from the previous lesson,

$$U(t)=e^{-iHt/\hbar}\ \propto\ e^{-i\Omega t\,\vec n\cdot\vec\sigma/2}=R_{\vec n}(\Omega t)$$

**Time evolution of a two-level system is a rotation of its Bloch vector about $\vec n$ at angular frequency $\Omega$.**

## Free evolution: precession

A qubit with frequency $\omega_0$ and $|0\rangle$ as the lower level has $H=-\frac{\hbar\omega_0}{2}Z$. Then

$$\alpha|0\rangle+\beta|1\rangle\ \to\ e^{i\omega_0t/2}\big(\alpha|0\rangle+\beta e^{-i\omega_0t}|1\rangle\big)$$

The probabilities $|\alpha|^2,|\beta|^2$ never change, but the relative phase turns at rate $\omega_0$. The Bloch vector circles the $z$-axis. For a spin in a magnetic field this is **Larmor precession**. For an electron spin, $f_0\approx28\ \text{GHz}$ per tesla.

## Coupled levels: tunnelling

Now let two states of equal energy be coupled, $H=\Delta\,X$ (a double-well molecule such as ammonia is the classic case). The energy eigenstates are $|+\rangle$ and $|-\rangle$, with energies $\pm\Delta$. A system started in $|0\rangle$ evolves as

$$U(t)|0\rangle=\cos\tfrac{\Delta t}{\hbar}\,|0\rangle-i\sin\tfrac{\Delta t}{\hbar}\,|1\rangle$$

so $P(1)=\sin^2(\Delta t/\hbar)$: the system swings fully from one well to the other and back.

In general, for $H=\begin{pmatrix}E_1&\Delta\\ \Delta&E_2\end{pmatrix}$ with real $\Delta$, the energies are $\frac{E_1+E_2}{2}\pm\sqrt{\big(\frac{E_1-E_2}{2}\big)^2+\Delta^2}$. Coupling pushes the levels apart. This **avoided crossing** shows up wherever qubits are tuned past each other.

## Driving a qubit: Rabi oscillations

To flip a qubit, shine on it a field oscillating at its own frequency $\omega_0$. In a frame rotating with the qubit, and dropping fast-oscillating terms (the **rotating-wave approximation**), the Hamiltonian becomes

$$H_{\text{rot}}=\frac{\hbar\Omega}{2}X$$

where the **Rabi frequency** $\Omega$ grows with the drive strength. Starting from $|0\rangle$,

$$P(1)=\sin^2\frac{\Omega t}{2}$$

- A **$\pi$ pulse**, $\Omega t=\pi$, takes $|0\rangle\to|1\rangle$: an $X$ gate, up to phase.
- A **$\pi/2$ pulse** makes an equal superposition.
- The pulse's phase sets the rotation axis ($X$ or $Y$), so pulses implement $R_x$ and $R_y$.

If the drive is detuned by $\delta$ from $\omega_0$, the oscillation speeds up to $\sqrt{\Omega^2+\delta^2}$ but reaches only $P_{\max}=\Omega^2/(\Omega^2+\delta^2)$. At $\delta=\Omega$ it never passes $\frac12$.

## Worked example

A superconducting qubit at $f_0=5\ \text{GHz}$:

$$E=hf_0=(6.626\times10^{-34})(5\times10^9)\approx3.31\times10^{-24}\ \text{J}\approx20.7\ \mu\text{eV}$$

At $20\ \text{mK}$, $k_BT=(1.381\times10^{-23})(0.02)\approx2.76\times10^{-25}\ \text{J}$, so $E/k_BT\approx12$ and the qubit sits in $|0\rangle$. At room temperature $k_BT\approx4.1\times10^{-21}\ \text{J}$, over a thousand times the gap. That is why these qubits need a dilution refrigerator.

Drive it with Rabi frequency $\Omega/2\pi=10\ \text{MHz}$. A $\pi$ pulse lasts $t=\pi/\Omega=1/(2\times10^7\ \text{Hz})=50\ \text{ns}$, and a $\pi/2$ pulse $25\ \text{ns}$.

## Beyond the ideal

Real qubits also lose energy (time scale $T_1$) and lose phase (time scale $T_2$). Gates must be much shorter than these times, which is why fast pulses and good isolation matter.

## Common mistakes

- "A Hamiltonian is a gate." The gate is $e^{-iHt/\hbar}$, which depends on how long $H$ acts.
- "Free evolution does nothing." It turns the relative phase; control systems track it.
- "Any drive frequency flips the qubit." Off resonance, the flip is incomplete.

## Key takeaways

- A two-level Hamiltonian is $E_0I+\frac{\hbar\Omega}{2}\vec n\cdot\vec\sigma$, and it rotates the Bloch vector about $\vec n$.
- Free evolution is precession about $z$ at $\omega_0$.
- A resonant drive gives Rabi oscillations, $P(1)=\sin^2(\Omega t/2)$; $\pi$ and $\pi/2$ pulses are gates.
- Gap, temperature and pulse length set the engineering of real qubits.
$md$)
)
insert into public.lessons
  (course_id, title, slug, description, content, order_index, duration_minutes, is_published)
select course.id, d.title, d.slug, d.description, d.content, d.order_index, d.duration_minutes, false
from drafts d
cross join course
where not exists (select 1 from public.lessons l where l.slug = d.slug);

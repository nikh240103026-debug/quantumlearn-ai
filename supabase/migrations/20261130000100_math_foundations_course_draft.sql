-- ============================================================================
-- DRAFT course: Mathematics for Quantum Computing (6 lessons).
--
-- Everything is inserted UNPUBLISHED. Have an expert check the lessons, then
-- publish them in Admin → Lessons and the course in Admin → Courses.
-- Running this again changes nothing that already exists.
-- ============================================================================

insert into public.courses (title, slug, description, level, is_published, created_at)
select 'Mathematics for Quantum Computing', 'quantum-math-foundations-course',
       'The linear algebra, complex numbers and probability that quantum computing is built on.',
       'Beginner', false, now() + interval '1 seconds'
where not exists (select 1 from public.courses where slug = 'quantum-math-foundations-course');

with course as (
  select id from public.courses where slug = 'quantum-math-foundations-course'
),
drafts (order_index, slug, title, description, duration_minutes, content) as (
  values
  (1, 'complex-numbers-for-quantum', 'Complex Numbers',
   'The numbers that qubit amplitudes are made of: modulus, conjugate, polar form and phase.', 25,
$md$# Complex Numbers

## Learning objectives

- Add, multiply and conjugate complex numbers.
- Find the modulus $|z|$ and use $|z|^2$ as a probability.
- Write a complex number in polar form with Euler's formula.
- Explain what a phase is and why it matters for qubits.

## Why qubits need complex numbers

A qubit state is written $\alpha|0\rangle+\beta|1\rangle$. The amplitudes $\alpha$ and $\beta$ are **complex numbers**. Real numbers are not enough: gates such as $S$ and $T$, and the way states change in time, need complex phases. So every calculation with qubits uses the tools in this lesson.

## The basics

A complex number is $z=a+bi$, where $a$ and $b$ are real and $i^2=-1$.

- $a$ is the **real part**, $b$ the **imaginary part**.
- Add parts separately: $(2+3i)+(1-i)=3+2i$.
- Multiply like brackets, then use $i^2=-1$:

$$(2+3i)(1-i)=2-2i+3i-3i^2=2+i+3=5+i$$

Think of $z$ as a point $(a,b)$ in the **complex plane**: real part across, imaginary part up.

## Conjugate and modulus

The **complex conjugate** flips the sign of the imaginary part. Physicists write it $z^*$:

$$z=a+bi \quad\Rightarrow\quad z^*=a-bi$$

The **modulus** $|z|$ is the distance from $0$ to the point $(a,b)$:

$$|z|^2 = z^*z = a^2+b^2$$

For example $|3+4i|^2=9+16=25$, so $|3+4i|=5$. Note that $z^*z$ is always real and never negative.

This is the link to measurement: the **probability** of an outcome is the squared modulus of its amplitude. For $\alpha|0\rangle+\beta|1\rangle$ we need $|\alpha|^2+|\beta|^2=1$.

## Polar form and Euler's formula

A point can also be given by its distance $r=|z|$ and its angle $\theta$ from the real axis. **Euler's formula** connects the two views:

$$e^{i\theta}=\cos\theta+i\sin\theta \qquad\Rightarrow\qquad z=r\,e^{i\theta}$$

Useful values: $e^{i0}=1$, $e^{i\pi/2}=i$, $e^{i\pi}=-1$.

The polar form makes multiplication easy: **moduli multiply and angles add**.

$$r_1e^{i\theta_1}\cdot r_2e^{i\theta_2}=r_1r_2\,e^{i(\theta_1+\theta_2)}$$

So multiplying by $i=e^{i\pi/2}$ rotates a point by $90°$.

## Phase

A number $e^{i\phi}$ has modulus 1. It is called a **phase**. Multiplying an amplitude by a phase rotates it but does not change its modulus, so it does **not** change the probability of that outcome.

- A **global phase** multiplies the whole state: $e^{i\phi}(\alpha|0\rangle+\beta|1\rangle)$. It can never be detected.
- A **relative phase** sits on one part only: $\alpha|0\rangle+e^{i\phi}\beta|1\rangle$. It changes how the parts interfere after later gates, so it can be detected.

The $Z$ gate puts the relative phase $e^{i\pi}=-1$ on $|1\rangle$. This is how $|+\rangle$ becomes $|-\rangle$.

## Worked example

Take $\alpha=\frac{1+i}{2}$ and $\beta=\frac{1}{\sqrt2}$.

1. $|\alpha|^2=\frac{1^2+1^2}{4}=\frac12$ and $|\beta|^2=\frac12$. They add to 1, so $\alpha|0\rangle+\beta|1\rangle$ is a valid state, with a 50% chance of each outcome.
2. Polar form of $\alpha$: $r=|\alpha|=\frac{1}{\sqrt2}$, and the point $(\frac12,\frac12)$ lies at angle $\frac\pi4$. So $\alpha=\frac{1}{\sqrt2}e^{i\pi/4}$.
3. Multiply $\alpha$ by $i$: $i\alpha=\frac{i+i^2}{2}=\frac{-1+i}{2}$. Its squared modulus is still $\frac{1+1}{4}=\frac12$. The angle moved from $\frac\pi4$ to $\frac{3\pi}4$; the probability did not change.

## Common mistakes

- Writing $|a+bi|^2=a^2-b^2$ or $(a+bi)^2$. The correct value is $a^2+b^2$.
- Forgetting the conjugate: $|z|^2=z^*z$, not $z\cdot z$.
- Thinking a phase changes probabilities. It changes only interference.

## Key takeaways

- Amplitudes are complex; probabilities are squared moduli.
- $z=re^{i\theta}$: moduli multiply, angles add.
- Global phase is invisible; relative phase drives interference.
$md$),
  (2, 'vectors-and-dirac-notation', 'Vectors, Inner Products and Dirac Notation',
   'Kets as column vectors, bras as conjugate rows, and the inner product that gives probabilities.', 30,
$md$# Vectors, Inner Products and Dirac Notation

## Learning objectives

- Write a qubit state as a column vector.
- Turn a ket into a bra.
- Compute an inner product and use it to find a probability.
- Say what an orthonormal basis is.

## States are vectors

A qubit state is a vector with two complex entries. The two basis states are

$$|0\rangle=\begin{pmatrix}1\\0\end{pmatrix},\qquad |1\rangle=\begin{pmatrix}0\\1\end{pmatrix}$$

so a general state is

$$|\psi\rangle=\alpha|0\rangle+\beta|1\rangle=\begin{pmatrix}\alpha\\\beta\end{pmatrix}$$

The symbol $|\psi\rangle$ is called a **ket**. This is **Dirac notation**: the name inside the brackets is just a label. For $n$ qubits the vector has $2^n$ entries.

## Bras

Each ket has a partner **bra**, written $\langle\psi|$. It is the **conjugate transpose**: turn the column into a row and conjugate every entry.

$$\langle\psi|=\begin{pmatrix}\alpha^* & \beta^*\end{pmatrix}$$

## The inner product

Putting a bra next to a ket gives the **inner product**, a single complex number:

$$\langle\phi|\psi\rangle=\phi_0^*\psi_0+\phi_1^*\psi_1$$

Its main properties:

- $\langle\psi|\psi\rangle=|\alpha|^2+|\beta|^2$, the squared length. A valid state has $\langle\psi|\psi\rangle=1$ (it is **normalized**).
- Swapping the two sides conjugates the result: $\langle\psi|\phi\rangle=\langle\phi|\psi\rangle^*$.
- If $\langle\phi|\psi\rangle=0$ the vectors are **orthogonal**. For example $\langle0|1\rangle=0$.

## Orthonormal bases

A basis is **orthonormal** when every vector has length 1 and each pair is orthogonal. Two important ones for a qubit:

- the computational basis $\{|0\rangle,|1\rangle\}$;
- the Hadamard basis $\{|+\rangle,|-\rangle\}$, with $|\pm\rangle=\frac{|0\rangle\pm|1\rangle}{\sqrt2}$.

In any orthonormal basis $\{|b\rangle\}$, the amplitude of $|b\rangle$ in a state is $\langle b|\psi\rangle$, and measuring in that basis gives $b$ with probability

$$P(b)=|\langle b|\psi\rangle|^2$$

## Worked example

Let $|\psi\rangle=\frac35|0\rangle+\frac{4i}{5}|1\rangle$.

1. Normalization: $\left(\frac35\right)^2+\left|\frac{4i}5\right|^2=\frac{9}{25}+\frac{16}{25}=1$.
2. Bra: $\langle\psi|=\begin{pmatrix}\frac35 & -\frac{4i}5\end{pmatrix}$. The $i$ changed sign.
3. Overlap with $|+\rangle$: $\langle+|\psi\rangle=\frac{1}{\sqrt2}\left(\frac35+\frac{4i}5\right)=\frac{3+4i}{5\sqrt2}$.
4. Probability of $+$: $\frac{|3+4i|^2}{50}=\frac{25}{50}=\frac12$.
5. Similarly $\langle-|\psi\rangle=\frac{3-4i}{5\sqrt2}$, which also gives $\frac12$. The two probabilities add to 1, as they must.

In the computational basis the same state gives $0$ with probability $\frac{9}{25}$. The basis you measure in changes the answer.

## Outer products, briefly

A ket followed by a bra, $|\psi\rangle\langle\phi|$, is a **matrix**, not a number. For example $|0\rangle\langle0|=\begin{pmatrix}1&0\\0&0\end{pmatrix}$. Such matrices appear in the next lesson as operators and projectors.

## Common mistakes

- Forgetting to conjugate when making a bra.
- Confusing $\langle\phi|\psi\rangle$ (a number) with $|\psi\rangle\langle\phi|$ (a matrix).
- Thinking $|-\rangle$ and $|1\rangle$ are orthogonal. $\langle1|-\rangle=-\frac1{\sqrt2}\neq0$.

## Key takeaways

- Kets are columns, bras are conjugated rows.
- $\langle b|\psi\rangle$ is an amplitude; $|\langle b|\psi\rangle|^2$ is a probability.
- A valid state has $\langle\psi|\psi\rangle=1$.
$md$),
  (3, 'matrices-and-unitary-operators', 'Matrices, Eigenvalues and Unitary Operators',
   'Gates as matrices, the conjugate transpose, unitary and Hermitian matrices, and eigenvalues.', 35,
$md$# Matrices, Eigenvalues and Unitary Operators

## Learning objectives

- Apply a $2\times2$ matrix to a qubit state.
- Compute the conjugate transpose $U^\dagger$ and test whether $U$ is unitary.
- Find eigenvalues and eigenvectors of a $2\times2$ matrix.
- Explain why gates are unitary and observables are Hermitian.

## Gates are matrices

A gate on one qubit is a $2\times2$ matrix. It acts on a state by matrix multiplication:

$$\begin{pmatrix}a&b\\c&d\end{pmatrix}\begin{pmatrix}\alpha\\\beta\end{pmatrix}=\begin{pmatrix}a\alpha+b\beta\\c\alpha+d\beta\end{pmatrix}$$

Three gates you will meet everywhere:

$$X=\begin{pmatrix}0&1\\1&0\end{pmatrix},\quad Z=\begin{pmatrix}1&0\\0&-1\end{pmatrix},\quad H=\frac{1}{\sqrt2}\begin{pmatrix}1&1\\1&-1\end{pmatrix}$$

For example $H|0\rangle=\frac1{\sqrt2}\begin{pmatrix}1\\1\end{pmatrix}=|+\rangle$. The columns of a matrix are what it does to $|0\rangle$ and $|1\rangle$.

If $A$ is applied first and then $B$, the combined matrix is $BA$. The first gate is on the **right**, and in general $AB\neq BA$.

## The conjugate transpose

$U^\dagger$ ("U dagger") is the transpose with every entry conjugated. For $S=\begin{pmatrix}1&0\\0&i\end{pmatrix}$ we get $S^\dagger=\begin{pmatrix}1&0\\0&-i\end{pmatrix}$. Also $(AB)^\dagger=B^\dagger A^\dagger$.

## Unitary matrices

A matrix is **unitary** when

$$U^\dagger U=I$$

so $U^\dagger$ is its inverse. Unitary matrices keep lengths: $\langle\psi|U^\dagger U|\psi\rangle=\langle\psi|\psi\rangle=1$. That is exactly what a gate must do, because probabilities must still add to 1 afterwards. It also makes every gate reversible. $X$, $Z$, $H$ and $S$ are all unitary.

## Hermitian matrices

A matrix is **Hermitian** when $A^\dagger=A$. Measurable quantities (**observables**) are Hermitian, because Hermitian matrices have **real** eigenvalues, and a measurement result is a real number. $X$, $Z$ and $H$ are both Hermitian and unitary; $S$ is unitary but not Hermitian.

## Eigenvalues and eigenvectors

A nonzero vector $|v\rangle$ is an **eigenvector** of $A$ with **eigenvalue** $\lambda$ when

$$A|v\rangle=\lambda|v\rangle$$

The matrix only rescales it. To find the eigenvalues, solve $\det(A-\lambda I)=0$. For a $2\times2$ matrix, $\det\begin{pmatrix}a&b\\c&d\end{pmatrix}=ad-bc$.

Why it matters for qubits:

- $Z|0\rangle=|0\rangle$ and $Z|1\rangle=-|1\rangle$: the computational basis is the eigenbasis of $Z$, with eigenvalues $+1$ and $-1$.
- Measuring an observable gives one of its eigenvalues, and leaves the state in the matching eigenvector.
- Eigenvalues of a unitary always have modulus 1, so they are phases $e^{i\theta}$. Phase estimation finds such a $\theta$.

## Worked example

Find the eigenvalues and eigenvectors of $X$.

1. $\det(X-\lambda I)=\det\begin{pmatrix}-\lambda&1\\1&-\lambda\end{pmatrix}=\lambda^2-1=0$, so $\lambda=+1$ or $\lambda=-1$.
2. For $\lambda=1$, solve $X\begin{pmatrix}a\\b\end{pmatrix}=\begin{pmatrix}b\\a\end{pmatrix}=\begin{pmatrix}a\\b\end{pmatrix}$. So $a=b$, and the normalized vector is $|+\rangle$.
3. For $\lambda=-1$, we need $b=-a$, giving $|-\rangle$.

Check that $H$ is unitary. $H$ is real and symmetric, so $H^\dagger=H$, and

$$H^\dagger H=H^2=\frac12\begin{pmatrix}1+1&1-1\\1-1&1+1\end{pmatrix}=\begin{pmatrix}1&0\\0&1\end{pmatrix}$$

So $H$ is its own inverse: applying it twice does nothing.

## Common mistakes

- Multiplying gates in circuit order. The matrix for "$A$ then $B$" is $BA$.
- Forgetting the conjugate in $U^\dagger$; a plain transpose is not enough for complex entries.
- Thinking every unitary is Hermitian. $S$ is a counterexample.

## Key takeaways

- Gates are unitary: $U^\dagger U=I$, so they keep states normalized and can be undone.
- Observables are Hermitian, with real eigenvalues as outcomes.
- $Z$ has eigenvectors $|0\rangle,|1\rangle$; $X$ has $|+\rangle,|-\rangle$.
$md$),
  (4, 'tensor-products', 'Tensor Products',
   'How single qubits combine into multi-qubit states and gates, and why some states do not split.', 30,
$md$# Tensor Products

## Learning objectives

- Compute the tensor product of two vectors.
- Write multi-qubit basis states and count their amplitudes.
- Build a two-qubit gate such as $X\otimes I$.
- Test whether a two-qubit state is a product state or entangled.

## Combining two qubits

If one qubit is in $|a\rangle=\begin{pmatrix}a_0\\a_1\end{pmatrix}$ and another is in $|b\rangle=\begin{pmatrix}b_0\\b_1\end{pmatrix}$, the pair is described by the **tensor product**

$$|a\rangle\otimes|b\rangle=\begin{pmatrix}a_0b_0\\a_0b_1\\a_1b_0\\a_1b_1\end{pmatrix}$$

Each entry of the first vector multiplies the whole second vector. We often drop the $\otimes$ and write $|a\rangle|b\rangle$ or $|ab\rangle$.

## Multi-qubit basis states

The four two-qubit basis states are $|00\rangle,|01\rangle,|10\rangle,|11\rangle$, in that order. For example

$$|10\rangle=|1\rangle\otimes|0\rangle=\begin{pmatrix}0\\0\\1\\0\end{pmatrix}$$

Each extra qubit doubles the length: $n$ qubits need $2^n$ amplitudes. Ten qubits already need 1024, and 50 qubits need about $10^{15}$. This growth is why classical computers struggle to simulate large quantum systems.

## Rules that make calculations easy

- **Linearity:** $(\alpha|0\rangle+\beta|1\rangle)\otimes|c\rangle=\alpha|0\rangle|c\rangle+\beta|1\rangle|c\rangle$.
- **Inner products split:** $\langle a\,b|c\,d\rangle=\langle a|c\rangle\,\langle b|d\rangle$.
- **Gates act on their own qubit:** $(A\otimes B)(|a\rangle\otimes|b\rangle)=A|a\rangle\otimes B|b\rangle$.

## Gates on several qubits

To apply $X$ to the first qubit and do nothing to the second, use $X\otimes I$. As a matrix (the **Kronecker product**), each entry of $X$ multiplies a full copy of $I$:

$$X\otimes I=\begin{pmatrix}0\cdot I&1\cdot I\\1\cdot I&0\cdot I\end{pmatrix}=\begin{pmatrix}0&0&1&0\\0&0&0&1\\1&0&0&0\\0&1&0&0\end{pmatrix}$$

Its first column is $|10\rangle$, so it sends $|00\rangle$ to $|10\rangle$: the first qubit flipped.

## Product states and entanglement

A two-qubit state is

$$\alpha|00\rangle+\beta|01\rangle+\gamma|10\rangle+\delta|11\rangle$$

It is a **product state** if it can be written as $|a\rangle\otimes|b\rangle$. That happens exactly when

$$\alpha\delta=\beta\gamma$$

If not, the state is **entangled**: neither qubit has a state of its own.

## Worked example

1. $|+\rangle\otimes|1\rangle=\frac1{\sqrt2}\begin{pmatrix}1\\1\end{pmatrix}\otimes\begin{pmatrix}0\\1\end{pmatrix}=\frac1{\sqrt2}\begin{pmatrix}0\\1\\0\\1\end{pmatrix}=\frac{|01\rangle+|11\rangle}{\sqrt2}$. Test: $\alpha\delta=0\cdot\frac1{\sqrt2}=0$ and $\beta\gamma=\frac1{\sqrt2}\cdot0=0$. Equal, so product, as expected.
2. $(H\otimes H)|00\rangle=|+\rangle|+\rangle=\frac12(|00\rangle+|01\rangle+|10\rangle+|11\rangle)$, an equal superposition of all four basis states.
3. The Bell state $\frac{|00\rangle+|11\rangle}{\sqrt2}$ has $\alpha\delta=\frac12$ but $\beta\gamma=0$. Not equal, so it is entangled.

## Common mistakes

- Thinking $|a\rangle\otimes|b\rangle=|b\rangle\otimes|a\rangle$. Order matters: it says which qubit is which.
- Mixing up conventions. Many textbooks put qubit 0 on the left; Qiskit puts qubit 0 on the **right**. Check before reading results.
- Adding vectors instead of taking a tensor product. Two qubits need 4 numbers, not 2 + 2.

## Key takeaways

- $n$ qubits live in a space of $2^n$ dimensions.
- $(A\otimes B)$ acts on each qubit separately.
- A state is a product exactly when $\alpha\delta=\beta\gamma$; otherwise it is entangled.
$md$),
  (5, 'probability-for-quantum', 'Probability and Expectation Values',
   'The Born rule, marginal probabilities, expectation values and estimating them from shots.', 30,
$md$# Probability and Expectation Values

## Learning objectives

- Use the Born rule to find outcome probabilities.
- Find the probability for one qubit of a larger state.
- Compute an expectation value such as $\langle Z\rangle$.
- Estimate an expectation value from measurement shots and judge its error.

## Probability basics

A random experiment has outcomes $x$ with probabilities $p(x)$. The probabilities are between 0 and 1 and add to 1. If each outcome has a value, the **expected value** (the long-run average) is

$$E[X]=\sum_x x\,p(x)$$

The **variance** $E[X^2]-E[X]^2$ measures the spread around that average.

## The Born rule

Measuring a quantum state in the computational basis is such an experiment. The outcome $x$ appears with probability

$$P(x)=|\langle x|\psi\rangle|^2$$

the squared modulus of its amplitude. After the measurement, the state is $|x\rangle$.

## One qubit of many

For several qubits, add the probabilities of all basis states that agree on the qubit you care about. This is a **marginal** probability.

If you measure only that qubit, the rest of the state keeps the matching terms, which are then **renormalized**: divide by the square root of the probability of what you saw.

## Expectation values

A measurement of an observable $A$ returns one of its eigenvalues $\lambda_i$ with probability $p_i$. Its expected value is

$$\langle A\rangle=\sum_i\lambda_i\,p_i=\langle\psi|A|\psi\rangle$$

For $Z$, the outcome 0 has eigenvalue $+1$ and outcome 1 has eigenvalue $-1$, so

$$\langle Z\rangle=P(0)-P(1)$$

Expectation values are the main output of variational algorithms such as VQE, where an energy is built from many terms like $\langle Z\rangle$ and $\langle X\rangle$.

## Estimating from shots

A quantum computer does not give probabilities, only samples. With $N$ shots, count $n_0$ zeros and $n_1$ ones and estimate

$$\langle Z\rangle\approx\frac{n_0-n_1}{N}$$

The statistical error of this estimate is about $\sqrt{\mathrm{Var}/N}$, so it shrinks like $1/\sqrt N$. Halving the error takes **four times** as many shots.

## Worked example

Let $|\psi\rangle=\frac{\sqrt3}{2}|0\rangle+\frac12|1\rangle$.

1. Born rule: $P(0)=\frac34$, $P(1)=\frac14$.
2. $\langle Z\rangle=\frac34-\frac14=\frac12$. With the matrix: $Z|\psi\rangle=\frac{\sqrt3}2|0\rangle-\frac12|1\rangle$, so $\langle\psi|Z|\psi\rangle=\frac34-\frac14=\frac12$. Same answer.
3. $\langle X\rangle$: $X|\psi\rangle=\frac12|0\rangle+\frac{\sqrt3}2|1\rangle$, so $\langle\psi|X|\psi\rangle=\frac{\sqrt3}2\cdot\frac12+\frac12\cdot\frac{\sqrt3}2=\frac{\sqrt3}2\approx0.866$.
4. Shots: the variance of the $Z$ outcome is $E[Z^2]-\langle Z\rangle^2=1-\frac14=\frac34$. With $N=1000$ the error is about $\sqrt{0.75/1000}\approx0.027$. Expect roughly 750 zeros and an estimate near $0.50\pm0.03$.

A two-qubit case: $|\phi\rangle=\frac12|00\rangle+\frac12|01\rangle+\frac1{\sqrt2}|11\rangle$ has probabilities $\frac14,\frac14,0,\frac12$. The first qubit is 0 with probability $\frac14+\frac14=\frac12$. If it is measured and gives 0, the state becomes $\frac{|00\rangle+|01\rangle}{\sqrt2}$ (each $\frac12$ divided by $\sqrt{1/2}$).

## Common mistakes

- Using the amplitude instead of its squared modulus as a probability.
- Forgetting to renormalize after measuring part of a state.
- Expecting the average of a few shots to equal $\langle A\rangle$ exactly.

## Key takeaways

- $P(x)=|\langle x|\psi\rangle|^2$.
- $\langle A\rangle=\langle\psi|A|\psi\rangle$; for $Z$ it is $P(0)-P(1)$.
- Shot estimates have error about $1/\sqrt N$.
$md$),
  (6, 'discrete-fourier-transform', 'The Discrete Fourier Transform',
   'Roots of unity, the DFT matrix, and how it reveals periods, the idea behind the quantum Fourier transform.', 35,
$md$# The Discrete Fourier Transform

## Learning objectives

- Work with roots of unity on the unit circle.
- Apply the discrete Fourier transform (DFT) to a short vector.
- Explain why the DFT turns a period into peaks.
- Connect the DFT to the quantum Fourier transform (QFT).

## Roots of unity

Fix a whole number $N$ and let

$$\omega=e^{2\pi i/N}$$

The powers $1,\omega,\omega^2,\dots,\omega^{N-1}$ are the **$N$-th roots of unity**: $N$ equally spaced points on the unit circle, each satisfying $z^N=1$. For $N=4$, $\omega=i$ and the roots are $1,i,-1,-i$.

The key fact is that they cancel when added:

$$\sum_{j=0}^{N-1}\omega^{jk}=\begin{cases}N & \text{if } k \text{ is a multiple of } N\\ 0 & \text{otherwise}\end{cases}$$

For example $1+i+(-1)+(-i)=0$. This cancellation is **destructive interference**, written in numbers.

## The DFT

The DFT turns a vector $(x_0,\dots,x_{N-1})$ into a new vector $(y_0,\dots,y_{N-1})$:

$$y_k=\frac{1}{\sqrt N}\sum_{j=0}^{N-1}\omega^{jk}\,x_j$$

As a matrix, $F_N$ has entry $\omega^{jk}/\sqrt N$ in row $k$, column $j$. With the factor $1/\sqrt N$ it is **unitary**, so it is a valid quantum operation. For $N=2$, $\omega=-1$ and $F_2=H$, the Hadamard gate. For $N=4$:

$$F_4=\frac12\begin{pmatrix}1&1&1&1\\1&i&-1&-i\\1&-1&1&-1\\1&-i&-1&i\end{pmatrix}$$

Signal-processing books often use $e^{-2\pi i/N}$ and leave out $1/\sqrt N$. The idea is the same; only the convention differs.

## Periods become peaks

Suppose $x$ repeats with period $r$, and $r$ divides $N$. Then the sum for $y_k$ cancels unless $k$ is a multiple of $N/r$. So the output has peaks at $0,\ N/r,\ 2N/r,\dots$ and zeros elsewhere. Reading off the spacing of the peaks reveals $r$. This is how Shor's algorithm finds periods.

Shifting the input changes only the **phases** of the outputs, not their sizes. That is why the peaks are in the same places wherever the pattern starts.

## Worked example, N = 4

Take $x=\frac1{\sqrt2}(1,0,1,0)$, which has period $r=2$.

$$y_k=\frac12\cdot\frac1{\sqrt2}\left(\omega^{0}+\omega^{2k}\right)=\frac{1+(-1)^k}{2\sqrt2}$$

- $k=0$: $\frac{2}{2\sqrt2}=\frac1{\sqrt2}$; $k=1$: $0$; $k=2$: $\frac1{\sqrt2}$; $k=3$: $0$.

So $y=\frac1{\sqrt2}(1,0,1,0)$: peaks at 0 and 2, multiples of $N/r=2$.

Now shift the input: $x=\frac1{\sqrt2}(0,1,0,1)$. Then $y_k=\frac{\omega^k+\omega^{3k}}{2\sqrt2}=\omega^k\frac{1+(-1)^k}{2\sqrt2}$, which gives $y=\frac1{\sqrt2}(1,0,-1,0)$. The peaks are in the same places; only a sign changed. Measuring would give 0 or 2 with probability $\frac12$ each, in both cases.

## From DFT to QFT

On $n$ qubits, $N=2^n$. The **quantum Fourier transform** applies $F_N$ to the amplitudes:

$$|j\rangle\;\mapsto\;\frac1{\sqrt N}\sum_{k=0}^{N-1}\omega^{jk}|k\rangle$$

A classical fast Fourier transform needs about $N\log N$ steps. The QFT uses only about $n^2$ gates. But the output is a quantum state: you cannot read all $N$ amplitudes, only sample from them. The QFT helps when, as with periods, one measurement already tells you something useful.

## Common mistakes

- Dropping $1/\sqrt N$ and getting a matrix that is not unitary.
- Thinking the QFT computes a full classical DFT faster. It transforms amplitudes you cannot read out directly.
- Forgetting that $\omega^N=1$, so exponents can be taken modulo $N$.

## Key takeaways

- Roots of unity add to zero: interference in numbers.
- The DFT is unitary; for $N=2$ it is $H$.
- A period $r$ becomes peaks spaced $N/r$ apart, the core of Shor's algorithm.
$md$)
)
insert into public.lessons
  (course_id, title, slug, description, content, order_index, duration_minutes, is_published)
select course.id, d.title, d.slug, d.description, d.content, d.order_index, d.duration_minutes, false
from drafts d
cross join course
where not exists (select 1 from public.lessons l where l.slug = d.slug);

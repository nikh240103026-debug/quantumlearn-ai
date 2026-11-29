/*
 * Short quiz for each lesson, by lesson slug.
 *
 * SERVER-ONLY: contains answers. Read through lib/lesson-quiz.ts.
 */
export type QuizItem = readonly [
  question: string,
  options: readonly [string, string, string, string],
  /** Index of the right option. */
  answer: 0 | 1 | 2 | 3,
  explanation: string,
];

export const LESSON_QUIZZES: Record<string, readonly QuizItem[]> = {
  /* ---------------- Quantum Computing Fundamentals ---------------- */
  "what-is-quantum-computing": [
    ["Which task is a quantum computer expected to help with most?", ["Word processing", "Simulating molecules", "Streaming video", "Sorting a short list"], 1, "Molecules are quantum systems, so simulating them is a natural use."],
    ["What is decoherence?", ["A gate that resets a qubit", "Loss of quantum behaviour through contact with the environment", "A way to copy qubits", "A kind of measurement error in classical chips"], 1, "Unwanted interaction with the surroundings destroys superposition and entanglement."],
    ["What does hybrid quantum-classical computing mean?", ["Using qubits as ordinary bits", "Running the same program twice", "Classical and quantum processors each doing part of the work", "A computer that never needs measurement"], 2, "A classical computer often prepares, controls and optimizes what the quantum processor runs."],
  ],
  "classical-bits-vs-qubits": [
    ["How many values can a classical bit hold at one moment?", ["One", "Two", "Four", "Any number"], 0, "A bit is either 0 or 1 at any moment."],
    ["In α|0⟩ + β|1⟩, what is |β|²?", ["The phase of the qubit", "The probability of measuring 1", "The probability of measuring 0", "The energy of the qubit"], 1, "The squared magnitude of an amplitude is the probability of its outcome."],
    ["Why does superposition alone not give a speedup?", ["Qubits are slower than bits", "Superposition lasts forever", "A measurement returns one outcome, so interference must favour the useful ones", "Only entangled bits can be measured"], 2, "Without interference, measuring a superposition is just random sampling."],
  ],
  "quantum-states-and-superposition": [
    ["Which of these is a valid qubit state?", ["|0⟩ + |1⟩", "(3/5)|0⟩ + (4/5)|1⟩", "(1/2)|0⟩ + (1/2)|1⟩", "2|0⟩"], 1, "(3/5)² + (4/5)² = 9/25 + 16/25 = 1, so it is normalized."],
    ["Which phase can a measurement reveal?", ["Global phase only", "Relative phase, after a suitable gate such as H", "Neither", "Both, directly in the computational basis"], 1, "Relative phase changes interference, which shows up after changing basis. Global phase never shows."],
    ["What are α and β in α|0⟩ + β|1⟩?", ["Probabilities", "Measured results", "Probability amplitudes, which may be complex", "Whole numbers"], 2, "They are complex amplitudes; probabilities are their squared magnitudes."],
  ],
  "measurement-and-probability": [
    ["A qubit in (|0⟩ + i|1⟩)/√2 is measured in the computational basis. What is the probability of 1?", ["0", "1/4", "1/2", "1"], 2, "|i/√2|² = 1/2."],
    ["Why are many shots used?", ["To make the qubit last longer", "To estimate the probabilities of the outcomes", "To remove the need for gates", "To read α and β exactly"], 1, "Each shot gives one outcome; frequencies over many shots estimate the probabilities."],
    ["What is the state just after a computational-basis measurement gives 1?", ["|0⟩", "|+⟩", "|1⟩", "Unchanged"], 2, "The state is projected onto the observed basis state."],
  ],
  "the-bloch-sphere": [
    ["Where is |1⟩ on the Bloch sphere?", ["North pole", "South pole", "On the equator at +x", "At the center"], 1, "|0⟩ is the north pole and |1⟩ the south pole."],
    ["A pure state has Bloch z-coordinate 0.6. What is P(0)?", ["0.6", "0.36", "0.8", "0.2"], 2, "P(0) = (1 + z)/2 = 1.6/2 = 0.8."],
    ["What does the angle φ describe?", ["The relative phase between |0⟩ and |1⟩", "The probability of 0", "The length of the vector", "The global phase"], 0, "φ is the relative phase; θ sets the balance between |0⟩ and |1⟩."],
  ],
  "quantum-gates": [
    ["U₁ is applied first, then U₂. Which matrix describes both?", ["U₁U₂", "U₂U₁", "U₁ + U₂", "U₁ − U₂"], 1, "Matrices act from the right, so the first gate is the rightmost."],
    ["Which condition makes a matrix U a valid gate?", ["U†U = I", "U = U†", "det U = 0", "U² = U"], 0, "Gates are unitary: U†U = I."],
    ["Why can an ordinary AND gate not be a quantum gate as it stands?", ["It is too slow", "It has two inputs and one output, so it can't be reversed", "It uses zeros", "It changes phase"], 1, "Quantum gates are reversible; AND loses information about its inputs."],
  ],
  "single-qubit-gates": [
    ["What does the Z gate do to |1⟩?", ["Gives |0⟩", "Gives −|1⟩", "Gives |+⟩", "Leaves it as |1⟩ with no change"], 1, "Z|1⟩ = −|1⟩, and Z|0⟩ = |0⟩."],
    ["Which gate equals T applied twice?", ["Z", "H", "S", "X"], 2, "T is a 45° phase rotation, so T² is the 90° rotation S."],
    ["What does H do to |−⟩?", ["|0⟩", "|1⟩", "|+⟩", "|−⟩"], 1, "H is its own inverse and H|1⟩ = |−⟩, so H|−⟩ = |1⟩."],
  ],
  "multi-qubit-systems": [
    ["How many basis states does a 5-qubit system have?", ["10", "25", "32", "5"], 2, "2⁵ = 32."],
    ["What is the product state |+⟩ ⊗ |0⟩?", ["(|00⟩ + |10⟩)/√2", "(|00⟩ + |01⟩)/√2", "(|00⟩ + |11⟩)/√2", "|10⟩"], 0, "Expand (|0⟩ + |1⟩)/√2 ⊗ |0⟩, with the first qubit on the left."],
    ["When does a CNOT gate change its target?", ["Always", "When the control is |1⟩", "When the control is |0⟩", "Only after a measurement"], 1, "The target flips on the part of the state where the control is |1⟩."],
  ],
  "entanglement": [
    ["For α|00⟩ + β|01⟩ + γ|10⟩ + δ|11⟩, which condition means it is a product state?", ["α + δ = 1", "αδ − βγ = 0", "αβ = γδ = 1", "α = β = γ = δ only"], 1, "The state factors exactly when αδ = βγ."],
    ["One qubit of (|01⟩ + |10⟩)/√2 is measured and gives 0. What will the other give in the same basis?", ["0", "1", "0 or 1 with equal chance", "Nothing"], 1, "Only |01⟩ remains, so the other qubit gives 1."],
    ["What do violations of Bell inequalities show?", ["Messages can travel faster than light", "Entangled results can't be explained by pre-set local values", "Measurement is perfect", "Qubits are classical"], 1, "Local hidden variables can't reproduce the observed correlations."],
  ],
  "quantum-circuits": [
    ["What is the width of a circuit?", ["Its number of layers", "Its number of qubits", "Its number of shots", "Its number of measurements"], 1, "Width counts qubits; depth counts layers of operations."],
    ["What does the no-cloning theorem forbid?", ["Running a circuit twice", "Copying an arbitrary unknown quantum state", "Measuring two qubits", "Using CNOT"], 1, "No unitary operation can copy every unknown state."],
    ["Which part of a circuit can't be reversed?", ["A Hadamard gate", "A CNOT gate", "A measurement", "A T gate"], 2, "Gates are unitary and reversible; measurement is not."],
  ],

  /* ---------------- Quantum Algorithms (draft course) ---------------- */
  "oracles-and-phase-kickback": [
    ["What does the standard oracle U_f do to |x⟩|y⟩?", ["|x⟩|y ⊕ f(x)⟩", "|f(x)⟩|y⟩", "|x⟩|f(x)⟩ for every y", "|y⟩|x⟩"], 0, "It adds f(x) to the second register modulo 2, which keeps it reversible."],
    ["Which state of the target qubit turns an oracle into a phase (−1)^f(x)?", ["|0⟩", "|1⟩", "|+⟩", "|−⟩"], 3, "X|−⟩ = −|−⟩, so a flip of the target becomes a sign on |x⟩."],
    ["What does query complexity count?", ["Qubits", "Calls to the oracle", "Measurements", "Seconds"], 1, "It counts how often the oracle is used."],
  ],
  "deutsch-jozsa-algorithm": [
    ["What is promised about f?", ["It is one-to-one", "It is constant or balanced", "It is periodic", "It has one solution"], 1, "The problem promises that f is either constant or balanced."],
    ["How many oracle calls does Deutsch–Jozsa need?", ["1", "n", "2ⁿ⁻¹ + 1", "√(2ⁿ)"], 0, "One call is enough, with certainty."],
    ["If every measured bit is 0, what is f?", ["Balanced", "Constant", "Unknown", "Invalid"], 1, "The amplitude of |0…0⟩ is ±1 for constant f and 0 for balanced f."],
  ],
  "bernstein-vazirani-algorithm": [
    ["Which function hides the string s?", ["f(x) = s·x mod 2", "f(x) = x + s", "f(x) = x²", "f(x) = s for every x"], 0, "It is the bitwise inner product with s, modulo 2."],
    ["How many classical queries are needed to find an n-bit s with certainty?", ["1", "n", "2ⁿ", "√n"], 1, "Each query gives one bit of information, and querying each unit string reads s."],
    ["What does measuring the query register give at the end?", ["A random string", "s", "f(s)", "All zeros"], 1, "The final Hadamards turn the phase pattern into exactly |s⟩."],
  ],
  "grovers-search-algorithm": [
    ["About how many oracle calls find one marked item among N?", ["log N", "√N", "N/2", "N"], 1, "Grover needs about (π/4)√N iterations."],
    ["What does the diffusion step do?", ["Measures the state", "Reflects amplitudes about their mean", "Resets the qubits", "Copies the marked item"], 1, "It is 2|s⟩⟨s| − I, a reflection about the uniform state."],
    ["What happens with far too many iterations?", ["Nothing changes", "The success probability can fall again", "It always reaches 1 and stays", "The oracle stops working"], 1, "Each iteration is a rotation, so it can rotate past the target."],
  ],
  "quantum-fourier-transform": [
    ["What does the QFT produce from |0…0⟩?", ["|1…1⟩", "The uniform superposition", "|0…0⟩ unchanged", "A random state"], 1, "All phases are 1 when j = 0."],
    ["How does the gate count of the standard QFT on n qubits grow?", ["About n²", "About 2ⁿ", "About n!", "It is constant"], 0, "It uses n Hadamards and n(n−1)/2 controlled rotations, plus swaps."],
    ["Why does the QFT not simply replace the classical FFT?", ["It is not unitary", "Its output amplitudes can't all be read out", "It needs no input", "It works only on one qubit"], 1, "Measurement samples one outcome; it doesn't list the transformed values."],
  ],
  "quantum-phase-estimation": [
    ["Which quantity does phase estimation find?", ["θ in U|u⟩ = e^(2πiθ)|u⟩", "The determinant of U", "The number of qubits in |u⟩", "The fidelity of U"], 0, "It estimates the eigenphase θ."],
    ["What does adding one more counting qubit do?", ["Halves the precision", "Adds about one bit of precision", "Removes the need for U", "Doubles the eigenvalue"], 1, "Each counting qubit gives one more binary digit of θ."],
    ["Which step turns the phases into a readable number?", ["The inverse QFT", "A SWAP", "A CNOT", "A reset"], 0, "The inverse QFT maps the phase pattern to a basis state."],
  ],
  "shors-algorithm": [
    ["Factoring N is reduced to finding what?", ["The square root of N", "The order r of a modulo N", "The largest prime below N", "The number of digits of N"], 1, "The order r is the smallest positive r with a^r ≡ 1 (mod N)."],
    ["For N = 15 and a = 7, the order is r = 4. Which gives a factor?", ["gcd(7² − 1, 15) = 3", "gcd(7, 15) = 1", "7 + 4 = 11", "15/4"], 0, "7² − 1 = 48 and gcd(48, 15) = 3."],
    ["When must a different a be tried?", ["When r is even", "When r is odd, or a^(r/2) ≡ −1 (mod N)", "When gcd(a, N) > 1", "Never"], 1, "Those cases give only trivial factors. If gcd(a, N) > 1 you already have a factor."],
  ],
  "variational-algorithms": [
    ["What does VQE minimize?", ["The circuit width", "The expected energy ⟨ψ(θ)|H|ψ(θ)⟩", "The number of shots", "The phase of |0⟩"], 1, "The variational principle makes this an upper bound on the ground energy."],
    ["Who chooses the next parameters in a variational algorithm?", ["The oracle", "A classical optimizer", "The measurement", "Nobody; they are fixed"], 1, "The quantum device estimates the cost; a classical optimizer updates θ."],
    ["What is a barren plateau?", ["A region where gradients are nearly zero", "A circuit with no gates", "A fully entangled state", "A noise-free device"], 0, "Vanishing gradients make training very hard."],
  ],

  /* ---------------- Mathematics for Quantum Computing (draft course) ---------------- */
  "complex-numbers-for-quantum": [
    ["What is |3 + 4i|²?", ["7", "5", "25", "−7"], 2, "|a + bi|² = a² + b² = 9 + 16 = 25, so |3 + 4i| = 5."],
    ["What is (2 + 3i)(1 − i)?", ["5 + i", "2 − 3i", "−1 + i", "3 + 2i"], 0, "2 − 2i + 3i − 3i² = 2 + i + 3 = 5 + i."],
    ["Multiplying an amplitude by a phase e^{iφ} changes what?", ["Its modulus, and so the probability", "Its angle only; the probability of that outcome stays the same", "Nothing at all, ever", "It turns the amplitude into a real number"], 1, "|e^{iφ}| = 1, so the modulus is kept. A relative phase still matters for interference."],
  ],
  "vectors-and-dirac-notation": [
    ["What is ⟨0|1⟩?", ["1", "0", "1/√2", "i"], 1, "|0⟩ and |1⟩ are orthogonal, so their inner product is 0."],
    ["Which is the bra ⟨ψ| for |ψ⟩ = α|0⟩ + β|1⟩?", ["The column (α, β)", "The row (α, β)", "The column (α*, β*)", "The row (α*, β*)"], 3, "A bra is the conjugate transpose: a row with every entry conjugated."],
    ["For |ψ⟩ = (3/5)|0⟩ + (4i/5)|1⟩, what is the probability of + in the {|+⟩, |−⟩} basis?", ["1/2", "9/25", "16/25", "7/25"], 0, "⟨+|ψ⟩ = (3 + 4i)/(5√2), and |3 + 4i|²/50 = 25/50 = 1/2."],
  ],
  "matrices-and-unitary-operators": [
    ["Which condition makes a matrix U unitary?", ["U = Uᵀ", "det U = 0", "U†U = I", "All entries are real"], 2, "Unitary means U†U = I, so U keeps states normalized and can be undone."],
    ["What are the eigenvalues of the X gate?", ["0 and 1", "+1 and −1", "i and −i", "1 and 1"], 1, "det(X − λI) = λ² − 1 = 0 gives λ = ±1, with eigenvectors |+⟩ and |−⟩."],
    ["Why are observables represented by Hermitian matrices?", ["Hermitian matrices are always unitary", "They are easier to multiply", "They have no eigenvectors", "Their eigenvalues are real, like measurement results"], 3, "A measurement returns an eigenvalue, and Hermitian matrices have real eigenvalues."],
  ],
  "tensor-products": [
    ["How many amplitudes describe a state of 10 qubits?", ["20", "100", "1024", "10"], 2, "n qubits need 2ⁿ amplitudes, and 2¹⁰ = 1024."],
    ["What is (a₀, a₁) ⊗ (b₀, b₁)?", ["(a₀b₀, a₀b₁, a₁b₀, a₁b₁)", "(a₀ + b₀, a₁ + b₁)", "(a₀b₀, a₁b₁)", "(a₀, a₁, b₀, b₁)"], 0, "Each entry of the first vector multiplies the whole second vector."],
    ["Which of these states is entangled?", ["(|00⟩ + |01⟩)/√2", "(|00⟩ + |11⟩)/√2", "(|01⟩ + |11⟩)/√2", "|10⟩"], 1, "For (|00⟩ + |11⟩)/√2, αδ = 1/2 but βγ = 0, so it is not a product state."],
  ],
  "probability-for-quantum": [
    ["For (√3/2)|0⟩ + (1/2)|1⟩, what is ⟨Z⟩?", ["√3/2", "1/4", "3/4", "1/2"], 3, "⟨Z⟩ = P(0) − P(1) = 3/4 − 1/4 = 1/2."],
    ["In 1000 shots you see 640 zeros and 360 ones. What is the estimate of ⟨Z⟩?", ["0.64", "0.28", "0.36", "−0.28"], 1, "(n₀ − n₁)/N = (640 − 360)/1000 = 0.28."],
    ["For (1/2)|00⟩ + (1/2)|01⟩ + (1/√2)|11⟩, what is the probability that the first qubit is 0?", ["1/2", "1/4", "0", "1/√2"], 0, "Add the probabilities of |00⟩ and |01⟩: 1/4 + 1/4 = 1/2."],
  ],
  "discrete-fourier-transform": [
    ["For N = 4, what is ω = e^{2πi/N}?", ["−1", "1", "i", "1/4"], 2, "e^{2πi/4} = e^{iπ/2} = i, so the 4th roots of unity are 1, i, −1, −i."],
    ["Which gate is the DFT for N = 2?", ["X", "Z", "S", "H"], 3, "For N = 2, ω = −1 and F₂ = (1/√2)[[1, 1], [1, −1]], the Hadamard gate."],
    ["An input with period r (r dividing N) is transformed. Where are the output peaks?", ["At multiples of N/r", "At multiples of r", "Only at k = r", "Spread evenly over all k"], 0, "The sum cancels unless k is a multiple of N/r, so the peak spacing reveals r."],
  ],

  /* ---------------- Quantum Mechanics Foundations (draft course) ---------------- */
  "wave-particle-duality": [
    ["What is the de Broglie wavelength of a particle with momentum p?", ["λ = p/h", "λ = h/p", "λ = hp", "λ = h/(2p)"], 1, "De Broglie's relation is λ = h/p, the same as for a photon."],
    ["In the double slit, how do the two paths combine?", ["Their probabilities add", "Only the brighter path counts", "Their amplitudes add, and the probability is the squared magnitude of the sum", "Their wavelengths add"], 2, "P = |ψ₁ + ψ₂|², and the cross term is the interference."],
    ["What happens to the fringes when a detector records which slit each particle used?", ["They disappear", "They become brighter", "They move closer together", "They stay the same"], 0, "Which-path information stops the two paths from interfering, leaving two plain humps."],
  ],
  "schrodinger-equation": [
    ["In the particle in a box, how does the energy E_n depend on n?", ["It grows like n", "It is the same for every n", "It grows like √n", "It grows like n²"], 3, "E_n = n²h²/(8mL²), so E₂ = 4E₁."],
    ["Why does |ψ|² of a stationary state not change in time?", ["Because ψ is real", "Because its time dependence is only a global phase e^(−iEt/ħ)", "Because the particle does not move", "Because E is zero"], 1, "A global phase has magnitude 1, so it cancels in |ψ|²."],
    ["A superposition of levels E₁ and E₂ oscillates at which frequency?", ["(E₂ − E₁)/h", "(E₂ + E₁)/h", "E₁/h", "It does not oscillate"], 0, "The relative phase e^(−i(E₂−E₁)t/ħ) turns at frequency (E₂ − E₁)/h."],
  ],
  "postulates-of-quantum-mechanics": [
    ["Which operators represent observables?", ["Unitary operators", "Projectors only", "Hermitian operators", "Any 2×2 matrix"], 2, "Hermitian operators have real eigenvalues and orthogonal eigenvectors."],
    ["For |ψ⟩ = (√3/2)|0⟩ + (1/2)|1⟩, what is ⟨X⟩?", ["0", "1/2", "√3/4", "√3/2"], 3, "⟨ψ|X|ψ⟩ = 2 · (√3/2) · (1/2) = √3/2 ≈ 0.866."],
    ["How does a closed system evolve between measurements?", ["By a unitary operator", "By random jumps", "By a Hermitian operator applied once", "It does not change"], 0, "|ψ(t)⟩ = U(t)|ψ(0)⟩ with U = e^(−iHt/ħ), which is unitary."],
  ],
  "spin-and-stern-gerlach": [
    ["What did Stern and Gerlach see on their screen?", ["A continuous band", "Exactly two spots", "Three spots", "A ring"], 1, "The spin component along the field takes only two values, ±ħ/2."],
    ["Atoms leave SG-z up, pass SG-x keeping +x, then enter SG-z. What fraction come out up?", ["All of them", "None", "One half", "One quarter"], 2, "|+x⟩ is an equal superposition of up and down, so the z result is 50/50."],
    ["A spin prepared up along z meets an apparatus tilted 60° from z. What is P(up)?", ["1/2", "1/4", "1", "3/4"], 3, "P = cos²(θ/2) = cos²(30°) = 3/4."],
  ],
  "angular-momentum-and-pauli-matrices": [
    ["What is σ_x σ_y?", ["iσ_z", "σ_z", "−iσ_z", "I"], 0, "Multiplying the matrices gives diag(i, −i) = iσ_z."],
    ["What are the eigenvalues of S_z for spin-½?", ["±1", "±ħ/2", "0 and ħ", "±ħ"], 1, "S_z = (ħ/2)σ_z, and σ_z has eigenvalues ±1."],
    ["What does a 360° rotation do to a spin-½ state?", ["Nothing at all", "Swaps up and down", "Multiplies it by −1", "Measures it"], 2, "R(2π) = −I, so it takes 720° to return exactly."],
  ],
  "two-level-systems": [
    ["Under H = −(ħω₀/2)Z, what happens to α|0⟩ + β|1⟩?", ["Its relative phase turns at rate ω₀ while the probabilities stay fixed", "It decays to |0⟩", "It flips to |1⟩", "Nothing changes"], 0, "The Bloch vector precesses about the z-axis; |α|² and |β|² are constant."],
    ["With Rabi frequency Ω/2π = 10 MHz, how long is a π pulse?", ["10 ns", "100 ns", "25 ns", "50 ns"], 3, "t = π/Ω = 1/(2 × 10⁷ Hz) = 50 ns."],
    ["What happens if the drive is detuned from the qubit frequency?", ["The qubit flips faster and completely", "The oscillation is faster but never reaches full flip", "The qubit is measured", "Nothing ever happens"], 1, "P_max = Ω²/(Ω² + δ²), which is below 1 when δ ≠ 0."],
  ],

  /* ---------------- Quantum Information & Communication (draft course) ---------------- */
  "density-matrices-and-mixed-states": [
    ["What is the purity Tr(ρ²) of the maximally mixed qubit I/2?", ["0", "1/4", "1/2", "1"], 2, "Tr((I/2)²) = Tr(I/4) = 2/4 = 1/2. Pure states have purity 1."],
    ["One source sends |0⟩ or |1⟩ with equal chance; another sends |+⟩ or |−⟩ with equal chance. What can a measurement tell apart?", ["Nothing: both have density matrix I/2", "They differ in the Z basis", "They differ in the X basis", "They differ only after a CNOT"], 0, "Every prediction comes from ρ, and both mixtures give ρ = I/2."],
    ["Qubit A is half of the Bell state (|00⟩ + |11⟩)/√2. What is its reduced state ρ_A?", ["|0⟩⟨0|", "|+⟩⟨+|", "A pure superposition of |0⟩ and |1⟩", "I/2"], 3, "The partial trace keeps only |00⟩⟨00| and |11⟩⟨11|, giving (|0⟩⟨0| + |1⟩⟨1|)/2 = I/2."],
  ],
  "quantum-entropy": [
    ["What is the von Neumann entropy of the pure state |+⟩?", ["1", "0", "1/2", "2"], 1, "Pure states have S = 0, even though a Z-basis measurement of |+⟩ looks like a fair coin."],
    ["A pure two-qubit state has ρ_A with eigenvalues 3/4 and 1/4. About how entangled is it?", ["0 ebits", "0.25 ebits", "0.81 ebits", "1 ebit"], 2, "S = −(3/4)log₂(3/4) − (1/4)log₂(1/4) ≈ 0.311 + 0.5 = 0.811."],
    ["What does the Holevo bound say about one qubit?", ["It can carry at most one classical bit", "It can carry unlimited bits because amplitudes are continuous", "It can carry two bits without any shared entanglement", "It cannot carry any classical information"], 0, "χ ≤ log₂ d, and d = 2 for a qubit, so at most one bit can be read out."],
  ],
  "no-cloning-theorem": [
    ["Which sets of states can a single device copy perfectly?", ["Any set of states", "Only states with real amplitudes", "Only states on the Bloch equator", "Only mutually orthogonal states"], 3, "Unitaries keep inner products, so ⟨ψ|φ⟩ = ⟨ψ|φ⟩², which forces 0 or 1."],
    ["What does a CNOT do to |+⟩|0⟩?", ["|+⟩|+⟩", "(|00⟩ + |11⟩)/√2", "|+⟩|0⟩", "|0⟩|+⟩"], 1, "By linearity it copies |0⟩ and |1⟩ separately, making an entangled Bell state, not two copies."],
    ["Which of these does the no-cloning theorem still allow?", ["Preparing many copies of a state whose description you know", "Copying an unknown qubit with fidelity 1", "Amplifying single photons in a quantum link without losing quality", "Sending messages faster than light"], 0, "The theorem is about unknown states. A known recipe can be repeated as often as you like."],
  ],
  "teleportation-and-superdense-coding": [
    ["In teleportation, Alice gets 01 (Ψ⁺) and Bob holds α|1⟩ + β|0⟩. What should he apply?", ["Nothing", "Z", "X", "X, then Z"], 2, "X swaps |0⟩ and |1⟩, giving α|0⟩ + β|1⟩."],
    ["Why does teleportation not send information faster than light?", ["The qubit itself travels through the fibre", "Bob needs Alice's two classical bits; before they arrive his qubit is I/2", "Entanglement only works over short distances", "Alice's measurement reveals α and β to Bob"], 1, "Each of Alice's outcomes has probability 1/4, so without her bits Bob's qubit is an equal mix, I/2."],
    ["What are the resources of superdense coding?", ["1 ebit + 2 classical bits give 1 qubit", "2 qubits sent give 1 classical bit", "1 qubit sent gives 2 bits with no shared entanglement", "1 ebit + 1 qubit sent give 2 classical bits"], 3, "Alice applies one of I, X, Z, ZX to her half of a Bell pair and sends it; Bob's Bell measurement reads 2 bits."],
  ],
  "quantum-key-distribution": [
    ["In BB84, which positions do Alice and Bob keep after sifting?", ["Those where their bits agree", "Those where their bases match", "All of them", "Those Bob measured in the Z basis"], 1, "They announce bases, not bits, and keep the positions where the bases match, about half."],
    ["Eve measures every qubit in a random basis and resends it. What error rate does she cause on the sifted key?", ["0%", "11%", "25%", "50%"], 2, "She picks the wrong basis half the time, and then Bob's result is wrong half the time: 1/2 × 1/2 = 1/4."],
    ["What does E91 use to detect an eavesdropper?", ["Comparing all key bits in public", "Cloning the photons", "Measuring only in the Z basis", "A violation of the CHSH (Bell) inequality"], 3, "A strong CHSH violation shows Alice and Bob's pairs are highly entangled, which leaves no room for Eve."],
  ],
  "quantum-channels-and-networks": [
    ["A depolarizing channel with p = 0.2 acts on |0⟩. What is the fidelity with |0⟩ afterwards?", ["0.9", "0.8", "0.6", "1"], 0, "0.8 × 1 + 0.2 × 1/2 = 0.9."],
    ["Which condition must the Kraus operators of a channel satisfy?", ["Σ K_k = I", "Each K_k is unitary", "Σ K_k†K_k = I", "Each K_k is Hermitian"], 2, "Σ K_k†K_k = I keeps the trace of ρ equal to 1."],
    ["Why can quantum networks not simply amplify a weak signal as classical networks do?", ["Photons move too fast to amplify", "Amplifying would copy an unknown quantum state, which no-cloning forbids", "Optical fibre has no loss", "Amplifiers only work on electrons"], 1, "So long links use repeaters built on entanglement swapping and quantum memories instead."],
  ],

  /* ---------------- Quantum Hardware & Physical Systems (draft course) ---------------- */
  "what-makes-a-good-qubit": [
    ["Which of these is one of the DiVincenzo criteria?", ["Qubits must work at room temperature", "Qubits must be made of light", "Coherence times long compared with gate times", "At least 1000 qubits on one chip"], 2, "DiVincenzo asks for long coherence relative to the time a gate takes, not any particular material or size."],
    ["A qubit has T₁ = 100 µs. Roughly what is the chance it is still in |1⟩ after 10 µs?", ["0.905", "0.10", "0.50", "0.99"], 0, "P₁ = e^(−t/T₁) = e^(−0.1) ≈ 0.905."],
    ["Which relation between T₁ and T₂ always holds?", ["T₂ ≥ 10 T₁", "T₂ = T₁", "T₂ ≤ T₁ / 2", "T₂ ≤ 2 T₁"], 3, "Relaxation also destroys phase, so 1/T₂ = 1/(2T₁) + 1/T_φ and T₂ can be at most 2T₁."],
  ],
  "superconducting-qubits": [
    ["Why can't a plain LC circuit be used as a qubit?", ["It has evenly spaced energy levels, so one pulse drives many transitions", "It is not superconducting", "It has only one energy level", "It cannot be cooled"], 0, "A harmonic oscillator's levels are equally spaced, so |0⟩→|1⟩ and |1⟩→|2⟩ have the same frequency."],
    ["Why does a transmon use a large ratio E_J/E_C?", ["To make gates slower", "To make its levels almost insensitive to stray charge noise", "To remove the need for a Josephson junction", "To make it work at 4 K"], 1, "With E_J/E_C of about 50 or more, the levels barely depend on the offset charge n_g."],
    ["Why are superconducting chips cooled to about 10–20 mK?", ["To make the metal shiny", "To speed up the microwave pulses", "So thermal energy is far below the energy of one microwave photon", "Because the Josephson junction melts at 4 K"], 2, "For a 5 GHz qubit, hf/k_B ≈ 0.24 K; at 20 mK the thermal excited population is about e^(−12)."],
  ],
  "trapped-ion-qubits": [
    ["Why does a Paul trap use an oscillating radio-frequency field?", ["To heat the ions", "A static electric field cannot hold a charge in all three directions", "To read out the qubit", "To remove an electron from each atom"], 1, "Earnshaw's theorem rules out a static 3D trap; a fast-oscillating field gives an average restoring force."],
    ["How is a trapped-ion qubit usually read out?", ["By measuring its electric current", "By weighing the ion", "By a microwave resonator frequency shift", "By state-dependent fluorescence: one state glows, the other stays dark"], 3, "A laser makes one qubit state scatter many photons while the other scatters none."],
    ["What lets any pair of ions in a chain be entangled directly?", ["Their shared vibration modes act as a bus", "They are all touching", "Each pair has its own wire", "They are photons"], 0, "State-dependent forces couple the qubits to shared motion, which reaches every ion in the chain."],
  ],
  "photonic-quantum-computing": [
    ["In a Mach–Zehnder interferometer, P(0) = cos²(φ/2). Where does the photon go when φ = π?", ["Always rail 0", "Half and half", "Always rail 1", "It is absorbed"], 2, "cos²(π/2) = 0, so the photon always exits rail 1."],
    ["Two identical photons enter a 50:50 beam splitter, one in each input. What happens?", ["They always leave together through the same output", "They always leave through different outputs", "They are destroyed", "They become one photon"], 0, "In the Hong–Ou–Mandel effect the two ways of getting one photon in each output cancel."],
    ["What is the main source of error in photonic quantum computing?", ["Thermal excitation", "Charge noise", "Atom loss from tweezers", "Photon loss"], 3, "Each component passes a photon only with some probability, and these losses multiply."],
  ],
  "neutral-atom-and-spin-qubits": [
    ["What does the Rydberg blockade do?", ["It stops lasers reaching the atoms", "It prevents two nearby atoms from both being excited to a Rydberg state", "It traps ions with electric fields", "It cools atoms to the ground state"], 1, "If C₆/r⁶ ≫ ħΩ, the doubly excited state is out of resonance, so only one atom can be excited."],
    ["By how much does the Rydberg interaction V = C₆/r⁶ grow when the distance is halved?", ["2 times", "6 times", "32 times", "64 times"], 3, "2⁶ = 64."],
    ["Why is isotopically purified silicon used for spin qubits?", ["It conducts better", "It removes ²⁹Si nuclear spins that cause magnetic noise", "It makes the qubits larger", "It is cheaper"], 1, "²⁸Si has no nuclear spin; removing ²⁹Si reduces magnetic noise and improves coherence."],
  ],
  "topological-qubits-and-the-road-ahead": [
    ["Why might braiding non-abelian anyons protect quantum information?", ["The result depends only on the topology of the braid, and the information is stored non-locally", "Anyons cannot be measured", "Braiding happens at room temperature", "Anyons are heavier than electrons"], 0, "Local noise and small path errors cannot change a non-local, topology-dependent result."],
    ["Which gates can braiding Majorana zero modes produce on its own?", ["Every gate", "Only T gates", "Only Clifford gates, such as S", "Only measurements"], 2, "A braid gives an S-type phase gate; Majorana braiding is limited to Clifford gates, so T needs magic states."],
    ["A rotated surface code of distance d uses about 2d² physical qubits. About how many for d = 25?", ["50", "625", "1250", "25"], 2, "2 × 25² = 1250."],
  ],

  /* ---------------- Quantum Noise & Error Correction (draft course) ---------------- */
  "noise-and-decoherence": [
    ["A qubit in |+⟩ goes through a phase-flip channel with p = 0.1. What is the probability of measuring + afterwards?", ["0.5", "0.8", "0.9", "1"], 2, "The off-diagonal entries shrink to 0.4, so P(+) = (1 + 0.8 + 0.8 + 1)/4 = 0.9."],
    ["Which statement about T1 and T2 is always true?", ["T2 ≤ 2T1", "T2 = T1", "T2 ≥ 2T1", "T1 ≤ T2/4"], 0, "Energy loss alone already shrinks coherences at rate 1/(2T1), so T2 can't exceed 2T1."],
    ["What does amplitude damping describe?", ["A wrong rotation angle", "A qubit losing energy and falling from |1⟩ to |0⟩", "A measurement in the X basis", "Copying a qubit"], 1, "Its Kraus operator K₁ takes |1⟩ to |0⟩ with probability γ; this is T1 relaxation."],
  ],
  "bit-flip-and-phase-flip-codes": [
    ["In the three-qubit bit-flip code, the syndrome is Z₁Z₂ = −1, Z₂Z₃ = −1. Which correction is applied?", ["X₁", "X₃", "No correction", "X₂"], 3, "Only a flip of qubit 2 changes both parities."],
    ["What does a Z error on qubit 1 do to α|000⟩ + β|111⟩?", ["It is detected by Z₁Z₂", "It gives α|000⟩ − β|111⟩, which no parity check detects", "It gives α|100⟩ + β|011⟩", "Nothing"], 1, "Both parities stay +1, but the logical state has changed."],
    ["Which checks does the phase-flip code measure?", ["X₁X₂ and X₂X₃", "Z₁Z₂ and Z₂Z₃", "Each qubit in the Z basis", "Y₁Y₂Y₃"], 0, "In the Hadamard basis Z acts like a bit flip, so the parity checks use X instead of Z."],
  ],
  "shor-and-steane-codes": [
    ["Why is it enough to correct X and Z errors on each qubit?", ["Y errors never happen", "Syndrome measurement collapses any single-qubit error onto I, X, Y = iXZ or Z", "Noise is always unitary", "Only the Steane code needs it"], 1, "Any error is a combination of I, X, Y, Z; measuring the syndrome picks one of them."],
    ["In the Steane code an X error gives Z-check results (−1, +1, −1) for Z₄Z₅Z₆Z₇, Z₂Z₃Z₆Z₇, Z₁Z₃Z₅Z₇. Which qubit flipped?", ["Qubit 3", "Qubit 6", "Qubit 5", "Qubit 2"], 2, "Writing −1 as 1 gives 101 in binary, which is 5."],
    ["How many physical qubits does the Shor code use?", ["5", "7", "15", "9"], 3, "Three blocks of the three-qubit bit-flip code, nested inside the phase-flip code: 9 qubits."],
  ],
  "stabilizer-formalism": [
    ["Do the Pauli strings XZZXI and IXZZX commute?", ["Yes, they differ at two non-identity positions", "No, they differ at three positions", "No, Pauli strings never commute", "Only up to a sign of i"], 0, "Positions 2 and 4 hold different non-identity Paulis; an even count means they commute."],
    ["How is the syndrome of an error E found in a stabilizer code?", ["By measuring every data qubit", "By listing which generators E anticommutes with", "By computing the trace of E", "By applying E twice"], 1, "A generator reads −1 exactly when it anticommutes with the error."],
    ["A stabilizer code has 4 independent generators on 5 qubits. How many logical qubits does it store?", ["4", "5", "1", "9"], 2, "k = n − (number of generators) = 5 − 4 = 1."],
  ],
  "surface-codes": [
    ["How many qubits, data plus ancilla, does a distance-5 surface code patch use?", ["25", "49", "97", "50"], 1, "d² data and d² − 1 ancillas: 25 + 24 = 49."],
    ["In a surface code, which checks light up for a chain of errors?", ["Every check the chain touches", "None until the chain is long", "All checks on the grid", "The checks at the two ends of the chain"], 3, "Inside the chain each check is flipped twice, so only the ends show."],
    ["Below threshold, increasing the distance d by 2 multiplies the logical error rate by about…", ["p/p_th", "2", "d", "p_th/p"], 0, "p_L ≈ A(p/p_th)^((d+1)/2), so each step of 2 adds one more factor of p/p_th."],
  ],
  "fault-tolerance-and-thresholds": [
    ["An X error sits on the control of a CNOT. What is it after the CNOT?", ["X on the control only", "Z on both qubits", "X on both control and target", "It disappears"], 2, "CNOT copies X errors from control to target."],
    ["With c = 100 (p_th = 10⁻²) and p = 10⁻³, what is the level-1 error rate of a concatenated code?", ["10⁻⁴", "10⁻³", "10⁻⁶", "10⁻²"], 0, "p₁ = c·p² = 100 · 10⁻⁶ = 10⁻⁴."],
    ["What does the Eastin–Knill theorem say?", ["Every code has a threshold of 1%", "No code has a universal set of transversal gates", "Magic states can't be distilled", "Errors can be copied"], 1, "Some gate, usually T, must come from another method such as magic-state distillation."],
  ],

  /* ---------------- Quantum Programming & Advanced Computing (draft course) ---------------- */
  "programming-with-qiskit": [
    ["What does the Estimator primitive return?", ["Measured bit strings", "Expectation values of observables", "A transpiled circuit", "The device's coupling map"], 1, "The Sampler returns bit strings; the Estimator returns values of ⟨ψ|O|ψ⟩."],
    ["Three qubits start in |000⟩. You apply x(0) and measure. Which bit string does Qiskit report?", ["'100'", "'010'", "'111'", "'001'"], 3, "Qiskit is little-endian: qubit 0 is the rightmost character."],
    ["Which call is the current way to sample a circuit locally?", ["execute(qc, Aer.get_backend('qasm_simulator'))", "qc.run()", "StatevectorSampler().run([qc], shots=1000)", "Statevector(qc).measure_all()"], 2, "execute and Aer.get_backend were removed; the primitives replace them."],
  ],
  "programming-with-cirq": [
    ["What is a moment in Cirq?", ["A set of operations on different qubits that happen at the same time", "One shot of a measurement", "A parameter value", "A noise channel"], 0, "A circuit is a list of moments, so the number of moments is the depth."],
    ["In Cirq, X is applied to q0 of two qubits. How is the state written?", ["|01⟩", "|10⟩", "|11⟩", "|00⟩"], 1, "Cirq is big-endian: the first qubit is the leftmost bit."],
    ["Which method returns the exact final state instead of samples?", ["run", "run_sweep", "histogram", "simulate"], 3, "run samples like hardware; simulate gives the state vector."],
  ],
  "pennylane-and-differentiable-programming": [
    ["What does the parameter-shift rule give for an RX gate?", ["[f(θ + π/2) − f(θ − π/2)] / 2", "[f(θ + π) − f(θ)] / π", "f(θ) · cos θ", "An approximate finite difference"], 0, "For gates generated by one Pauli, this two-term rule is exact."],
    ["For f(θ) = ⟨Z⟩ after RX(θ)|0⟩, what is the gradient at θ = π/3?", ["0.5", "−0.5", "−0.866", "0.866"], 2, "f(θ) = cos θ, so the gradient is −sin(π/3) ≈ −0.866."],
    ["Why might qml.grad return no gradient?", ["The device has too many wires", "The argument is a plain float, so it is not trainable", "The circuit uses RX", "expval cannot be differentiated"], 1, "Use a pennylane.numpy array with requires_grad=True."],
  ],
  "compilation-and-transpilation": [
    ["How many CNOTs does one SWAP gate cost?", ["1", "2", "3", "4"], 2, "SWAP = CNOT_ab · CNOT_ba · CNOT_ab."],
    ["On a line 0 − 1 − 2 with a fixed layout, how many CNOTs does a CNOT from qubit 0 to qubit 2 need?", ["4", "1", "3", "6"], 0, "One SWAP (3 CNOTs) brings the qubits together, then 1 CNOT is applied."],
    ["Which transpiler stage inserts SWAP gates?", ["Translation", "Routing", "Scheduling", "Init"], 1, "Routing makes every two-qubit gate act on coupled qubits."],
  ],
  "simulating-quantum-circuits": [
    ["About how much memory does a 30-qubit statevector need?", ["30 bytes", "16 MiB", "16 GiB", "16 TiB"], 2, "16 · 2³⁰ bytes = 16 GiB."],
    ["Which circuits can a stabilizer simulator handle efficiently?", ["Any circuit", "Circuits with many T gates", "Only one-qubit circuits", "Clifford circuits such as H, S and CNOT"], 3, "By the Gottesman–Knill theorem, Clifford circuits take polynomial time."],
    ["What is the standard error of a probability near 0.5 estimated from 1000 shots?", ["About 0.016", "About 0.5", "About 0.001", "Exactly 0"], 0, "√(0.25/1000) ≈ 0.016."],
  ],
  "benchmarking-quantum-computers": [
    ["Why does randomized benchmarking use the fit F(m) = A·pᵐ + B?", ["It makes circuits shorter", "SPAM errors only change A and B, so p measures gate error", "It removes all noise", "It measures T₁ directly"], 1, "The decay p is free of state-preparation and measurement errors."],
    ["One-qubit RB gives p = 0.99. What is the error per Clifford?", ["0.01", "0.99", "0.02", "0.005"], 3, "r = (1 − p)(d − 1)/d = 0.01 · 1/2 = 0.005."],
    ["A device passes the quantum volume test at width 5 but not 6. What is its QV?", ["5", "32", "64", "6"], 1, "QV = 2ⁿ for the largest n that passes: 2⁵ = 32."],
  ],
};

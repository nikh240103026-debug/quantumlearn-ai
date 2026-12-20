/*
 * Masterclass quizzes and lab exercises, by lecture code.
 * SERVER-ONLY: contains answers. Read through lib/masterclass-grading.ts.
 * Written from each lecture's fact sheet in quantumlearn-youtube/lectures.
 */
export type McQuizItem = readonly [
  question: string,
  options: readonly [string, string, string, string],
  /** Index of the right option. */
  answer: 0 | 1 | 2 | 3,
  explanation: string,
];

export type McLabExercise = {
  /** What to do in the Quantum Lab, 1–3 short sentences, exact Lab names. */
  task: string;
  /** Library template id to open the Lab with, if the task starts from one. */
  template?: string;
  /** Asked after doing the task; only answerable by actually doing it. */
  question: string;
  options: readonly [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  /** Shown after answering. */
  explanation: string;
};

export const MASTERCLASS_CONTENT: Record<string, { quiz: readonly McQuizItem[]; lab: McLabExercise }> = {
  /* ---------------- L001 Why quantum computing? ---------------- */
  L001: {
    quiz: [
      [
        "Which sentence describes a quantum computer without hype?",
        [
          "A computer that tries every possible answer at once and reads them all out",
          "A faster kind of laptop that will replace classical computers",
          "A machine that processes information with qubits, whose amplitudes interfere",
          "A classical supercomputer that stores its bits at very low temperature",
        ],
        2,
        "A quantum computer stores information in amplitudes over all bit strings, and its algorithms work by making those amplitudes interfere; a measurement still returns only one answer.",
      ],
      [
        "What does \"quantum speed-ups are problem specific\" mean?",
        [
          "Big for some problems such as factoring, modest for others such as search, and none known for many everyday tasks",
          "Every problem gets the same exponential speed-up once there are enough qubits",
          "Speed-ups exist only for unstructured search",
          "Quantum computers are faster at every task, but only when the problem is large",
        ],
        0,
        "Shor's factoring is far faster than the best known classical methods, Grover's search is only quadratically faster, and for tasks like documents or video no quantum speed-up is known.",
      ],
      [
        "What does NISQ stand for, and what limits NISQ devices?",
        [
          "Next-generation Integrated Superconducting Qubits; they must be cooled",
          "Networked Isolated Scalable Quantum; they cannot work with classical computers",
          "Noisy Intermediate-Scale Quantum; they can only run Grover's algorithm",
          "Noisy Intermediate-Scale Quantum; every gate adds error, which limits how long a circuit can run reliably",
        ],
        3,
        "Preskill's 2018 term describes today's devices of tens to hundreds of qubits, where errors pile up with every gate.",
      ],
      [
        "The published estimates for breaking RSA-2048 with Shor's algorithm (2021: 20 million noisy qubits, about 8 hours; 2025: fewer than one million, under a week) both assume what?",
        [
          "A 53-qubit processor like the one used for random circuit sampling in 2019",
          "A large, error-corrected machine built from many noisy physical qubits, which does not exist today",
          "Today's NISQ devices running for longer",
          "An exact classical simulator such as the Quantum Lab",
        ],
        1,
        "Both estimates need large-scale error correction, and today's devices are nowhere near that size, so RSA-2048 cannot be broken today.",
      ],
      [
        "What is the Quantum Lab you will use in this course?",
        [
          "A remote connection to real superconducting quantum hardware",
          "A recording of results measured on real quantum computers",
          "An exact simulation of an ideal quantum computer (or one with a noise model you choose), running in your browser",
          "A rough approximation that only estimates probabilities to one decimal place",
        ],
        2,
        "The Lab's own precaution says the results come from exact simulation, not from real quantum hardware.",
      ],
    ],
    lab: {
      task: "Start from the Library template Bell state |Φ+⟩. On the Outcomes tab, press Measure ten times and read the tally line.",
      template: "bell-state",
      question: "Which results appear in your tally after ten measurements?",
      options: [
        "All four results: 00, 01, 10 and 11",
        "Only 00 and 11",
        "Only 01 and 10",
        "Mostly 00 and 11, with an occasional 01 or 10",
      ],
      answer: 1,
      explanation: "Outcomes shows only |00⟩ 50.00% and |11⟩ 50.00% for the Bell state, so each Measure gives 00 or 11 at random and the two qubits always agree.",
    },
  },

  /* ---------------- L002 A tour of the Quantum Lab ---------------- */
  L002: {
    quiz: [
      [
        "Where in the Lab do you choose the number of qubits, the engine, the shots and noise?",
        ["The header", "The run bar", "The inspector", "The gate palette"],
        1,
        "The run bar holds the Qubits stepper, the Engine picker, Shots and the Noise toggle, next to the Run button.",
      ],
      [
        "You click the column number 1 above the wires. What does the Lab do?",
        [
          "It deletes every gate in column 1",
          "It inserts an empty column before column 1",
          "It runs 1,000 shots of column 1 only",
          "It shows the state after column 1, dims later columns, and the header says Stepping · column 1",
        ],
        3,
        "Clicking a column number steps through time; Whole circuit takes you back to the end.",
      ],
      [
        "After Run 1,000 shots, what does the HELLINGER FIDELITY tile compare?",
        [
          "The measured counts with the exact probabilities; 1 means identical",
          "Your circuit with a challenge's target state",
          "The QuantumLearn Simulator with real quantum hardware",
          "The state before and after the last gate",
        ],
        0,
        "It compares what was measured (green lines) with the exact probabilities (blue bars), and 0.9999 is excellent for 1,000 shots.",
      ],
      [
        "With H on q0 of 2 qubits, the Lab shows the outcome |10⟩ (q0 = 1, q1 = 0). How does Qiskit print the same bit string?",
        ["10", "1", "01", "00"],
        2,
        "The Lab puts qubit 0 on the left, while Qiskit puts qubit 0 on the right, as the comment in the Code tab warns, so the string is reversed.",
      ],
      [
        "Why does the Lab allow at most 12 qubits?",
        [
          "The quantum hardware behind the Lab has only 12 qubits",
          "A simulator must store 2ⁿ numbers, and every extra qubit doubles memory and time",
          "Qiskit cannot export circuits with more than 12 qubits",
          "Measurements stop working above 12 qubits",
        ],
        1,
        "Limits & tips explains that 12 qubits are 4,096 numbers, and each extra qubit doubles the memory; the Lab is a simulator, not hardware.",
      ],
    ],
    lab: {
      task: "Click Clear and keep Qubits at 2. Place X on q1 in column 1, predict the outcome label, then press Run 1,000 shots and read the Outcomes tab.",
      question: "Which outcome does the Outcomes tab show?",
      options: [
        "|10⟩ at 100.00%, with all 1,000 shots",
        "|00⟩ and |01⟩, 50.00% each",
        "|11⟩ at 100.00%, with all 1,000 shots",
        "|01⟩ at 100.00%, with all 1,000 shots",
      ],
      answer: 3,
      explanation: "X flips q1 to 1 and leaves q0 at 0, and qubit 0 is the leftmost bit, so the label is |01⟩ with certainty.",
    },
  },

  /* ---------------- L003 Bits, logic gates and reversibility ---------------- */
  L003: {
    quiz: [
      [
        "Which list of outputs (for inputs 00, 01, 10, 11) is the truth table of XOR?",
        ["0, 0, 0, 1", "0, 1, 1, 1", "0, 1, 1, 0", "1, 1, 1, 0"],
        2,
        "XOR outputs 1 exactly when the inputs differ, which is addition mod 2.",
      ],
      [
        "What does Landauer's principle say?",
        [
          "Erasing one bit must release at least k_B T ln 2 of heat, about 2.9 × 10⁻²¹ J at 300 K",
          "Every logic gate, reversible or not, must release at least 1 J of heat",
          "Erasing a bit costs energy only in quantum computers",
          "Reversible gates must release k_B T ln 2 of heat every time they run",
        ],
        0,
        "Only irreversible steps such as erasing a bit must pay this minimum cost; reversible logic, in principle, need not.",
      ],
      [
        "CNOT maps (a, b) → (a, a ⊕ b). Why is it reversible while AND is not?",
        [
          "CNOT is a quantum gate, and quantum gates can run time backwards",
          "AND has two inputs, while CNOT has only one",
          "CNOT never changes either of its inputs",
          "CNOT sends the four inputs to four different outputs (a permutation), while AND sends three inputs to the output 0",
        ],
        3,
        "A gate is reversible when every output comes from exactly one input, so the inputs can always be recovered.",
      ],
      [
        "A Toffoli gate's target starts at c = 1. What does the target hold afterwards?",
        ["a AND b", "NOT(a AND b), the NAND of a and b", "a XOR b", "Always 1"],
        1,
        "The target becomes c ⊕ ab = 1 ⊕ ab, which is 0 only when a = b = 1: that is NAND.",
      ],
      [
        "What do two Toffoli gates in a row, on the same three bits, do to any input?",
        [
          "Flip the target twice whenever a = 1",
          "Swap the two control bits",
          "Leave the target equal to a AND b",
          "Return the input unchanged",
        ],
        3,
        "The target becomes c ⊕ ab ⊕ ab = c, so Toffoli is its own inverse.",
      ],
    ],
    lab: {
      task: "Set Qubits to 3. Place X on q2 in column 1, then CCX on q2 in column 2 (the Lab puts its controls on q0 and q1). Try all four inputs by adding X on q0 and/or q1 in column 1, reading Outcomes each time.",
      question: "For which input does q2 end at 0?",
      options: [
        "Only input 00 (no X on q0 or q1), giving |000⟩",
        "Only input 11 (X on q0 and q1), giving |110⟩",
        "Inputs 01 and 10, giving |010⟩ and |100⟩",
        "No input: q2 always ends at 1",
      ],
      answer: 1,
      explanation: "With q2 starting at 1, Toffoli flips it only when q0 = q1 = 1, so Outcomes shows |001⟩, |011⟩, |101⟩ and |110⟩: q2 is NAND of q0 and q1.",
    },
  },

  /* ---------------- L004 Complex numbers I ---------------- */
  L004: {
    quiz: [
      [
        "What is i³?",
        ["i", "−1", "−i", "1"],
        2,
        "i³ = i² · i = −1 · i = −i, a further quarter turn after i² = −1.",
      ],
      [
        "Multiplying 3 + 4i by i gives −4 + 3i. What happened to its arrow in the complex plane?",
        [
          "It was reflected across the real axis",
          "It turned 180° and kept its length",
          "It turned 90° and its length doubled",
          "It turned 90° anticlockwise and kept its length 5",
        ],
        3,
        "Multiplying by i is a quarter turn: both 3 + 4i and −4 + 3i have modulus 5.",
      ],
      [
        "What is (2 + 3i)(1 + i)?",
        ["5 + 5i", "3 + 4i", "−1 + 5i", "2 + 5i"],
        2,
        "Multiply every term: 2 + 2i + 3i + 3i², and 3i² = −3, so the result is −1 + 5i.",
      ],
      [
        "What are the conjugate and the modulus of 6 − 8i?",
        ["−6 + 8i and 10", "6 + 8i and 10", "6 + 8i and 100", "6 − 8i and 14"],
        1,
        "The conjugate flips the sign of the imaginary part, and the modulus is √(6² + 8²) = √100 = 10.",
      ],
      [
        "An amplitude is α = 0.6i. What is the probability of that outcome?",
        ["−0.36", "0.36i", "0.6", "0.36"],
        3,
        "|α|² = α·α* = (0.6i)(−0.6i) = 0.36, a real number that is never negative.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1 and place H on q0 in column 1. Add exactly one more gate in column 2 so that the State tab shows the |1⟩ amplitude as 0 − 0.7071i.",
      question: "In that |1⟩ row of the State tab, what do the |a|² and Phase columns show?",
      options: ["0.5000 and π/2", "-0.5000 and -π/2", "0.5000 and -π/2", "0.7071 and π"],
      answer: 2,
      explanation: "|−i/√2|² = (−i/√2)(i/√2) = 0.5000, and −i points straight down the imaginary axis, phase −π/2; S† after H is one gate that does it.",
    },
  },

  /* ---------------- L005 Complex numbers II ---------------- */
  L005: {
    quiz: [
      [
        "What are the modulus r and the phase φ of √3 + i?",
        ["r = 2, φ = π/6 (30°)", "r = 4, φ = π/6 (30°)", "r = 2, φ = π/3 (60°)", "r = √3 + 1, φ = π/4 (45°)"],
        0,
        "r = √(3 + 1) = 2, and cos φ = √3/2, sin φ = 1/2 give φ = π/6.",
      ],
      [
        "By Euler's formula, which number is e^{−iπ/2}?",
        ["i", "−i", "−1", "1"],
        1,
        "e^{−iπ/2} = cos(−π/2) + i sin(−π/2) = 0 − i: a quarter turn clockwise from 1.",
      ],
      [
        "What is (2e^{iπ/3}) · (3e^{iπ/6})?",
        ["5i", "6e^{iπ/18}", "−6", "6i"],
        3,
        "Multiply the lengths (2 · 3 = 6) and add the angles (π/3 + π/6 = π/2), and e^{iπ/2} = i.",
      ],
      [
        "In the Lab's State tab, an amplitude has a cyan phase dot. What is its phase?",
        ["π/2", "π", "0", "−π/2"],
        1,
        "The Lab colours phase by the hue wheel: red 0, yellow-green π/2, cyan π, violet −π/2.",
      ],
      [
        "You multiply every amplitude of a state by the same phase factor e^{iθ}. What changes?",
        [
          "The Bloch arrow turns by θ around the equator",
          "Every probability is multiplied by cos θ",
          "Nothing physical: a global phase has no effect",
          "Only the probability of |1⟩ changes",
        ],
        2,
        "A phase shared by every amplitude is a global phase; only a relative phase between amplitudes changes the state.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1, place H on q0 in column 1 and P on q0 in column 2. Select the P gate, type 3*pi/4 in its ANGLES field and press Enter, then check the State tab and the Bloch tab.",
      question: "What do the |1⟩ amplitude in the State tab and the q0 readout in the Bloch tab show?",
      options: [
        "0.5000 + 0.5000i; x 0.707 y 0.707 z 0.000",
        "-0.7071 + 0i; x -1.000 y 0.000 z 0.000",
        "-0.5000 + 0.5000i; x -0.707 y 0.707 z 0.000",
        "-0.5000 − 0.5000i; x -0.707 y -0.707 z 0.000",
      ],
      answer: 2,
      explanation: "P(3π/4) turns the |1⟩ amplitude to e^{i3π/4}/√2 = −0.5 + 0.5i, and the Bloch arrow moves along the equator to 135°, between +y and −x.",
    },
  },

  /* ---------------- L006 Vectors and ket notation ---------------- */
  L006: {
    quiz: [
      [
        "Which column vector is the state (3/5)|0⟩ − (4/5)|1⟩?",
        ["(3/5, 4/5)ᵀ", "(−4/5, 3/5)ᵀ", "(4/5, −3/5)ᵀ", "(3/5, −4/5)ᵀ"],
        3,
        "The |0⟩ coefficient is the top entry and the |1⟩ coefficient is the bottom entry.",
      ],
      [
        "What is |+⟩ − |−⟩?",
        ["√2|0⟩", "√2|1⟩", "0", "|1⟩/√2"],
        1,
        "(1/√2)(1, 1)ᵀ − (1/√2)(1, −1)ᵀ = (1/√2)(0, 2)ᵀ = √2|1⟩, so |1⟩ = (|+⟩ − |−⟩)/√2.",
      ],
      [
        "How do you normalise the vector (1, 2i)ᵀ?",
        ["(1/√5)(1, 2i)ᵀ", "(1/5)(1, 2i)ᵀ", "(1/3)(1, 2i)ᵀ", "(1/√3)(1, 2i)ᵀ"],
        0,
        "Its norm is √(|1|² + |2i|²) = √(1 + 4) = √5, and normalising means dividing by the norm.",
      ],
      [
        "For |ψ⟩ = (3/5)|0⟩ + (4i/5)|1⟩, what is the probability |⟨1|ψ⟩|² of measuring 1?",
        ["0.8", "−0.64", "0.64", "0.36"],
        2,
        "⟨1|ψ⟩ is the bottom entry 4i/5, and |4i/5|² = 16/25 = 0.64; with 0.36 for |0⟩ the total is 1.",
      ],
      [
        "For a = (1/√2)(1, i)ᵀ and b = (1/√2)(1, −i)ᵀ, what is ⟨a|b⟩?",
        ["1", "0", "i", "1/√2"],
        1,
        "Conjugate the left vector first: (1 · 1 + (−i)(−i))/2 = (1 − 1)/2 = 0, so a and b are orthogonal; skipping the conjugate wrongly gives 1.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1 and place RY on q0. Select it and change the angle in its ANGLES field until the State tab shows 0.5000 for |0⟩ and 0.8660 for |1⟩.",
      question: "Which angle did you need, and what P(1) does the wire end on the canvas show?",
      options: [
        "pi/3, and the canvas shows 25%",
        "2*pi/3, and the canvas shows 87%",
        "pi/6, and the canvas shows 75%",
        "2*pi/3, and the canvas shows 75%",
      ],
      answer: 3,
      explanation: "RY(θ)|0⟩ = (cos θ/2, sin θ/2)ᵀ, so θ = 2π/3 gives (0.5000, 0.8660)ᵀ, and P(1) = 0.8660² = 0.7500, shown as 75%.",
    },
  },

  /* ---------------- L007 Matrices as transformations ---------------- */
  L007: {
    quiz: [
      [
        "What is (2 1; 0 3)(1, 2)ᵀ?",
        ["(4, 6)ᵀ", "(2, 7)ᵀ", "(2, 6)ᵀ", "(3, 3)ᵀ"],
        0,
        "Each row times the vector gives one entry: 2·1 + 1·2 = 4 on top and 0·1 + 3·2 = 6 below.",
      ],
      [
        "Z = (1 0; 0 −1). Reading its matrix column by column, what does Z do to |1⟩?",
        ["It turns |1⟩ into |0⟩", "It leaves |1⟩ unchanged", "It turns |1⟩ into −|1⟩", "It turns |1⟩ into −|0⟩"],
        2,
        "Column k is where |k⟩ goes: the second column of Z is (0, −1)ᵀ, which is −|1⟩.",
      ],
      [
        "A circuit applies H, then X. Which matrix describes it, and what does it do to |0⟩?",
        ["H·X, which gives |−⟩", "X·H, which gives |+⟩", "X·H, which gives |−⟩", "H·X, which gives |+⟩"],
        1,
        "The first gate sits next to the ket, so the matrix is X·H, and X·H|0⟩ = X|+⟩ = (0.7071, 0.7071)ᵀ = |+⟩.",
      ],
      [
        "Which condition must a matrix U meet to be a quantum gate?",
        [
          "U·U = I, so every gate undoes itself",
          "U = Uᵀ, so the matrix is symmetric across its diagonal",
          "Every entry of U is real and between −1 and 1",
          "U†U = I, so every state keeps norm 1",
        ],
        3,
        "A gate must be unitary: U† (conjugate, then transpose) times U is the identity, so lengths, and the total probability 1, never change.",
      ],
      [
        "A = (2 0; 0 1) acts on |+⟩. What is the length of A|+⟩, and is A a quantum gate?",
        [
          "1, so A is a valid gate",
          "About 1.414, so A is a valid gate",
          "About 1.581, so A is not a gate",
          "2, so A is not a gate",
        ],
        2,
        "A|+⟩ = (1.4142, 0.7071)ᵀ, whose norm is √(2 + 0.5) ≈ 1.581; a gate must keep norm 1, so A is not unitary.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1. Place Z on q0 in column 1 and X on q0 in column 2, then open the Unitary tab with Show numbers on.",
      question: "Where does the Unitary tab show -1.00?",
      options: [
        "Top-right (row 0, column 1), with 1.00 bottom-left",
        "Bottom-left (row 1, column 0), with 1.00 top-right",
        "Bottom-right (row 1, column 1), with 1.00 top-left",
        "Nowhere: only two 1.00 cells, top-right and bottom-left",
      ],
      answer: 0,
      explanation: "\"Z then X\" is the matrix X·Z = (0 −1; 1 0): column 0 says |0⟩ goes to |1⟩, and column 1 says |1⟩ goes to −|0⟩.",
    },
  },

  /* ---------------- L008 Bras, outer products and projectors ---------------- */
  L008: {
    quiz: [
      [
        "What is the bra of |a⟩ = (2/3, (1 + 2i)/3)ᵀ?",
        [
          "The row (2/3, (1 + 2i)/3)",
          "The row (2/3, (1 − 2i)/3)",
          "The column (2/3, (1 − 2i)/3)ᵀ",
          "The row (−2/3, (−1 − 2i)/3)",
        ],
        1,
        "A bra is the conjugate transpose: lay the column down as a row and conjugate every entry, so 1 + 2i becomes 1 − 2i.",
      ],
      [
        "What kind of object is ⟨a|b⟩, and what kind is |a⟩⟨b|?",
        [
          "⟨a|b⟩ is a 2×2 matrix; |a⟩⟨b| is a number",
          "Both are numbers, complex conjugates of each other",
          "⟨a|b⟩ is a row vector; |a⟩⟨b| is a column vector",
          "⟨a|b⟩ is a number; |a⟩⟨b| is a 2×2 matrix",
        ],
        3,
        "Row times column gives one number, the inner product; column times row gives a whole grid, the outer product.",
      ],
      [
        "Which sum of outer products equals the X gate?",
        ["|0⟩⟨0| + |1⟩⟨1|", "|0⟩⟨1| + |1⟩⟨0|", "|0⟩⟨0| − |1⟩⟨1|", "⟨0|1⟩ + ⟨1|0⟩"],
        1,
        "|0⟩⟨1| = (0 1; 0 0) and |1⟩⟨0| = (0 0; 1 0) add to (0 1; 1 0) = X; the first sum is I, the third is Z, and the last is the number 0.",
      ],
      [
        "What is |+⟩⟨+| + |−⟩⟨−|?",
        [
          "The identity matrix I",
          "The projector |0⟩⟨0| = (1 0; 0 0)",
          "The matrix (1 1; 1 1)",
          "The zero matrix, since |+⟩ and |−⟩ are orthogonal",
        ],
        0,
        "(½ ½; ½ ½) + (½ −½; −½ ½) = I: the projectors of any orthonormal basis add up to the identity (completeness).",
      ],
      [
        "For |ψ⟩ = (0.8, 0.6i)ᵀ, what is ⟨ψ|P₁|ψ⟩ with P₁ = |1⟩⟨1|?",
        ["0.6", "−0.36", "0.36", "0.64"],
        2,
        "P₁|ψ⟩ = (0, 0.6i)ᵀ, and the bra (0.8, −0.6i) times it gives (−0.6i)(0.6i) = 0.36, the Born-rule probability of 1.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1. Using only X and H on q0, build a circuit whose State tab › Density matrix ρ (Show numbers on) has -0.50 in both off-diagonal cells.",
      question: "Which circuit works, and what does the diagonal of ρ show?",
      options: [
        "H then X; the diagonal shows 0.50 and 0.50",
        "X then H; the diagonal shows 1.00 and 0.00",
        "X then H; the diagonal shows 0.50 and 0.50",
        "H alone; the diagonal shows 0.50 and -0.50",
      ],
      answer: 2,
      explanation: "X then H gives H|1⟩ = |−⟩, and ρ = |−⟩⟨−| = (0.5 −0.5; −0.5 0.5); H then X gives |+⟩ with +0.50 off the diagonal, and the diagonal is 0.50, 0.50 for both.",
    },
  },

  /* ---------------- L009 Probability for quantum computing ---------------- */
  L009: {
    quiz: [
      [
        "Outcome 0 has probability 0.8 and outcome 1 has 0.2. With the labels +1 for 0 and −1 for 1, what is the expectation value ⟨Z⟩?",
        ["0.2", "−0.6", "0.8", "0.6"],
        3,
        "Multiply each value by its probability and add: (+1)·0.8 + (−1)·0.2 = 0.6; scoring by the bit instead would give 0.2.",
      ],
      [
        "A bit is 1 with probability 0.9. What is its variance?",
        ["0.09", "0.3", "0.25", "0.81"],
        0,
        "For one bit, Var = p(1 − p) = 0.9 · 0.1 = 0.09; 0.3 is the standard deviation, and 0.25 is the maximum, reached only at p = 0.5.",
      ],
      [
        "For a 50/50 outcome, what is the typical error (one standard deviation) of the measured frequency with 400 shots?",
        [
          "About ±0.0025 (0.25 percentage points)",
          "About ±0.025 (2.5 percentage points)",
          "About ±0.05 (5 percentage points)",
          "About ±0.00125 (0.125 percentage points)",
        ],
        1,
        "σ = √(p(1 − p)/N) = 0.5/√400 = 0.5/20 = 0.025: the error shrinks like 1/√N, not like 1/N.",
      ],
      [
        "The exact distribution is (0.5, 0.5) and 100 shots give 40 zeros and 60 ones. Which tile values does the Lab show?",
        [
          "TOTAL VARIATION 0.2000, HELLINGER FIDELITY 0.9899",
          "TOTAL VARIATION 0.0100, HELLINGER FIDELITY 0.9500",
          "TOTAL VARIATION 0.1000, HELLINGER FIDELITY 0.9000",
          "TOTAL VARIATION 0.1000, HELLINGER FIDELITY 0.9899",
        ],
        3,
        "TV = ½(|0.5 − 0.4| + |0.5 − 0.6|) = 0.1000, and F = (√(0.5·0.4) + √(0.5·0.6))² ≈ 0.9899.",
      ],
      [
        "A Hadamard state run for 100 shots gives 56 ones. What is the honest conclusion?",
        [
          "P(1) is exactly 0.56",
          "P(1) ≈ 0.56 ± 0.05, which is consistent with 0.5",
          "The qubit is faulty, since 56 is not 50",
          "P(1) ≈ 0.56 ± 0.005, so it is clearly not 0.5",
        ],
        1,
        "At 100 shots the error bar is about 0.5/√100 = 0.05, so 56% means roughly 51–61%, and a 6-point gap from 50% is normal scatter.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1 and place H on q0. Pick 100 in the Shots menu, then press Run 100 shots three times, watching the Outcomes rows and the tiles each time.",
      question: "What changes from one run to the next?",
      options: [
        "Nothing: the Lab is an exact simulator, so every run shows 50 and 50",
        "The 50.00% exact probabilities move, while the counts stay at 50 and 50",
        "The counts in brackets and the HELLINGER FIDELITY and TOTAL VARIATION tiles",
        "Only the SHOTS tile, which adds another 100 after every run",
      ],
      answer: 2,
      explanation: "The exact probabilities (blue bars, 50.00%) are fixed by the state, but each run samples 100 new shots, so the counts and the tiles that compare them with the exact answer scatter from run to run.",
    },
  },

  /* ---------------- L010 Tensor products and many qubits ---------------- */
  L010: {
    quiz: [
      [
        "What is (0.6, 0.8)ᵀ ⊗ (1, 0)ᵀ?",
        ["(0.6, 0.8, 0, 0)ᵀ", "(0.6, 0)ᵀ", "(0.6, 0, 0.8, 0)ᵀ", "(0, 0.6, 0, 0.8)ᵀ"],
        2,
        "Each entry of the first vector multiplies the whole second vector: 0.6·(1, 0) stacked on 0.8·(1, 0) gives (0.6, 0, 0.8, 0)ᵀ = 0.6|00⟩ + 0.8|10⟩.",
      ],
      [
        "For the two-qubit state (0.6, 0.8)ᵀ ⊗ |+⟩, what is the probability of |10⟩?",
        ["0.18", "0.5657", "0.64", "0.32"],
        3,
        "The |10⟩ amplitude is 0.8 · (1/√2) ≈ 0.5657, and probabilities multiply: 0.8² · 0.5 = 0.32.",
      ],
      [
        "A 3-qubit result in the Lab reads |110⟩. Which qubits are 1?",
        ["q0 and q1", "q1 and q2", "q0 and q2", "Only q2"],
        0,
        "In the Lab q0 is the leftmost bit, so |110⟩ means q0 = 1, q1 = 1, q2 = 0; Qiskit would print the same state as 011.",
      ],
      [
        "What is (X ⊗ I)|00⟩?",
        ["|01⟩", "|10⟩", "|11⟩", "|00⟩"],
        1,
        "(A ⊗ B)(|u⟩ ⊗ |v⟩) = A|u⟩ ⊗ B|v⟩, so X flips q0 and I leaves q1 alone: X|0⟩ ⊗ I|0⟩ = |1⟩ ⊗ |0⟩ = |10⟩.",
      ],
      [
        "How many complex amplitudes does a simulator store for 11 qubits?",
        ["22", "121", "2,048", "4,096"],
        2,
        "n qubits need 2ⁿ amplitudes, and 2¹¹ = 2,048; 4,096 is 12 qubits, the Lab's limit.",
      ],
    ],
    lab: {
      task: "Set Qubits to 3. Place H on q0 and X on q2, both in column 1, predict the kets, then read the State tab.",
      question: "Which rows does the State tab show?",
      options: [
        "|001⟩ and |101⟩, each 0.7071 + 0i with |a|² 0.5000",
        "|100⟩ and |101⟩, each 0.7071 + 0i with |a|² 0.5000",
        "|001⟩ and |101⟩, each 0.5000 + 0i with |a|² 0.2500",
        "Only |101⟩, at 1.0000 + 0i with |a|² 1.0000",
      ],
      answer: 0,
      explanation: "The state is |+⟩ ⊗ |0⟩ ⊗ |1⟩ = (|001⟩ + |101⟩)/√2: q0, the leftmost bit, is undecided, q1 is 0 and q2, the rightmost bit, is 1.",
    },
  },

  /* ---------------- L011 What is a qubit? ---------------- */
  L011: {
    quiz: [
      [
        "Which list names what every physical qubit needs?",
        [
          "A dilution refrigerator, a chip and microwave pulses",
          "A vacuum chamber, lasers and a single charged atom",
          "Two levels we can tell apart, a way to change between them, and a way to read them out",
          "Exactly two energy levels in total, a temperature near absolute zero, and a detector",
        ],
        2,
        "The first two lists describe two particular platforms, superconducting circuits and trapped ions; real systems usually have more than two levels, and the qubit uses just two of them.",
      ],
      [
        "A superconducting circuit has a whole ladder of energy levels. How does a microwave pulse move it only between the lowest two?",
        [
          "The gaps between the levels are unequal, and the pulse is tuned to the lowest gap",
          "The higher levels disappear once the circuit is cooled to millikelvin temperatures",
          "All the gaps are equal, so one pulse always stops after one step",
          "The pulse is switched off as soon as a detector sees the circuit reach level 1",
        ],
        0,
        "Because the next gap has a different size, a pulse tuned to the lowest gap does not fit it; the higher levels are still there, and engineers work to keep the qubit out of them.",
      ],
      [
        "How is a trapped-ion qubit read out?",
        [
          "An electrode measures whether the ion's charge is high or low",
          "The ion is warmed up until it leaves the trap in one of two directions",
          "A filter checks whether the ion is polarised horizontally or vertically",
          "A laser makes the ion glow in one state and stay dark in the other, and a detector counts the light",
        ],
        3,
        "The qubit is two internal energy levels of the ion, and only one of them glows under the readout laser.",
      ],
      [
        "What is the inner product ⟨0|1⟩, and what does it mean physically?",
        [
          "1: both vectors have length one",
          "0: a measurement can tell the two states apart perfectly",
          "0: the two states cancel each other when they are combined",
          "1/√2: the two states are half alike",
        ],
        1,
        "(1, 0) times (0, 1)ᵀ is 1·0 + 0·1 = 0, so the basis states are orthogonal, which captures that they are perfectly distinguishable.",
      ],
      [
        "Which statement about a single qubit is correct?",
        [
          "Its state is a hidden bit that a measurement uncovers",
          "It stores many answers, and one measurement reads them all out",
          "Its state takes continuous numbers to describe, yet one measurement returns a single bit",
          "It is a classical bit that can be switched faster",
        ],
        2,
        "The state is an arrow that can point in any direction on the Bloch sphere, but a measurement only ever returns 0 or 1.",
      ],
    ],
    lab: {
      task: "Start from the Library template Superposition. Place X on q0 in column 2, after the H, then read the wire end and the Bloch tab.",
      template: "superposition",
      question: "What do the percentage at the wire end and the Bloch tab show with the X in place?",
      options: [
        "50%, with x 1.000: the arrow has not moved",
        "50%, with x -1.000: the arrow has flipped to the other side",
        "100%, with z -1.000: the arrow points straight down",
        "0%, with z 1.000: the arrow points straight up",
      ],
      answer: 0,
      explanation: "X swaps the amplitudes of |0⟩ and |1⟩. After H both are 0.7071, so swapping them changes nothing: X|+⟩ = |+⟩.",
    },
  },

  /* ---------------- L012 Superposition and the Born rule ---------------- */
  L012: {
    quiz: [
      [
        "A qubit is in the state −0.28|0⟩ + 0.96|1⟩. What is the probability of measuring 0?",
        ["0.28", "0.0784", "−0.28", "0.9216"],
        1,
        "Square the size of the amplitude: (−0.28)² = 0.0784; the other outcome has 0.96² = 0.9216, and the two add up to 1.",
      ],
      [
        "The state 0.8|0⟩ + 0.6|1⟩ is changed to 0.8|0⟩ + 0.6i|1⟩. What happens to the probability of measuring 1?",
        [
          "It becomes −0.36, because i² = −1",
          "It becomes 0, because the amplitude is no longer a real number",
          "It becomes 0.6, because the i removes the square",
          "It stays 0.36, although the state itself has changed",
        ],
        3,
        "The size of 0.6i is still 0.6, so the probability is 0.36 before and after; the i changes the state, but not this probability.",
      ],
      [
        "RY(θ) turns |0⟩ into cos(θ/2)|0⟩ + sin(θ/2)|1⟩. Which θ gives a 75% probability of measuring 1?",
        ["2π/3", "π/3", "3π/4", "π/2"],
        0,
        "sin²(π/3) = 0.75, so θ/2 = π/3 and θ = 2π/3; π/3 gives 25%, π/2 gives 50% and 3π/4 gives about 85%.",
      ],
      [
        "What does the Hadamard gate do to |1⟩?",
        [
          "It gives |+⟩, with amplitudes 1/√2 and 1/√2",
          "It gives |−⟩, which always measures as 1",
          "It gives |−⟩, with amplitudes 1/√2 and −1/√2",
          "It leaves |1⟩ unchanged, since H acts only on |0⟩",
        ],
        2,
        "H|1⟩ = (|0⟩ − |1⟩)/√2 = |−⟩, and squaring either amplitude gives 1/2, so the odds are still 50/50.",
      ],
      [
        "A qubit in |+⟩ and a fair coin hidden in a box both give 50/50. What happens if you apply a Hadamard to each before measuring?",
        [
          "The qubit gives 0 every time, while the coin case stays 50/50",
          "The qubit stays 50/50, while the coin case gives 0 every time",
          "Both give 0 every time, because H undoes any 50/50 state",
          "Both stay 50/50, because equal probabilities mean equal states",
        ],
        0,
        "For |+⟩ the |1⟩ amplitude is ½ − ½ = 0 and the |0⟩ amplitude is ½ + ½ = 1; a coin that is secretly 0 or 1 has no second path to cancel with.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1 and place RY on q0. Try angles in its ANGLES field until the Outcomes tab shows exactly 10.00% for |1⟩, then open the Bloch tab.",
      question: "Which angle works, and what z does the Bloch tab show?",
      options: [
        "pi/10, with z 0.951",
        "2*asin(0.1), with z 0.980",
        "asin(sqrt(0.1)), with z 0.949",
        "2*asin(sqrt(0.1)), with z 0.800",
      ],
      answer: 3,
      explanation: "P(1) = sin²(θ/2) = 0.1 needs θ = 2·asin(√0.1) ≈ 0.6435, about 37°; the other three angles give 2.45%, 1.00% and 2.57%.",
    },
  },

  /* ---------------- L013 Normalisation: why probabilities add to 1 ---------------- */
  L013: {
    quiz: [
      [
        "Which of these is a valid (normalised) state?",
        ["0.7|0⟩ + 0.3|1⟩", "(1/√2)|0⟩ + ((1 + i)/2)|1⟩", "½|0⟩ + (i/2)|1⟩", "0.8|0⟩ + 0.8i|1⟩"],
        1,
        "1/2 + (1 + 1)/4 = 1; the squared sizes of the others add up to 0.58, 0.5 and 1.28.",
      ],
      [
        "How do you normalise 5|0⟩ + 12i|1⟩?",
        ["Divide by 17", "Divide by 169", "Divide by 13", "Divide by √17"],
        2,
        "The length is √(|5|² + |12i|²) = √(25 + 144) = 13; dividing by the sum 17 is a classic mistake.",
      ],
      [
        "RY(θ)|0⟩ sits at the angle t = 30° on the amplitude circle, where α = cos t and β = sin t. What are θ and P(1)?",
        [
          "θ = 60° and P(1) = 0.25",
          "θ = 30° and P(1) = 0.25",
          "θ = 60° and P(1) = 0.75",
          "θ = 15° and P(1) = 0.5",
        ],
        0,
        "RY puts the point at t = θ/2, so θ = 60°, and P(1) = sin² 30° = 0.25.",
      ],
      [
        "Why does the Lab refuse the matrix (1 1; 1 −1) as a gate?",
        [
          "Its −1 would give a negative probability",
          "Its entries are real, and a gate needs complex entries",
          "It is its own inverse, so the gate would do nothing",
          "It would double the squared length of every state",
        ],
        3,
        "U†U = 2I instead of I, so the probabilities would add up to 2; with the factor 1/√2 in front it becomes the Hadamard gate.",
      ],
      [
        "Someone squares the amplitude 1 + i and gets 2i as its contribution to the total. What went wrong?",
        [
          "Nothing: 2i is fine, because amplitudes are complex",
          "The conjugate is missing: (1 + i)(1 − i) = 2",
          "The parts should be added before squaring: (1 + 1)² = 4",
          "The sign is wrong: the result should be −2i",
        ],
        1,
        "The size squared is the number times its complex conjugate, which is always real and never negative.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1 and place RY on q0. Select it, type 2*acos(0.6) in its ANGLES field and press Enter. The |0⟩ amplitude in the State tab is now 0.6000.",
      question: "What does the |1⟩ row of the State tab show?",
      options: [
        "0.4000 + 0i, with |a|² 0.1600",
        "0.6400 + 0i, with |a|² 0.4096",
        "0.8000 + 0i, with |a|² 0.6400",
        "0.8000 + 0i, with |a|² 0.3600",
      ],
      answer: 2,
      explanation: "The squares must add up to 1, not the amplitudes: 1 − 0.6² = 0.64, so the |1⟩ amplitude is √0.64 = 0.8.",
    },
  },

  /* ---------------- L014 Global phase vs relative phase ---------------- */
  L014: {
    quiz: [
      [
        "Which state is physically the same as |+⟩ = (|0⟩ + |1⟩)/√2?",
        ["(|0⟩ − |1⟩)/√2", "(|0⟩ + i|1⟩)/√2", "(−|0⟩ + |1⟩)/√2", "(−|0⟩ − |1⟩)/√2"],
        3,
        "It is −1 times |+⟩: the same phase on every amplitude is a global phase; the other three have a different phase on one amplitude only.",
      ],
      [
        "What is the relative phase φ of |1⟩ in the state 0.6|0⟩ − 0.8i|1⟩?",
        ["−π/2", "π/2", "π", "0"],
        0,
        "−i = e^{−iπ/2}, and the |0⟩ amplitude is real and positive, so the phase between the two amplitudes is −π/2.",
      ],
      [
        "Two circuits start from |0⟩. One is H, Z, H; the other is H, a global phase of π, H. What do they measure?",
        [
          "Both always give 1",
          "Both always give 0",
          "The first always gives 1, the second always gives 0",
          "The first always gives 0, the second always gives 1",
        ],
        2,
        "Z puts the minus sign on one amplitude, which swaps where the paths cancel; the global phase puts it on both, which changes nothing.",
      ],
      [
        "|+⟩ and |−⟩ both give 50/50 when measured. How can you tell them apart with certainty?",
        [
          "Run many more shots: their frequencies differ slightly",
          "Apply H, then measure: |+⟩ gives 0 and |−⟩ gives 1",
          "Apply Z, then measure: |+⟩ gives 0 and |−⟩ gives 1",
          "You cannot: they differ only by a global phase",
        ],
        1,
        "Their relative phase differs by π, and H turns that into opposite, certain outcomes; Z alone only swaps the two states, so the odds stay 50/50.",
      ],
      [
        "The Bloch arrow lies on the equator. What do a global phase and a change of relative phase do to it?",
        [
          "Both turn it around the equator",
          "A global phase turns it around the equator; a relative phase leaves it where it is",
          "A global phase makes it shorter; a relative phase tilts it towards a pole",
          "A global phase leaves it where it is; a relative phase turns it around the equator",
        ],
        3,
        "The Bloch sphere has no place for a global phase, while the relative phase is the arrow's longitude.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1. On q0 place H in column 1, e^iθ (Global phase, angle pi/2) in column 2 and H in column 3. Predict the result, then read the State and Outcomes tabs.",
      question: "What do the two tabs show?",
      options: [
        "State: |1⟩ 0 + 1.0000i; Outcomes: |1⟩ 100.00%",
        "State: |0⟩ 0 + 1.0000i; Outcomes: |0⟩ 100.00%",
        "State: |0⟩ 0.5000 + 0.5000i and |1⟩ 0.5000 − 0.5000i; Outcomes: 50.00% each",
        "State: |0⟩ 1.0000 + 0i; Outcomes: |0⟩ 100.00%",
      ],
      answer: 1,
      explanation: "The factor i multiplies both amplitudes, so the paths to |1⟩ still cancel. The result is i|0⟩: the i shows in the State tab, but it is a global phase, so no outcome depends on it.",
    },
  },

  /* ---------------- L015 The Bloch sphere I: from amplitudes to angles ---------------- */
  L015: {
    quiz: [
      [
        "Two complex amplitudes are four real numbers. How many are left to describe a qubit state, and why?",
        [
          "Four: every one of them can be measured",
          "Three: normalisation removes one",
          "Two: normalisation removes one and the global phase removes another",
          "One: only the probability of 1 is physical",
        ],
        2,
        "4 − 1 − 1 = 2: the angles θ and φ, like a latitude and a longitude on a sphere.",
      ],
      [
        "A state has θ = 2π/3 (120°) and φ = 0. What is its Bloch vector (x, y, z)?",
        ["(0.866, 0, −0.5)", "(0.866, 0, 0.5)", "(0, 0.866, −0.5)", "(−0.5, 0, 0.866)"],
        0,
        "x = sin θ cos φ = sin 120° ≈ 0.866, y = sin θ sin φ = 0, and z = cos 120° = −0.5.",
      ],
      [
        "A Bloch readout shows z = −0.6. What is the probability of measuring 1?",
        ["0.6", "0.2", "0.36", "0.8"],
        3,
        "P(1) = (1 − z)/2 = (1 + 0.6)/2 = 0.8: the arrow is below the equator, so 1 is more likely.",
      ],
      [
        "The Bloch tab shows x 0.000, y 0.866, z 0.500. Which angles describe this state?",
        ["θ = 30°, φ = 90°", "θ = 60°, φ = 90°", "θ = 60°, φ = 0°", "θ = 90°, φ = 60°"],
        1,
        "θ = arccos 0.5 = 60°, and the point (x, y) = (0, 0.866) lies on the +y axis, so φ = 90°.",
      ],
      [
        "Why do the amplitudes use θ/2 when the arrow uses θ?",
        [
          "Because a measurement throws away half of the information",
          "Because the two probabilities share the angle equally",
          "Because the sphere shows only the half of the states with a positive |0⟩ amplitude",
          "Because orthogonal states, 90° apart as vectors, sit at opposite poles, 180° apart on the sphere",
        ],
        3,
        "Every angle between state vectors is doubled on the sphere; for example |0⟩ and |+⟩ are 45° apart as vectors and 90° apart on the sphere.",
      ],
    ],
    lab: {
      task: "Start from the Library template Bloch sphere rotations. In the Parameters panel type 2.0944 (2π/3) for theta and -1.5708 (−π/2) for phi. Predict the arrow, then open the Bloch tab.",
      template: "bloch-rotations",
      question: "What does the q0 readout show for y, z and P1?",
      options: [
        "y -0.866, z -0.500, P1 0.750",
        "y 0.866, z -0.500, P1 0.750",
        "y -0.866, z 0.500, P1 0.250",
        "y -0.500, z -0.866, P1 0.933",
      ],
      answer: 0,
      explanation: "y = sin 120° · sin(−90°) ≈ −0.866, z = cos 120° = −0.5, and P(1) = (1 + 0.5)/2 = 0.75; x is zero, because cos(−90°) = 0 (the Lab may print it as -0.000).",
    },
  },

  /* ---------------- L016 The Bloch sphere II: six special states ---------------- */
  L016: {
    quiz: [
      [
        "What are the amplitudes and the Bloch coordinates of |−i⟩?",
        [
          "(1, −1)ᵀ/√2, at (0, −1, 0)",
          "(1, −i)ᵀ/√2, at (0, −1, 0)",
          "(1, −i)ᵀ/√2, at (−1, 0, 0)",
          "(1, i)ᵀ/√2, at (0, −1, 0)",
        ],
        1,
        "|−i⟩ carries the factor −i on |1⟩ and sits at the negative end of the y axis; (1, −1)ᵀ/√2 is |−⟩, on the x axis.",
      ],
      [
        "Two states have Bloch arrows 120° apart. What is their overlap probability?",
        ["0.5", "0.75", "0.25", "0"],
        2,
        "(1 + cos 120°)/2 = (1 − 0.5)/2 = 0.25; it is 0.5 at 90° and 0 only at 180°.",
      ],
      [
        "Starting from |+i⟩, you apply S† twice. Where does the arrow end?",
        ["|−i⟩", "|+⟩", "|−⟩", "|+i⟩, where it started"],
        0,
        "Each S† is a quarter turn about z in the backward direction: |+i⟩ → |+⟩ → |−i⟩, half a turn in total.",
      ],
      [
        "Which rotation of the Bloch sphere is the Hadamard gate?",
        [
          "A half turn about the x axis, which swaps |0⟩ and |1⟩",
          "A half turn about the z axis, which swaps |+⟩ and |−⟩",
          "A quarter turn about the z axis, which takes |+⟩ to |+i⟩",
          "A half turn about the axis halfway between x and z, which swaps |0⟩ with |+⟩ and |1⟩ with |−⟩",
        ],
        3,
        "The other three are X, Z and S; the tilted axis is why H switches between the Z basis and the X basis.",
      ],
      [
        "Which gate leaves the arrow of |+⟩ exactly where it is?",
        ["Z", "X", "Y", "S"],
        1,
        "|+⟩ lies on the x axis, so a half turn about x does not move it; Z and Y take it to |−⟩, and S takes it to |+i⟩.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1. Using only H, S, S† and Z, place two gates on q0 so that the Bloch tab shows y -1.000, then open the State tab.",
      question: "Which two gates work, and what phase does the |1⟩ row show?",
      options: ["H then S, with phase π/2", "S† then H, with phase 0", "H then S†, with phase -π/2", "H then Z, with phase π"],
      answer: 2,
      explanation: "H takes |0⟩ to |+⟩, and S† turns it a quarter turn backwards to |−i⟩ = (|0⟩ − i|1⟩)/√2; the other circuits end at +y, +x and −x.",
    },
  },

  /* ---------------- L017 Measurement and collapse ---------------- */
  L017: {
    quiz: [
      [
        "The state 0.6|0⟩ + 0.8i|1⟩ is measured and gives 0. What is the state now?",
        ["|0⟩", "0.6|0⟩, with length 0.6", "0.6|0⟩ + 0.8i|1⟩, unchanged", "0.36|0⟩ + 0.64|1⟩"],
        0,
        "The projector keeps 0.6|0⟩, and dividing by √p(0) = 0.6 makes it |0⟩, a state of length one.",
      ],
      [
        "A qubit has P(0) = 0.75 and P(1) = 0.25. You measure it twice in a row in the same basis. How likely is the result 0, then 1?",
        ["0.1875", "0.25", "0.5", "0"],
        3,
        "After the first 0 the qubit is |0⟩, so the second result must be 0 too; 0.75 · 0.25 = 0.1875 would be right only for two freshly prepared qubits.",
      ],
      [
        "H, H on |0⟩ always gives 0, but H, measure, H gives 50/50. Why?",
        [
          "The measurement is a noisy gate that flips the qubit half of the time",
          "The measurement puts the qubit back to |0⟩, so only one H acts",
          "The measurement leaves |0⟩ or |1⟩, so the two paths can no longer cancel in the second H",
          "The second H cannot act on a qubit that has already been measured",
        ],
        2,
        "Each branch is a single basis state, and H turns it into |+⟩ or |−⟩, both 50/50: the collapse destroyed the interference.",
      ],
      [
        "With one H on the wire, pressing Measure five times gives 1, 1, 0, 1, 0. Why does this not contradict \"repeated measurements agree\"?",
        [
          "The Measure button is less exact than the M gate",
          "Each press runs the circuit again from the start, so these are five separate experiments",
          "Repeated measurements agree only on average, over many shots",
          "The qubit slowly drifts back to |+⟩ between two presses",
        ],
        1,
        "To measure the same qubit again you need a second M inside the circuit, and that always repeats the first result.",
      ],
      [
        "Why can a measurement not be undone, as a gate can?",
        [
          "Different states can end in the same result state, so the original amplitudes are lost",
          "A measurement is unitary, but the Lab has no button for its inverse",
          "Undoing it would take more energy than the measurement released",
          "It can be undone, by measuring a second time in the same basis",
        ],
        0,
        "Many states can collapse to |0⟩, so from |0⟩ alone you cannot tell which one you started with; a second measurement only repeats the result.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1. Place RY on q0 in column 1 with angle pi/3, and M in column 2. Predict the odds, then read the branches in the State tab and |r| in the Bloch tab.",
      question: "What do you find?",
      options: [
        "Branches c=0 · 50.0% and c=1 · 50.0%, with |r| 0.000",
        "Branches c=0 · 75.0% and c=1 · 25.0%, with |r| 1.000",
        "Branches c=0 · 25.0% and c=1 · 75.0%, with |r| 0.500",
        "Branches c=0 · 75.0% and c=1 · 25.0%, with |r| 0.500",
      ],
      answer: 3,
      explanation: "cos²(π/6) = 0.75 and sin²(π/6) = 0.25. The Bloch tab averages the branches, 0.75 of the north pole and 0.25 of the south pole, so z = 0.75 − 0.25 = 0.5.",
    },
  },

  /* ---------------- L018 Shots and sampling error ---------------- */
  L018: {
    quiz: [
      [
        "The probability of 1 is 0.2, and you take 400 shots. What is the standard error of the measured fraction?",
        ["0.0004", "0.02", "0.4", "0.01"],
        1,
        "√(0.2 · 0.8/400) = √0.0004 = 0.02, or 2 percentage points; 0.0004 is the variance, before the square root.",
      ],
      [
        "Your standard error is 2 percentage points and you want 0.5. How many times more shots do you need?",
        ["2 times", "4 times", "16 times", "64 times"],
        2,
        "The error falls only with √N, so an error 4 times smaller costs 4² = 16 times more shots.",
      ],
      [
        "You know nothing about p and want a standard error of at most 0.02. How many shots should you plan?",
        ["25", "1,250", "2,500", "625"],
        3,
        "Plan for the worst case, p = 1/2: N = 0.25/0.02² = 0.25/0.0004 = 625.",
      ],
      [
        "The exact probability of 1 is 25%. Which result points to a real problem rather than bad luck?",
        ["350 ones in 1,000 shots", "31 ones in 100 shots", "268 ones in 1,000 shots", "25,200 ones in 100,000 shots"],
        0,
        "Compare each gap with its standard error: 350 in 1,000 is about 7 standard errors from 25%, while the others are all within 1.5.",
      ],
      [
        "The exact probability of 1 is 0.25, and 1,000 shots give 230 ones. What does the TOTAL VARIATION tile show?",
        ["0.0400", "0.0200", "0.0100", "0.9800"],
        1,
        "Each of the two bars is off by 0.02, and the tile shows half the sum of the differences: (0.02 + 0.02)/2 = 0.02.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1 and place RY on q0 with angle pi/2. Pick 100 in the Shots menu and run five times, writing down the measured percentage of |1⟩ each time. Then pick 10,000 and do the same.",
      question: "What happens to the scatter of the five percentages around 50%?",
      options: [
        "It stays at about 5 points, because the qubit is just as random as before",
        "It disappears: every run of 10,000 shots gives exactly 5,000 ones",
        "It shrinks about 10 times, from a few points to a few tenths of a point",
        "It grows about 10 times, because more shots mean more random results",
      ],
      answer: 2,
      explanation: "The standard error is √(0.25/N): 5 points for 100 shots and 0.5 points for 10,000. A hundred times more shots make the error ten times smaller, not zero.",
    },
  },

  /* ---------------- L019 Measuring in other bases ---------------- */
  L019: {
    quiz: [
      [
        "What is the probability of the answer + when 0.28|0⟩ + 0.96|1⟩ is measured in the X basis?",
        ["0.7688", "0.0784", "0.62", "0.2312"],
        0,
        "|α + β|²/2 = 1.24²/2 = 0.7688; 0.2312 is the probability of −, from |α − β|²/2.",
      ],
      [
        "Which sequence measures in the Y basis, so that |+i⟩ always reads 0 and is left as |+i⟩?",
        ["H, measure, H", "H, S†, measure, S, H", "S, H, measure, H, S†", "S†, H, measure, H, S"],
        3,
        "S† turns |+i⟩ into |+⟩ and H turns that into |0⟩; after the measurement the inverse gates follow in reverse order. Starting with S instead would send |+i⟩ to |1⟩.",
      ],
      [
        "A qubit has the Bloch vector (0.6, 0, 0.8). What are the probabilities of the plus answer along x, y and z?",
        ["0.6, 0 and 0.8", "0.8, 0.5 and 0.9", "0.36, 0 and 0.64", "0.2, 0.5 and 0.1"],
        1,
        "The probability is (1 + projection)/2: 1.6/2 = 0.8, 1/2 = 0.5 and 1.8/2 = 0.9.",
      ],
      [
        "You measure |0⟩ with Mx and the classical bit reads 1. What state is the qubit in now?",
        ["|1⟩", "|+⟩", "|−⟩", "|0⟩, as before"],
        2,
        "Mx records |−⟩ as 1 and leaves the qubit in the state that matches the answer, so the collapse here is onto |−⟩, not onto |1⟩.",
      ],
      [
        "Why can no single-qubit state be certain in both the Z basis and the X basis?",
        [
          "The Lab can store only one classical bit for each qubit",
          "The Bloch arrow is never longer than one, so it cannot reach fully along two axes at once",
          "An X measurement always needs a Hadamard, and every Hadamard adds noise",
          "Z and X measurements always give opposite answers",
        ],
        1,
        "x² + y² + z² is at most 1: if z = ±1, then x = 0, and the X answer is a 50/50 coin toss.",
      ],
    ],
    lab: {
      task: "Set Qubits to 1. Place X on q0 in column 1, H in column 2 and Mx in column 3. Predict the classical bit, then read the Outcomes tab, including the Classical bits strip below the bars.",
      question: "What do the classical bit and the Outcomes bars show?",
      options: [
        "c=1 100.0%, with the bars at 50.00% each",
        "c=0 100.0%, with the bars at 50.00% each",
        "c=0 50.0% and c=1 50.0%, with the bars at 50.00% each",
        "c=1 100.0%, with the |1⟩ bar at 100.00%",
      ],
      answer: 0,
      explanation: "X then H makes |−⟩, and Mx records |−⟩ as 1 with certainty. The bars describe the final state in the Z basis, and Mx left the qubit in |−⟩, which is 50/50 there.",
    },
  },

  /* ---------------- L020 Expectation values ⟨X⟩, ⟨Y⟩, ⟨Z⟩ ---------------- */
  L020: {
    quiz: [
      [
        "The probability of measuring 1 is 0.35. What is ⟨Z⟩?",
        ["0.65", "−0.3", "0.3", "0.35"],
        2,
        "⟨Z⟩ = P(0) − P(1) = 0.65 − 0.35 = 0.3: outcome 0 counts as +1 and outcome 1 as −1.",
      ],
      [
        "What are ⟨X⟩, ⟨Y⟩ and ⟨Z⟩ for the state |−⟩?",
        ["0, 0 and −1", "−1, 0 and 0", "−1, −1 and 0", "0, −1 and 0"],
        1,
        "The three expectation values are the coordinates of the Bloch arrow, and |−⟩ points along −x.",
      ],
      [
        "1,000 shots give 200 zeros and 800 ones. What is the estimate of ⟨Z⟩?",
        ["0.6", "0.2", "−0.8", "−0.6"],
        3,
        "(zeros − ones)/shots = (200 − 800)/1,000 = −0.6.",
      ],
      [
        "A state lies on the equator, so ⟨Z⟩ = 0. What is the standard error of ⟨Z⟩ estimated from 2,500 shots?",
        ["0.02", "0.01", "0.0004", "0, because ⟨Z⟩ is exactly 0"],
        0,
        "√((1 − ⟨Z⟩²)/N) = √(1/2,500) = 1/50 = 0.02, twice the error of the frequency, because each shot counts as +1 or −1.",
      ],
      [
        "In the Observables tab you sweep theta for RY(theta) on |0⟩ with the observable Z0. Which curve appears?",
        [
          "sin θ: 0 at θ = 0 and 1 at θ = π/2",
          "cos²(θ/2): 1 at θ = 0 and 0 at θ = ±π",
          "cos θ: 1 at θ = 0 and −1 at θ = ±π",
          "A straight line from 1 at θ = 0 down to −1 at θ = π",
        ],
        2,
        "⟨Z⟩ is the z coordinate of the Bloch arrow, cos θ; cos²(θ/2) is P(0), which never goes below 0.",
      ],
    ],
    lab: {
      task: "Start from the Library template Bloch sphere rotations. In the Parameters panel, drag theta to π/2 and phi to π. Predict ⟨X⟩, then type X0 in the Observables tab and compare with the Bloch tab.",
      template: "bloch-rotations",
      question: "What does the ⟨O⟩ tile show for X0, and where does the arrow point?",
      options: [
        "1.000000, with the arrow along +x",
        "0.000000, with the arrow along +y",
        "-1.000000, with the arrow at the south pole",
        "-1.000000, with the arrow along −x",
      ],
      answer: 3,
      explanation: "x = sin θ cos φ = sin(π/2) · cos π = −1. The state is |−⟩, up to a global phase, so every X measurement gives the minus answer.",
    },
  },

  /* ---------------- L021 Pure vs mixed states (a first look) ---------------- */
  L021: {
    quiz: [
      [
        "A source sends |0⟩ three quarters of the time and |1⟩ one quarter of the time, without saying which. What is the density matrix?",
        ["(0.75 0.433; 0.433 0.25)", "(0.75 0; 0 0.25)", "(0.866 0; 0 0.5)", "(0.5 0; 0 0.5)"],
        1,
        "0.75|0⟩⟨0| + 0.25|1⟩⟨1| has only diagonal entries; the matrix with 0.433 in the corners is the pure superposition 0.866|0⟩ + 0.5|1⟩, with the same probabilities.",
      ],
      [
        "Two density matrices both have 0.5 and 0.5 on the diagonal. A has 0.5 in both corners, B has 0. What follows?",
        [
          "A gives 0 more often than B in a Z measurement",
          "B is the purer state, because its corners are empty",
          "They are the same state, because their probabilities agree",
          "Z measurements look the same, but after a Hadamard A always gives 0 while B stays 50/50",
        ],
        3,
        "A is |+⟩ and B is the fair mixture: the corners are the coherences, which a Hadamard turns into interference.",
      ],
      [
        "A qubit's Bloch arrow has length 0.6. What is its purity?",
        ["0.68", "0.6", "0.36", "0.8"],
        0,
        "Purity = (1 + |r|²)/2 = (1 + 0.36)/2 = 0.68; a pure state has 1, and 0.5 is the lowest value for one qubit.",
      ],
      [
        "Phase damping with λ = 0.19 acts once on |+⟩. What happens to x and to the populations?",
        [
          "x drops to 0.81, and the populations stay at 0.5 and 0.5",
          "x stays at 1, and P(1) drops to 0.405",
          "x drops to 0.9, and the populations stay at 0.5 and 0.5",
          "x drops to 0.9, and P(1) drops to 0.45",
        ],
        2,
        "Each step multiplies the coherences by √(1 − λ) = √0.81 = 0.9 and leaves the diagonal alone.",
      ],
      [
        "Noise has shrunk the arrow of |+⟩ to x = 0.6. You now apply an ideal Hadamard and measure. What is the probability of 0?",
        ["1", "0.8", "0.6", "0.5"],
        1,
        "H turns x into z, so z = 0.6 and P(0) = (1 + 0.6)/2 = 0.8; without the noise it would be 1.",
      ],
    ],
    lab: {
      task: "Start from the Library template Ramsey experiment under dephasing (its noise is already on). Click column number 11 and read |r| in the Bloch tab. Then click Whole circuit and read |1⟩ in the Outcomes tab.",
      template: "ramsey-dephasing",
      question: "What are the two readings?",
      options: [
        "|r| 1.000, then |1⟩ 0.00%",
        "|r| 0.774, then |1⟩ 11.31%",
        "|r| 0.754, then |1⟩ 12.29%",
        "|r| 0.569, then |1⟩ 21.56%",
      ],
      answer: 2,
      explanation: "Phase damping 0.05 acts after the H and after each of the ten I gates, so the arrow shrinks to 0.95^(11/2) ≈ 0.754. The last H turns that into P(1) = (1 − 0.754)/2 ≈ 12.29%; without noise it would be 0.",
    },
  },

  /* ---------------- L022 Lab session: one qubit ---------------- */
  L022: {
    quiz: [
      [
        "A challenge check says \"State fidelity with the target: 50.00%\". What does that tell you about your arrow?",
        [
          "Half of your gates are right",
          "It points exactly opposite to the target",
          "It is right, apart from a global phase",
          "It is a quarter turn (90°) away from the target",
        ],
        3,
        "F = (1 + cos Θ)/2 is 50% when the angle Θ between the arrows is 90°; the opposite point scores 0%, and a global phase does not lower the score at all.",
      ],
      [
        "The target is |+⟩ and your Bloch vector is (0.8, 0, 0.6). Which fidelity does the check report?",
        ["90.00%", "80.00%", "64.00%", "50.00%"],
        0,
        "The cosine of the angle between the arrows is 0.8, the x coordinate, so F = (1 + 0.8)/2 = 90%.",
      ],
      [
        "In the Relative phase challenge (target |−⟩), Y then H reaches 100.00% fidelity but is not accepted. Why?",
        [
          "Its global phase differs from the target's",
          "It uses more gates than the challenge allows",
          "Y is not on the list of allowed gates",
          "The Lab rounds up, and the true fidelity is lower",
        ],
        2,
        "The final state is right up to a global phase, which the check ignores, but the challenge allows only H, X and Z.",
      ],
      [
        "On the canvas, X is in column 1 and H is in column 2. Which expression describes the circuit?",
        ["X·H|0⟩ = |+⟩", "H·X|0⟩ = |−⟩", "X·H|0⟩ = |−⟩", "H·X|0⟩ = |+⟩"],
        1,
        "The first gate sits next to the ket: X|0⟩ = |1⟩ and then H|1⟩ = |−⟩. H first and X second would give |+⟩ instead.",
      ],
      [
        "RX(π/2) on |0⟩ shows 50/50 in Outcomes, yet the Equal superposition challenge (target |+⟩) reports 50.00%. Where does the arrow point?",
        [
          "Along +x, with an extra global phase",
          "Along −x, the point opposite |+⟩",
          "Along −y, a quarter turn from |+⟩",
          "Straight up, because RX does not change |0⟩",
        ],
        2,
        "RX turns the arrow about the x axis, from the north pole to −y: the probabilities match those of |+⟩, but the longitude does not.",
      ],
    ],
    lab: {
      task: "Click Challenges in the header and open NOT from phases: turn |0⟩ into |1⟩ using only H and S, with at most 4 gates. Build circuits until Check my circuit says Solved.",
      question: "Which gate sequence, from left to right, solves it?",
      options: ["S, H, H, S", "H, S, S, H", "H, S, H, S", "H, H, S, S"],
      answer: 1,
      explanation: "S, S makes Z, and H, Z, H makes X, which flips |0⟩ to |1⟩. The check gives 0.00% for S, H, H, S and for H, H, S, S, and 50.00% for H, S, H, S.",
    },
  },
};

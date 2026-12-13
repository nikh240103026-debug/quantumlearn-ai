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
};

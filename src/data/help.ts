/**
 * Help Centre guides.
 *
 * One entry per question a person might type into Google, an AI assistant
 * or the site's own search. Each becomes its own page (/help/<slug>), is
 * listed in the sitemap and in /llms.txt, and is given to the AI Tutor, so
 * keep every step true: when a screen or a rule changes, change it here.
 *
 * Write the title the way people ask it. Steps name the exact menu and
 * button labels.
 */

export type HelpCategoryId =
  | "getting-started"
  | "account"
  | "learning"
  | "practice"
  | "quantum-lab"
  | "coding"
  | "ai-tutor"
  | "certificates"
  | "classes"
  | "payments"
  | "privacy"
  | "troubleshooting";

export type HelpGuide = {
  slug: string;
  category: HelpCategoryId;
  /** The question, as someone would ask it. */
  title: string;
  /** The answer in one or two sentences. Shown in search results. */
  summary: string;
  steps: string[];
  /** Good to know: limits, exceptions, what happens next. */
  notes?: string[];
  /** Where to do it. */
  links?: Array<{ label: string; href: string }>;
  /** Other words people use for this, for the site's search. */
  keywords?: string;
};

export const HELP_UPDATED = "2026-12-11";

export const HELP_CATEGORIES: Array<{ id: HelpCategoryId; title: string; description: string }> = [
  { id: "getting-started", title: "Getting started", description: "What QuantumLearn AI is and how to begin." },
  { id: "account", title: "Account and sign-in", description: "Signing in, passwords, two-factor, devices and your profile." },
  { id: "learning", title: "Learning", description: "Lessons, the roadmap, videos, notes and flashcards." },
  { id: "practice", title: "Practice and tests", description: "Practice questions, assessments and reporting a question." },
  { id: "certificates", title: "Certificates", description: "Earning, sharing and checking certificates." },
  { id: "quantum-lab", title: "Quantum Lab", description: "Building and running quantum circuits." },
  { id: "coding", title: "Coding", description: "Running Qiskit, Cirq and PennyLane programs." },
  { id: "ai-tutor", title: "AI Tutor", description: "Asking questions and changing how the tutor answers." },
  { id: "classes", title: "Classes and colleges", description: "Joining a teacher's class or your college." },
  { id: "payments", title: "Plan and payments", description: "Your plan, payments and receipts." },
  { id: "privacy", title: "Privacy and your data", description: "What others see, downloading your data and deleting your account." },
  { id: "troubleshooting", title: "Troubleshooting", description: "Fixes for common problems, and how to reach us." },
];

export const HELP_GUIDES: HelpGuide[] = [
  /* ------------------------------------------------------ getting started */
  {
    slug: "what-is-quantumlearn-ai",
    category: "getting-started",
    title: "What is QuantumLearn AI and what can I do on it?",
    summary:
      "QuantumLearn AI is a website for learning quantum computing. It puts lessons, video lectures, a quantum circuit simulator, a coding workspace, practice tests and an AI tutor in one place.",
    steps: [
      "Read structured lessons that go from what a qubit is to quantum circuits, each with a short quiz.",
      "Build circuits in the Quantum Lab by dragging gates onto wires, and watch the probabilities, state vector and Bloch spheres change.",
      "Write and run Qiskit, Cirq and PennyLane programs in the browser, with tutorials and challenges that are checked automatically.",
      "Test yourself with practice questions and assessments, and earn certificates that anyone can verify.",
      "Ask the AI Tutor to explain a concept, a formula or a piece of code step by step.",
    ],
    notes: [
      "It is for people aged 18 or over.",
      "The Quantum Lab's built-in simulator, the glossary, lesson previews and the resources library work without an account.",
    ],
    links: [
      { label: "Home", href: "/" },
      { label: "Free lesson previews", href: "/lessons" },
      { label: "Quantum Lab", href: "/quantum-lab" },
    ],
    keywords: "about features overview platform",
  },
  {
    slug: "create-an-account",
    category: "getting-started",
    title: "How do I create a QuantumLearn AI account?",
    summary: "Open the sign-up page, enter your name, email, age and a password, then open the confirmation link we email you.",
    steps: [
      "Open the Sign up page.",
      "Enter your name, your email address, your age and a password. The password needs at least 8 characters with an uppercase letter, a lowercase letter and a number.",
      "Agree to the Terms and Privacy Policy and press the button to create your account.",
      "Open the email we send you and press the confirmation link. It brings you back signed in.",
      "Answer the short welcome questions so we can suggest where to start.",
    ],
    notes: [
      "You must be 18 or older.",
      "No email? Check your spam folder, then use the resend button on the Log in page.",
    ],
    links: [{ label: "Sign up", href: "/signup" }],
    keywords: "register join signup new account",
  },
  {
    slug: "start-learning",
    category: "getting-started",
    title: "How do I start learning quantum computing here?",
    summary: "Start with lesson 1 of Quantum Computing Fundamentals and go in order: watch the chapter's videos, read the lesson, take its quiz, then try the idea in the Quantum Lab.",
    steps: [
      "Open Courses and enrol in Quantum Computing Fundamentals.",
      "Open lesson 1, What Is Quantum Computing?, and read it through.",
      "Take the short quiz at the end, then press Mark as complete.",
      "Try the same idea in the Quantum Lab, for example put an H gate on a qubit and look at the probabilities.",
      "Come back to your Dashboard each day. It shows the next lesson and your progress against your daily goal.",
    ],
    notes: [
      "New to the maths? Complex numbers, vectors, matrices and probability come first. Lessons 1 to 3 and the glossary cover what you need.",
      "Prefer coding? After lesson 6, move to the coding tutorials.",
    ],
    links: [
      { label: "Courses", href: "/courses" },
      { label: "Learning Roadmap", href: "/roadmap" },
      { label: "Glossary", href: "/glossary" },
    ],
    keywords: "begin first lesson beginner where to start",
  },

  /* -------------------------------------------------------------- account */
  {
    slug: "cannot-sign-in",
    category: "account",
    title: "I can't sign in to my account. What should I do?",
    summary: "Check the email address and password, make sure you confirmed your email, and reset the password if you've forgotten it.",
    steps: [
      "Check you are using the email address you signed up with.",
      "Type the password again. Passwords are case-sensitive.",
      "If you signed up recently, open the confirmation email and press its link. The Log in page has a button to send it again.",
      "If you've forgotten the password, press Forgot password on the Log in page.",
      "If your account uses two-factor sign-in and you've lost your phone, press Lost your phone? on the code screen and enter a recovery code.",
    ],
    notes: [
      "After several wrong attempts, sign-in pauses for a few minutes. Wait and try again.",
      "Still stuck? Contact support and say what message you see. Never send us your password.",
    ],
    links: [
      { label: "Log in", href: "/login" },
      { label: "Forgot password", href: "/forgot-password" },
      { label: "Contact", href: "/contact" },
    ],
    keywords: "login log in problem locked out wrong password",
  },
  {
    slug: "reset-forgotten-password",
    category: "account",
    title: "How do I reset a forgotten password?",
    summary: "Use Forgot password on the Log in page. We email a link that lets you choose a new password.",
    steps: [
      "Open the Forgot password page.",
      "Enter the email address of your account and send the request.",
      "Open the email and press the reset link.",
      "Choose a new password and confirm it.",
    ],
    notes: [
      "The link works once and for a limited time. If it has expired, ask for a new one.",
      "If two-factor sign-in is on, you are asked for your code before you can set the new password.",
    ],
    links: [{ label: "Forgot password", href: "/forgot-password" }],
    keywords: "forgot lost password recover reset link",
  },
  {
    slug: "change-password",
    category: "account",
    title: "How do I change my password?",
    summary: "Go to Your account, then Sign-in & security, enter your current password and the new one, and press Change password.",
    steps: [
      "Sign in and open the account menu at the top right, then choose Settings.",
      "Open Sign-in & security.",
      "In the Password card, enter your current password, then the new password twice.",
      "Leave Sign out of other devices on if you think someone else knows your password.",
      "Press Change password.",
    ],
    notes: [
      "The new password needs 8 or more characters with an uppercase letter, a lowercase letter and a number.",
      "You get a security alert each time the password changes.",
    ],
    links: [{ label: "Sign-in & security", href: "/settings#security" }],
    keywords: "update password new password settings",
  },
  {
    slug: "change-email-address",
    category: "account",
    title: "How do I change the email address on my account?",
    summary: "In Your account, open Sign-in & security, press Change next to your email, enter the new address and your password, then open the link we send to the new address.",
    steps: [
      "Open Settings from the account menu and go to Sign-in & security.",
      "In the Email address card, press Change.",
      "Enter the new email address and your current password, then press Send link.",
      "Open the email sent to the new address and press the link.",
    ],
    notes: ["Nothing changes until you open the link. Until then you keep signing in with your old address."],
    links: [{ label: "Sign-in & security", href: "/settings#security" }],
    keywords: "update email new email",
  },
  {
    slug: "two-factor-sign-in",
    category: "account",
    title: "How do I turn on two-factor sign-in (2FA)?",
    summary: "In Your account, open Sign-in & security, press Set up under Two-factor sign-in, scan the QR code with an authenticator app and enter the 6-digit code. Then create recovery codes.",
    steps: [
      "Install an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or Authy.",
      "Open Settings from the account menu and go to Sign-in & security.",
      "Under Two-factor sign-in, press Set up.",
      "Scan the QR code with the app, or type in the key shown under it.",
      "Enter the 6-digit code from the app and press Turn on.",
      "Press Create recovery codes and save the codes somewhere safe. Each one works once.",
    ],
    notes: [
      "From then on, signing in on the website asks for a code from the app.",
      "Lost your phone? On the code screen press Lost your phone? and enter a recovery code. That turns two-factor off so you can set it up again.",
      "To turn it off, enter a current code and press Turn off.",
    ],
    links: [{ label: "Sign-in & security", href: "/settings#security" }],
    keywords: "2fa mfa authenticator otp two step verification recovery codes",
  },
  {
    slug: "manage-devices",
    category: "account",
    title: "How do I see where I'm signed in and sign out of a device?",
    summary: "Your account, then Your devices, lists every browser and phone signed in to your account. Press Sign out next to one, or sign out of all the others at once.",
    steps: [
      "Open Settings from the account menu and go to Your devices.",
      "Look through the list. Each entry shows the browser or app, when it was last active and its network address.",
      "Press Sign out next to a device you don't recognise or no longer use.",
      "To sign out of everything except the device in your hand, press Sign out all others.",
      "If you think someone else got into your account, press Sign out everywhere and then change your password.",
    ],
    notes: ["A signed-out device has to enter the password again, and the two-factor code if you use one."],
    links: [{ label: "Your devices", href: "/settings#devices" }],
    keywords: "sessions logged in devices log out remotely sign out everywhere",
  },
  {
    slug: "edit-profile",
    category: "account",
    title: "How do I change my name, photo or username?",
    summary: "Open Your account, then Profile. Edit the fields and press Save changes. Photos save as soon as you upload them.",
    steps: [
      "Open Settings from the account menu and go to Profile.",
      "To change your photo, press Upload a photo and choose a JPG, PNG or WEBP image up to 2 MB.",
      "Edit your name, username, institution, bio or other details. The page tells you straight away whether a username is free.",
      "Press Save changes.",
    ],
    notes: [
      "Your full name is printed on certificates and can't be changed on a certificate after it is issued, so check it first.",
      "Your email, phone, age and city are never shown to other learners.",
    ],
    links: [{ label: "Profile", href: "/settings#profile" }],
    keywords: "profile picture avatar display name username bio",
  },
  {
    slug: "notification-settings",
    category: "account",
    title: "How do I turn notifications and emails on or off?",
    summary: "Open Your account, then Notifications. Each switch saves as soon as you change it.",
    steps: [
      "Open Settings from the account menu and go to Notifications.",
      "Under In the app and on your phone, switch off the kinds of notification you don't want: replies, practice results, achievements, course completion, or announcements.",
      "Under Email, choose whether to get study reminders and news from the team.",
    ],
    notes: [
      "Security alerts, such as a password change, are always on.",
      "Study reminder emails also have an unsubscribe link at the bottom.",
      "To stop one phone getting notifications, open Your devices.",
    ],
    links: [{ label: "Notifications", href: "/settings#notifications" }],
    keywords: "unsubscribe emails alerts reminders bell push",
  },

  /* ------------------------------------------------------------- learning */
  {
    slug: "learning-roadmap",
    category: "learning",
    title: "How does the Learning Roadmap work?",
    summary: "The roadmap lays out quantum computing from foundations to advanced topics, shows how far you've got, and recommends what to study next.",
    steps: [
      "Open Learning Roadmap from the Learn menu.",
      "Start with the foundations and work down. Each chapter links to its lesson and its video lectures.",
      "Open a topic to study it. Your progress through the curriculum is shown at the top.",
      "Use the next recommended topic to decide what to do today.",
    ],
    links: [{ label: "Learning Roadmap", href: "/roadmap" }],
    keywords: "curriculum syllabus path chapters order",
  },
  {
    slug: "lessons",
    category: "learning",
    title: "How do lessons work, and how do I pick up where I left off?",
    summary: "Each lesson has the chapter text, a quiz, your own notes and a Mark as complete button. Your Dashboard always links to the next lesson.",
    steps: [
      "Open Dashboard. The first card shows the lesson to continue.",
      "Read the lesson. Formulas are written out and examples are worked through.",
      "Write in My notes as you read. Notes save by themselves.",
      "Take the quiz at the end to check what you understood.",
      "Press Mark as complete to count the lesson towards your course and certificate.",
    ],
    notes: [
      "Lessons can be translated into Hindi, Bengali, Telugu, Tamil, Marathi, Spanish and French.",
      "Each lesson can make an AI summary and suggest flashcards.",
    ],
    links: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Courses", href: "/courses" },
    ],
    keywords: "continue lesson resume progress translate hindi",
  },
  {
    slug: "video-lectures",
    category: "learning",
    title: "Where are the video lectures, and can I take notes on them?",
    summary: "Each chapter on the Learning Roadmap has a playlist of lectures. The watch page has a notes panel, and every note remembers the moment in the video.",
    steps: [
      "Open Learning Roadmap and find Watch each chapter.",
      "Choose a chapter to open its playlist.",
      "While watching, type in the notes panel. Each note keeps the video time.",
      "Press the time on a note to jump back to that moment.",
    ],
    links: [{ label: "Learning Roadmap", href: "/roadmap" }],
    keywords: "videos lectures youtube playlist timestamps",
  },
  {
    slug: "flashcards-and-notes",
    category: "learning",
    title: "How do I use flashcards and find all my notes?",
    summary: "Flashcards bring each card back just before you'd forget it. My Notes collects the notes from every lesson in one place.",
    steps: [
      "Open Flashcards from the Learn menu to review the cards due today.",
      "Read the front, think of the answer, then reveal the back and say how well you knew it.",
      "Add your own card, or accept the cards a lesson suggests.",
      "Open My Notes to see and search the notes you wrote in lessons.",
    ],
    links: [
      { label: "Flashcards", href: "/flashcards" },
      { label: "My Notes", href: "/notes" },
    ],
    keywords: "spaced repetition revision cards notes",
  },
  {
    slug: "daily-goal-and-difficulty",
    category: "learning",
    title: "How do I set my daily study goal or practice difficulty?",
    summary: "Open Your account, then Learning. Choose the minutes per day and the difficulty the practice page starts on.",
    steps: [
      "Open Settings from the account menu and go to Learning.",
      "Under Daily goal, press a preset such as 30 min, use the plus and minus buttons, or type your own number from 5 to 240.",
      "Under Practice difficulty, choose Adaptive, Easy, Medium or Hard.",
    ],
    notes: [
      "Your Dashboard shows today's progress against the goal.",
      "Adaptive picks from your last five practice scores: 80% or more gives hard, 50% or more gives medium, otherwise easy.",
    ],
    links: [{ label: "Learning settings", href: "/settings#learning" }],
    keywords: "goal minutes streak difficulty level settings",
  },

  /* ------------------------------------------------------------- practice */
  {
    slug: "practice-questions",
    category: "practice",
    title: "How does Practice work?",
    summary: "Choose a chapter and a difficulty, answer the questions, submit, and review which ones you got right with explanations.",
    steps: [
      "Open Practice from the menu.",
      "Choose a chapter and a difficulty.",
      "Answer the questions and submit.",
      "Read the results and explanations. Your Topics then shows your strong and weak areas.",
    ],
    notes: ["Answers are marked on our servers, so results can't be changed from the browser."],
    links: [
      { label: "Practice", href: "/practice" },
      { label: "Your Topics", href: "/progress" },
    ],
    keywords: "quiz questions test assessment score",
  },
  {
    slug: "report-a-question",
    category: "practice",
    title: "How do I report a wrong or unclear practice question?",
    summary: "Use the report option on the question itself, pick a reason and add details.",
    steps: [
      "Open the practice question.",
      "Press the report option next to it.",
      "Choose the reason, for example wrong answer or unclear wording.",
      "Add any detail that helps us check it, then send.",
    ],
    notes: ["Fixes we make to lessons and questions are listed on the Corrections page."],
    links: [{ label: "Corrections", href: "/corrections" }],
    keywords: "mistake error incorrect answer feedback",
  },

  /* --------------------------------------------------------- certificates */
  {
    slug: "certificates",
    category: "certificates",
    title: "How do I earn a certificate?",
    summary: "Finish every lesson of a course and pass its final test for a Certificate of Completion, or pass an assessment for a Certificate of Achievement. Then claim it on the Certificates page.",
    steps: [
      "Put your full name in Your account, Profile. It is printed on the certificate.",
      "Complete every lesson of the course, pressing Mark as complete on each.",
      "Take and pass the course's final test. You can take it up to 3 times a day.",
      "Open Certificates from the Learn menu and press Claim certificate.",
      "Download the PDF, print it, or add it to your LinkedIn profile.",
    ],
    notes: [
      "A Certificate of Achievement comes from passing an assessment. Your best passing score is printed on it.",
      "The name on a certificate can't be changed after it is issued.",
      "Can't claim one you've earned? Check every lesson is complete, the final test is passed and your name is set, then contact support.",
    ],
    links: [{ label: "Certificates", href: "/certificates" }],
    keywords: "certificate completion achievement linkedin pdf final test",
  },
  {
    slug: "verify-a-certificate",
    category: "certificates",
    title: "How can an employer or college check that a certificate is real?",
    summary: "Every certificate has a unique number and a public link. Enter the number on the Verify page, or open the link printed on the certificate.",
    steps: [
      "Open the Verify page.",
      "Type the certificate number printed on the certificate.",
      "The page shows who it was issued to, for what, and when, or says that no such certificate exists.",
    ],
    notes: ["No account is needed to verify a certificate."],
    links: [{ label: "Verify a certificate", href: "/verify" }],
    keywords: "check validate authentic genuine credential",
  },

  /* ---------------------------------------------------------- quantum lab */
  {
    slug: "quantum-lab-basics",
    category: "quantum-lab",
    title: "How do I build and run a quantum circuit in the Quantum Lab?",
    summary: "Set the number of qubits, drag gates onto the wires, and press Run. The built-in simulator works in your browser without an account.",
    steps: [
      "Open Quantum Lab. Start from scratch, from the Library of 25 ready-made algorithms, or from Challenges, which are checked automatically.",
      "Set the number of qubits (up to 12), then drag a gate from the palette onto a wire, or click a gate and then the wire.",
      "Select a gate to edit its angles, add controls (one control turns X into a CNOT, two into a Toffoli) or make it depend on a measured bit.",
      "Click the column numbers to step through the circuit. The Outcomes, State, Bloch, Observables and Unitary tabs show what each step does.",
      "Press Run to sample shots on the QuantumLearn Simulator. To run on Qiskit Aer, Cirq, PennyLane or qBraid, sign in first. Turn on Noise to see how real hardware behaves.",
      "Use Files to download, share a link, save to your account or import OpenQASM. The Code tab gives Qiskit, Cirq and PennyLane code, and SVG, PNG and LaTeX diagrams.",
    ],
    notes: [
      "Teachers: build the model solution, open Challenges and choose to turn the current circuit into an assignment. Add it to a class to see who solves it, or share its link. Circuits are checked automatically.",
    ],
    links: [{ label: "Quantum Lab", href: "/quantum-lab" }],
    keywords: "circuit simulator composer gates drag drop qiskit export openqasm bloch sphere online",
  },
  {
    slug: "quantum-lab-results",
    category: "quantum-lab",
    title: "Why are my Quantum Lab results different from what I expected?",
    summary: "Measured counts vary from run to run, noise changes results, and qubit 0 is the leftmost bit here, which is the opposite of how Qiskit prints it.",
    steps: [
      "Check each gate is on the qubit you meant.",
      "Check the circuit measures the qubits you expect.",
      "Compare the bars: blue shows the exact probabilities, green shows the sampled counts. More shots bring them closer together.",
      "Check whether Noise is on. With noise, results are meant to differ from the ideal circuit.",
      "Remember qubit 0 is the leftmost bit in every result. Qiskit prints qubit 0 on the right.",
    ],
    notes: ["If a result still looks wrong, report it through Feedback with a share link to the circuit."],
    links: [
      { label: "Quantum Lab", href: "/quantum-lab" },
      { label: "Feedback", href: "/feedback" },
    ],
    keywords: "wrong output bit order endianness shots noise counts",
  },
  {
    slug: "quantum-lab-limits",
    category: "quantum-lab",
    title: "What are the Quantum Lab's limits?",
    summary: "Up to 12 qubits, 200 columns and 5,000 operations. Cloud runs stop after 2 minutes. The lab warns you when you reach a limit.",
    steps: [
      "Circuits can have up to 12 qubits, 200 columns and 5,000 operations once blocks are expanded. Each extra qubit doubles the memory a simulator needs.",
      "Your work autosaves in this browser only. Use Files to save it to your account or download it.",
      "The QuantumLearn Simulator runs in the page and needs no account. Qiskit Aer, Cirq, PennyLane and qBraid run on our servers and need you to be signed in.",
      "Noise is exact up to 8 qubits in the QuantumLearn Simulator and estimated above that. It is also available on Qiskit Aer (up to 12 qubits) and on Cirq and PennyLane (best up to 8 qubits). qBraid only runs ideal circuits that measure at the end.",
      "The Unitary tab and exact eigenvalues work up to 6 qubits.",
      "Cloud runs stop after 2 minutes, so start with fewer shots for big circuits.",
    ],
    notes: ["Open Limits & tips inside the lab for the full list, the reasons and what to do instead."],
    links: [{ label: "Quantum Lab", href: "/quantum-lab" }],
    keywords: "maximum qubits how many qubits timeout size",
  },

  /* --------------------------------------------------------------- coding */
  {
    slug: "run-quantum-code",
    category: "coding",
    title: "How do I write and run Qiskit, Cirq or PennyLane code online?",
    summary: "Open the Coding workspace, write Python using Qiskit, Cirq or PennyLane, and press Run. Nothing needs installing.",
    steps: [
      "Sign in and open Coding from the menu.",
      "Write your program in the editor, or open a tutorial or a challenge to start from an example.",
      "Press Run. The output and any errors appear under the editor.",
      "Stuck? Ask the coding assistant to explain an error or suggest a fix.",
    ],
    notes: [
      "Code runs on a separate server that sleeps when unused, so the first run after a quiet period can take about a minute.",
      "Challenges are graded automatically.",
    ],
    links: [
      { label: "Coding workspace", href: "/coding" },
      { label: "SDK tutorials", href: "/coding/tutorials" },
      { label: "Coding challenges", href: "/coding/challenges" },
    ],
    keywords: "python editor ide playground compiler qiskit online",
  },

  /* ------------------------------------------------------------- AI tutor */
  {
    slug: "ai-tutor",
    category: "ai-tutor",
    title: "How do I use the AI Tutor?",
    summary: "Open AI Tutor, start a conversation and ask a focused question. Follow up to get a simpler or deeper explanation.",
    steps: [
      "Sign in and open AI Tutor from the menu, or press the AI Tutor button at the bottom of any page.",
      "Start a new conversation or continue a saved one.",
      "Ask about one thing at a time, for example why the Hadamard gate creates superposition.",
      "Ask a follow-up if you want it simpler, more detailed, or shown with an example.",
    ],
    notes: [
      "There is a daily limit on questions. Plus raises it.",
      "Conversations are saved so you can find them again. Only you can see them.",
    ],
    links: [{ label: "AI Tutor", href: "/ai-tutor" }],
    keywords: "chat ask question explain assistant chatbot",
  },
  {
    slug: "ai-tutor-wrong-answer",
    category: "ai-tutor",
    title: "What should I do if the AI Tutor gives a wrong answer?",
    summary: "AI answers can be wrong. Check against the lesson, ask for the reasoning step by step, and press Report under the answer.",
    steps: [
      "Compare the answer with your lesson.",
      "Ask the tutor to explain its reasoning step by step. Mistakes often show up there.",
      "Press Report under the answer and say what is wrong.",
    ],
    links: [{ label: "Feedback", href: "/feedback" }],
    keywords: "incorrect hallucination mistake report ai",
  },
  {
    slug: "ai-tutor-settings",
    category: "ai-tutor",
    title: "How do I change the AI Tutor's language or answer length, or delete my chats?",
    summary: "Open Your account, then AI tutor. Choose the language and answer length, and use Delete all to remove your saved conversations.",
    steps: [
      "Open Settings from the account menu and go to AI tutor.",
      "Under Language, choose the language the tutor replies in.",
      "Under Answer length, choose Concise, Balanced or Detailed.",
      "Switch Suggest what to ask next on or off.",
      "To remove every saved conversation, press Delete all under Tutor history and confirm.",
    ],
    notes: [
      "Code, formulas and quantum notation stay unchanged in every language.",
      "Deleting conversations can't be undone. To delete just one, do it inside the AI Tutor.",
    ],
    links: [{ label: "AI tutor settings", href: "/settings#ai" }],
    keywords: "language hindi response style history clear chats",
  },

  /* -------------------------------------------------------------- classes */
  {
    slug: "join-a-class",
    category: "classes",
    title: "How do I join my teacher's class?",
    summary: "Open Classes, enter the code your teacher gave you, and you'll see the class's assignments and live sessions.",
    steps: [
      "Sign in and open Classes from the Learn menu.",
      "Enter the class code from your teacher and join.",
      "Open the class to see assignments and upcoming live sessions.",
      "You can join a live session from 15 minutes before it starts.",
    ],
    links: [{ label: "Classes", href: "/classes" }],
    keywords: "class code teacher assignment live session join",
  },
  {
    slug: "teach-a-class",
    category: "classes",
    title: "How do I create a class as a teacher?",
    summary: "Ask for teacher access on the For teachers page. Once it's approved, create a class, share its code and assign work.",
    steps: [
      "Sign in, open For teachers, tap Tutor (this is for professors, faculty and teachers) and send the request. You get a notification when it is answered.",
      "Once approved, open Classes, type a name and create the class. Share its code with your students.",
      "Open the class to assign lessons and tests, with a due date if you want one.",
      "To add a lab task, build the answer in the Quantum Lab, open Challenges, turn the circuit into an assignment and add it to your class.",
      "The class page shows what each learner has finished and what is left.",
    ],
    links: [{ label: "For teachers", href: "/teachers" }, { label: "Classes", href: "/classes" }],
    keywords: "teacher professor instructor tutor create class assign lab task access",
  },
  {
    slug: "join-your-college",
    category: "classes",
    title: "How do I join my college or organisation?",
    summary: "Open Your college and enter the join code from your college's manager.",
    steps: [
      "Sign in and open Your college from the Learn menu.",
      "Enter the join code you were given.",
      "Your college's managers can then see your learning progress.",
    ],
    links: [{ label: "Your college", href: "/organization" }],
    keywords: "organization institution company join code",
  },

  /* ------------------------------------------------------------- payments */
  {
    slug: "plan-and-payments",
    category: "payments",
    title: "Where do I see my plan, payments and receipts?",
    summary: "Open Your account, then Plan & payments. It shows your plan, every payment and a receipt for each.",
    steps: [
      "Open Settings from the account menu and go to Plan & payments.",
      "The top card shows your plan (Free, Premium or Premium Pro) and until when it lasts.",
      "Under Payments, press Receipt next to a payment to open or print it.",
      "If a payment shows Not paid but you were charged, press Check payment.",
    ],
    notes: [
      "Every payment is a one-time purchase. Premium and Premium Pro last 30 days; buy again to add 30 more. Nothing renews by itself and we don't keep your card.",
      "Prices, what each plan includes and its daily AI limit are on the Pricing page.",
      "Have a coupon code? Enter it on the checkout page before you pay. Each code works once per person.",
    ],
    links: [
      { label: "Plan & payments", href: "/settings#billing" },
      { label: "Pricing", href: "/pricing" },
    ],
    keywords: "billing invoice receipt premium pro plus subscription membership price cost refund coupon discount code upi",
  },

  /* -------------------------------------------------------------- privacy */
  {
    slug: "profile-privacy",
    category: "privacy",
    title: "Who can see my profile, and how do I change that?",
    summary: "By default other learners see only your name, photo and role. Change it in Your account, then Privacy.",
    steps: [
      "Open Settings from the account menu and go to Privacy.",
      "Choose Private to show only your name, photo and role, or Public to also show your bio, institution, field of study and level.",
      "Switch Show my username on or off.",
      "Check the preview on the page to see what others will see.",
    ],
    notes: [
      "Your email, phone, age and city are never shown to other learners.",
      "The leaderboard is opt-in and shows a nickname, never your real name. You can leave it from the same page.",
    ],
    links: [{ label: "Privacy settings", href: "/settings#privacy" }],
    keywords: "visibility public private hide profile leaderboard",
  },
  {
    slug: "download-your-data",
    category: "privacy",
    title: "How do I download a copy of my data?",
    summary: "Open Your account, then Your data, and press Download. You get one file with everything we hold about you.",
    steps: [
      "Open Settings from the account menu and go to Your data.",
      "Press Download (JSON).",
      "The file contains your profile, settings, progress, notes, posts, tutor conversations, payments and security activity.",
    ],
    notes: ["You can download up to five times a day."],
    links: [{ label: "Your data", href: "/settings#data" }],
    keywords: "export data gdpr dpdp copy my information",
  },
  {
    slug: "delete-account",
    category: "privacy",
    title: "How do I delete my QuantumLearn AI account?",
    summary: "Open Your account, then Your data, press Delete account, enter your password and type DELETE MY ACCOUNT. This is permanent.",
    steps: [
      "Sign in, open Settings from the account menu and go to Your data.",
      "Download your data first if you want a copy.",
      "Press Delete account.",
      "Enter your password and type DELETE MY ACCOUNT, then press Delete forever.",
    ],
    notes: [
      "You are signed out everywhere and can't sign back in.",
      "Your profile, settings, progress, notes and tutor conversations are removed.",
      "We keep your name, email and sign-up date for 180 days, as Indian law requires, and then delete them.",
      "Just need a break? Sign out instead. Your progress will be waiting.",
    ],
    links: [
      { label: "Your data", href: "/settings#data" },
      { label: "About deleting your account", href: "/delete-account" },
    ],
    keywords: "close account remove account erase cancel",
  },

  /* ------------------------------------------------------ troubleshooting */
  {
    slug: "page-not-loading",
    category: "troubleshooting",
    title: "A page isn't loading or a feature isn't working. What can I try?",
    summary: "Refresh, check your connection, try a private window, and check the Status page. If it still fails, report it with the page name and the message you see.",
    steps: [
      "Refresh the page.",
      "Check your internet connection.",
      "Open the page in a private or incognito window. If it works there, a browser extension or old saved data is the cause.",
      "Open the Status page to see whether the website, accounts or simulators are having problems.",
      "If it still fails, report it through Feedback. Say which page, what you did and the exact message.",
    ],
    notes: ["Running code for the first time in a while can take about a minute. That is the server waking up, not a fault."],
    links: [
      { label: "Status", href: "/status" },
      { label: "Feedback", href: "/feedback" },
    ],
    keywords: "error bug broken slow not working blank",
  },
  {
    slug: "contact-support",
    category: "troubleshooting",
    title: "How do I contact QuantumLearn AI support?",
    summary: "Signed-in learners can open a support request and follow the replies on the Support page. Anyone can use the Contact page.",
    steps: [
      "Search this Help Centre first. Most questions are answered here.",
      "Signed in: open Support, describe the problem and send. Replies appear in the same place.",
      "Not signed in, or can't sign in: use the Contact page.",
      "For a wrong answer or a bug, use Feedback so it reaches the right person.",
    ],
    notes: [
      "Never send your password or recovery codes. We will never ask for them.",
      "For complaints about content or your data, see the Grievances page.",
    ],
    links: [
      { label: "Support", href: "/support" },
      { label: "Contact", href: "/contact" },
      { label: "Grievances", href: "/grievance" },
    ],
    keywords: "help email support ticket complaint contact us",
  },
];

export function helpGuide(slug: string): HelpGuide | undefined {
  return HELP_GUIDES.find((guide) => guide.slug === slug);
}

export function helpCategory(id: HelpCategoryId) {
  return HELP_CATEGORIES.find((category) => category.id === id)!;
}

export function guidesIn(category: HelpCategoryId): HelpGuide[] {
  return HELP_GUIDES.filter((guide) => guide.category === category);
}

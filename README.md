<div align="center">

<img src="public/images/quantumlearn-logo.png" alt="QuantumLearn AI logo" width="88">

# QuantumLearn AI

**Learn quantum computing by building it.**

One platform for quantum computing education: a structured curriculum, a circuit laboratory,<br>
multi-SDK coding, graded assessment, verifiable certificates and an AI tutor.

[![Website](https://img.shields.io/badge/Website-quantumlearnai.app-2563EB)](https://www.quantumlearnai.app)
[![Status](https://img.shields.io/badge/Status-live-16A34A)](https://www.quantumlearnai.app/status)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-111111?logo=nextdotjs)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-475569)](LICENSE)

[**Open the platform**](https://www.quantumlearnai.app) ·
[Quantum Lab](https://www.quantumlearnai.app/quantum-lab) ·
[For teachers and colleges](https://www.quantumlearnai.app/teachers) ·
[Help Centre](https://www.quantumlearnai.app/help) ·
[Lab video tour](https://youtu.be/TM_Mpx2m2r8)

<a href="https://www.quantumlearnai.app/quantum-lab?template=grover-3"><img src="docs/images/quantum-lab.webp" alt="The Quantum Lab running a three-qubit Grover search, with the gate palette, circuit and measurement probabilities" width="100%"></a>

<sub>Grover's search in the Quantum Lab. Select the image to open this circuit in your browser; no account needed.</sub>

</div>

## Contents

[Overview](#overview) ·
[Products](#products) ·
[Quantum Lab](#quantum-lab) ·
[Architecture](#architecture) ·
[Engineering](#engineering) ·
[Security and privacy](#security-and-privacy) ·
[Getting started](#getting-started) ·
[Testing](#testing) ·
[Deployment](#deployment) ·
[Repository](#repository) ·
[Contributing](#contributing) ·
[License](#license)

## Overview

Quantum computing is usually learned in pieces: a lecture in one place, documentation in another, a simulator somewhere else. QuantumLearn AI puts the whole path in one product, so a learner can read about an idea, build it as a circuit, run it as code, be tested on it and ask questions about it without leaving the platform.

| For | What they get |
| --- | --- |
| **Learners** | A guided path from the first qubit to algorithms and error correction, with practice, revision and certificates |
| **Teachers** | Classes, assignments, live sessions, attendance and Quantum Lab tasks that check themselves |
| **Researchers** | A quick place to build, inspect, optimise and export small circuits, with noise models and chip calibration data |
| **Colleges** | Organisation access, and LTI 1.3 launches from learning systems such as Moodle or Canvas |

## Products

### Learn

- **Curriculum.** Six modules and 33 topics on one roadmap, with rendered mathematics, sources, lesson quizzes and chapter video playlists.
- **Quantum Lab Masterclass.** A 150-lecture video course in 14 modules and three levels, released step by step. Lectures have chapters, notes and timestamped discussion, with quizzes and Lab exercises.
- **Inside a Quantum Computer.** A 3D tour of a superconducting machine, from the room-temperature plate to the qubit chip.
- **Study tools.** Notes, spaced-repetition flashcards, a glossary, progress by topic, and lesson translation into Hindi, Bengali, Telugu, Tamil, Marathi, Spanish and French.

### Build

- **Quantum Lab.** A visual circuit laboratory that runs in the browser. [Details below](#quantum-lab).
- **Coding.** A Python playground for Qiskit, Cirq and PennyLane with tutorials, automatically graded challenges and a coding assistant.

### Prove

- **Practice and assessment.** Topic questions by difficulty, timed assessments and course final tests, graded on the server.
- **Certificates.** Each has a public link that anyone can check at [/verify](https://www.quantumlearnai.app/verify).

### Get help

- **AI Tutor.** Answers in the context of the lesson, circuit or code a learner is working on. Any answer can be reported for review.
- **Community and support.** Questions and answers, project feedback, a Help Centre and support requests.

### Run

- **Classes and organisations.** Join by code, assign lessons, tests or Lab tasks, and follow each student's progress.
- **Administration.** Content, users, role requests, moderation, payments, system health, error reports and an audit log.

<table>
  <tr>
    <td width="50%"><a href="https://www.quantumlearnai.app/masterclass"><img src="docs/images/masterclass.webp" alt="The Quantum Lab Masterclass page"></a><br><sub><b>Masterclass.</b> A video course from first principles to research-level topics.</sub></td>
    <td width="50%"><a href="https://www.quantumlearnai.app/quantum-computer"><img src="docs/images/inside-a-quantum-computer.webp" alt="The 3D tour of a superconducting quantum computer"></a><br><sub><b>Inside a Quantum Computer.</b> A guided 3D tour, one cold stage at a time.</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="https://www.quantumlearnai.app/coding"><img src="docs/images/coding.webp" alt="The coding playground with a Bell state program in Qiskit"></a><br><sub><b>Coding.</b> Qiskit, Cirq and PennyLane with nothing to install.</sub></td>
    <td width="50%"><a href="https://www.quantumlearnai.app/quantum-lab"><img src="docs/images/bloch-spheres.webp" alt="Bloch spheres for each qubit in the Quantum Lab"></a><br><sub><b>Quantum Lab.</b> The state of every qubit, while you build.</sub></td>
  </tr>
</table>

### Plans

Courses, practice and the Quantum Lab are free to use. Premium plans add the full Masterclass, paid courses and more AI tutor messages. Current plans are on the [pricing page](https://www.quantumlearnai.app/pricing).

## Quantum Lab

| Area | Capability |
| --- | --- |
| **Build** | Up to 12 qubits; standard, rotation, two-qubit and custom-matrix gates; any number of open or closed controls; mid-circuit measurement, reset and classical conditions; reusable blocks |
| **Inspect** | Probabilities and shots, state vector, Q-sphere, density matrix, Bloch spheres, entanglement measures, circuit unitary, expectation values, and column-by-column stepping |
| **Optimise** | Named parameters, 1D and 2D landscapes, Nelder–Mead, Adam, SPSA and parameter-shift gradients, with optional shot noise |
| **Model hardware** | Configurable noise, and circuits fitted to saved calibration data for five IBM chips of 5 to 156 qubits |
| **Learn** | A library of 25 circuits, including Grover, Shor for N = 15, phase estimation, VQE, QAOA and error-correcting codes, plus automatically checked challenges |
| **Exchange** | OpenQASM import and export; Qiskit, Cirq and PennyLane code; SVG, PNG and LaTeX diagrams; share and assignment links |

**Engines**

| Engine | Runs on | Account |
| --- | --- | --- |
| QuantumLearn Simulator | The learner's browser, in a web worker | Not needed |
| Qiskit Aer, Cirq, PennyLane | The QuantumLearn quantum service | Needed |
| qBraid QIR Simulator | qBraid | Needed |

> [!NOTE]
> All results are simulations. The chip view uses published calibration snapshots; nothing runs on real quantum hardware.

## Architecture

```mermaid
flowchart TB
    subgraph clients["Clients"]
        web["Web app<br/>React 19"]
        worker["Browser simulator<br/>TypeScript, web worker"]
        mobile["Mobile and admin apps<br/>Expo"]
        lms["College LMS<br/>LTI 1.3"]
    end

    subgraph platform["Platform · Vercel"]
        next["Next.js 16<br/>pages and API routes"]
    end

    subgraph data["Data · Supabase"]
        auth["Auth"]
        db[("Postgres<br/>row-level security")]
    end

    subgraph quantum["Quantum service · Render"]
        api["FastAPI"]
        engines["Qiskit Aer · Cirq · PennyLane"]
        sandbox["Python sandbox"]
    end

    gemini["Google Gemini"]
    qbraid["qBraid"]
    razorpay["Razorpay"]

    web --- worker
    web --> next
    mobile --> next
    lms --> next
    next --> auth
    next --> db
    next --> api
    next --> gemini
    next --> razorpay
    api --> engines
    api --> sandbox
    api --> qbraid
```

| Layer | Technology |
| --- | --- |
| Web | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, Three.js, KaTeX |
| Data and identity | Supabase: Postgres, Auth, row-level security |
| Quantum service | Python 3.12, FastAPI, Qiskit 2, Qiskit Aer, Cirq, PennyLane, qBraid, NumPy, SciPy |
| AI | Google Gemini |
| Payments and email | Razorpay, Brevo |
| Hosting | Vercel (web), Render (quantum service) |

## Engineering

**One circuit contract, several engines.** The browser simulator and the Python engines share a [documented wire format](quantum-api/CIRCUIT_FORMAT.md) and must give the same result for the same circuit. The Python engines are tested against an independent NumPy reference. Qubit 0 is the leftmost, most significant bit everywhere.

**Instant by default.** Circuits simulate in a web worker on the learner's device, so the Lab responds as a circuit is edited and needs no account. The server is used only when a learner picks a server engine.

**The server decides.** Final test grading, certificates, payments and access rights are settled on the server. A purchase opens access only after the platform confirms the order with the payment provider.

**Off, not broken.** An optional integration without its configuration is switched off instead of failing. Administrators can also pause the AI tutor, Lab server runs, practice or sign-ups separately.

## Security and privacy

| Area | Approach |
| --- | --- |
| **Learner code** | Each program runs as a separate unprivileged user, with a seccomp filter, no network, an almost empty environment, and CPU, memory, process and file limits. If the sandbox fails its self-test, code running stays off |
| **Data access** | Row-level security in Postgres, with narrow grants. The service key is used only on the server |
| **Accounts** | Email verification, two-factor sign-in with recovery codes, device management, and account activity |
| **Administration** | Admin APIs require the admin role and two-factor sign-in, and admin changes are recorded in an audit log |
| **Browser** | Content Security Policy, frame blocking, and strict referrer and permissions policies |
| **AI** | Rate limits, and lesson or user text handled as untrusted data in prompts |
| **Payments** | Signed webhooks; card details are entered with Razorpay and never reach QuantumLearn servers |
| **Privacy** | Essential cookies only. Learners can download their data or delete their account |

**Reporting a vulnerability.** Please don't open a public issue. Write to [ai.quantumlearn@gmail.com](mailto:ai.quantumlearn@gmail.com), or see the [security page](https://www.quantumlearnai.app/security).

## Getting started

**Requirements:** Node.js 20.9 or later, npm, and a Supabase project. Python 3.12 is needed only for the quantum service.

```bash
git clone https://github.com/nikh240103026-debug/quantumlearn-ai.git
cd quantumlearn-ai
npm install
```

Create `.env.local` with the core settings:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_SITE_URL=http://localhost:3000
GEMINI_API_KEY=
QUANTUM_API_URL=http://localhost:8000
```

```bash
npm run dev
```

The site opens at `http://localhost:3000`.

> [!IMPORTANT]
> `supabase/migrations` holds the schema changes since November 2026. The original tables, such as profiles, courses and lessons, are not in this repository, so a new Supabase project won't have a complete database. The unit and end-to-end tests don't need one.

<details>
<summary><b>Optional settings</b></summary>

<br>

| Feature | Variables |
| --- | --- |
| Quantum service key | `QUANTUM_API_KEY` |
| qBraid engine (set on the quantum service) | `QBRAID_API_KEY` |
| AI model | `GEMINI_TUTOR_MODEL` |
| Google sign-in | `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` |
| College SAML sign-in | `NEXT_PUBLIC_SSO_ENABLED` |
| Email | `BREVO_API_KEY`, `EMAIL_FROM` |
| Study reminders | `CRON_SECRET` |
| Payments | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| Sending scores to an LMS | `LTI_PRIVATE_KEY` |
| Web admin console in production | `ADMIN_WEB_ENABLED` |

Keep secrets in `.env.local` or your host's settings. Never commit them.

</details>

<details>
<summary><b>Run the quantum service</b></summary>

<br>

```bash
cd quantum-api
python -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --port 8000
```

Circuit engines work on any system. Running learners' Python also needs the sandbox, which requires Linux and a root service process; the included [Dockerfile](quantum-api/Dockerfile) provides both.

</details>

## Testing

| Command | Checks |
| --- | --- |
| `npx tsc --noEmit` | Types |
| `npm run lint` | Code style and common mistakes |
| `npm test` | Unit tests: simulator, grading, access rules, billing and content. No database or network needed |
| `npm run test:e2e` | The whole site in Chrome, against an in-memory stand-in for Supabase |
| `python test_engine.py` | Every quantum engine against the NumPy reference (in `quantum-api`) |
| `python3 test_process_sandbox.py` | Attacks on the code sandbox (Linux, as root, in `quantum-api`) |

End-to-end tests need a build that points at the stand-in. Rebuild normally afterwards.

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:5999 \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=dummy \
ADMIN_WEB_ENABLED=true npx next build
npm run test:e2e
```

## Deployment

| Part | Host | How |
| --- | --- | --- |
| Web app and API | Vercel | Every push to `main` is deployed |
| Quantum service | Render | Docker runtime, with `quantum-api` as the root directory |
| Database | Supabase | Migrations are applied in file order, before the code that needs them |

When the circuit format changes, deploy the quantum service before the web app. The public [status page](https://www.quantumlearnai.app/status) shows whether each service is working.

## Repository

```text
quantumlearn-ai/
├── src/
│   ├── app/             Pages and API routes
│   ├── components/      Interface, by product area
│   ├── data/            Curriculum, assessments, Masterclass, help and legal text
│   └── lib/             Domain logic: quantum engine, billing, AI, access, certificates
├── quantum-api/         Python quantum service, engines and sandbox
├── supabase/migrations/ Database changes
├── tests/               Unit and end-to-end tests
├── scripts/             Maintenance scripts
└── docs/images/         Images used here
```

| Document | Contents |
| --- | --- |
| [CLAUDE.md](CLAUDE.md) | Architecture and conventions in depth |
| [Circuit format](quantum-api/CIRCUIT_FORMAT.md) | The contract between the web app and the quantum engines |
| [Chip data](quantum-api/chips/README.md) | Sources and licence of the chip calibration data |

## Contributing

Bug reports and suggestions are welcome in [Issues](https://github.com/nikh240103026-debug/quantumlearn-ai/issues). For a pull request:

1. Keep the change to one purpose, and describe what a learner or teacher will notice.
2. Run the type check, lint and unit tests. Add a test when behaviour changes.
3. Use conventional commit messages, such as `feat(lab): add a gate`.

To report a mistake in a lesson or question, use the [feedback page](https://www.quantumlearnai.app/feedback).

## License

Released under the [MIT License](LICENSE). Chip calibration data comes from IBM's `qiskit-ibm-runtime` package under the Apache License 2.0; see [its notes](quantum-api/chips/README.md).

---

<div align="center">

Created by **Nikhil Raj**

[Website](https://www.quantumlearnai.app) ·
[YouTube](https://www.youtube.com/@QuantumLearn_ai) ·
[Support](https://www.quantumlearnai.app/support) ·
[Privacy](https://www.quantumlearnai.app/privacy) ·
[Terms](https://www.quantumlearnai.app/terms)

<sub>Qiskit, Cirq, PennyLane, qBraid, IBM and other names belong to their owners. QuantumLearn AI is independent of them.</sub>

</div>

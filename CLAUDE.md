# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

QuantumLearn AI: a quantum-computing learning platform. Next.js 16 (App Router) + React 19 + Tailwind 4 + Supabase (auth, Postgres with RLS) + Gemini, plus a separate Python FastAPI service for server-side quantum simulation. The Expo mobile app lives in `../quantumlearn-mobile` (its own git repo) and calls this app's API routes.

## Commands

```bash
npm run dev                 # dev server on :3000
npm run build               # production build: the real check before shipping
npx tsc --noEmit            # typecheck
npm run lint                # eslint src
npm test                    # vitest: tests/**/*.test.ts (no DB or network needed)
npx vitest run tests/core.test.ts          # one file
npx vitest run tests/core.test.ts -t "name" # one test by name
npm run legal:check         # lists blank operator fields in src/lib/site.ts, web/mobile legal drift
npm run legal:sync          # copies src/data/legal.ts to ../quantumlearn-mobile
```

End-to-end tests (`tests/e2e/run.cjs`, Playwright driving local Chrome against `tests/e2e/mock-supabase.cjs`, an in-memory Supabase stand-in on :5999; nothing real is touched). The Supabase URL is compiled into the build, so build against the mock first, then rebuild normally:

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:5999 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=dummy ADMIN_WEB_ENABLED=true npx next build
npm run test:e2e            # set CHROME_PATH if Chrome isn't found; E2E_ONLY=<words> runs matching tests
npm run build
```

New tables/RPCs used by a page must be added to the mock's `tables` map or `rpc/` branches.

The Python quantum service (`quantum-api/`, FastAPI, `uvicorn main:app`) is deployed separately (on Render). `cd quantum-api && python test_engine.py` checks every engine against a numpy reference. Learners' Python code runs in `quantum-api/process_sandbox.py` (separate unprivileged user, seccomp, no network, limits); it needs the service to run as root, which Render's Docker runtime with `quantum-api/Dockerfile` gives. Otherwise code running stays off and `/health` reports `"codeExecution": "disabled"`. `python3 test_process_sandbox.py` (Linux, as root) attacks it.

## Architecture

**Supabase clients — pick the right one.**
- `lib/supabase-server.ts` `createSupabaseServerClient()`: per-request user client (RLS applies). Reads session cookies, or `Authorization: Bearer <access token>` from the mobile app, verified via `auth.getUser()`.
- `lib/supabase-browser.ts`: client components; many pages read/write user-owned rows (notes, flashcards) directly under RLS.
- `lib/supabase-admin.ts`: service role, bypasses RLS, `server-only`. Use for cross-user reads and anything RLS deliberately hides; never import into client code.

**Sessions on pages.** `src/proxy.ts` (Next 16's middleware) runs before every page, not API routes: it refreshes the Supabase session cookie, sends password-only sessions of two-factor accounts to `/two-factor`, and sends signed-in visitors away from `/login` and `/signup`. Sign-in pages are built from `components/auth/AuthShell.tsx` + `AuthForm.tsx`; their rules and messages are in `lib/auth-errors.ts`.

**API routes** (`src/app/api/**/route.ts`) should go through `lib/api-route.ts`:
- `withUser(label, handler)` — 401 if signed out, 403 if the account has two-factor on and this session hasn't passed it (`{ allowSingleFactor: true }` to skip), 403 if the 18+ age gate blocks (`lib/age-gate.ts`; pass `{ allowAnyAge: true }` to skip), 503 for non-admins while maintenance mode is on unless the handler passes `{ allowDuringMaintenance: true }` (every GET handler must), loads `role`, gives `{ user, role, supabase, admin }`, and turns thrown `ApiFailure(message, status)` into JSON. Other errors are logged under `label` and return a generic 500.
- `withAdmin` / `requireAdminApi` (`lib/admin.ts`) — admin role plus aal2 if the admin enrolled 2FA. Admin pages call `requireAdmin()`; write audit entries with `writeAdminAuditLog`. After the admin check, admin APIs read and write with the service role. Simple admin lists (feedback, reports, announcements, certificates, question bank…) are declared once in `lib/admin-resources.ts` (searchable/sortable columns, writable fields with allowed values, actions) and served by `/api/admin/resource/[resource]` + `components/admin/ResourceManager.tsx`.
- Validation helpers: `readBody`, `textField`, `idField`, `wholeNumber`, `httpsField`, `unwrap`; rate limits via the `consume_account_rate_limit` RPC (`limitRate`).
- Every AI endpoint calls `enforceAiRateLimit` (`lib/ai-guards.ts`: age check, burst + daily limits, Plus allowance) before calling Gemini through `lib/gemini.ts` `askGemini` (model from `GEMINI_TUTOR_MODEL`). Treat lesson/user text in prompts as untrusted data (`untrustedDataBlock`).

**Where content lives.**
- Database: courses, lessons (Markdown + LaTeX rendered with react-markdown/remark-math/rehype-katex), curriculum modules/topics, practice questions, user data.
- Code (`src/data/`): assessments and final tests (`assessments.ts`, `finalTest*.ts`; `finalForCourse` links a course to its final test), lesson quizzes, lesson videos, glossary, masterclass syllabus, videos and quiz/lab content (`masterclassContent.ts`; the owner chose to publish it), resources. Answer keys stay server-side; grading happens in API routes (`lib/assessment/*`), never in the client.
- Certificates: `lib/certificates/*`; a course certificate needs all lessons plus the course's final test if it has one.

**Quantum Lab.** `lib/quantum/` is a plain-TS simulator/engine (also copied into the mobile app — keep it framework-free). Convention: **qubit 0 is the leftmost / most significant bit**. The lab UI (`components/quantum-lab/`) simulates in a web worker; server backends (Qiskit Aer, PennyLane, Cirq, qBraid) go through `/api/quantum-lab/execute` → `lib/quantum/backends/python-runner.ts` → `QUANTUM_API_URL` (header `QUANTUM_API_KEY`). The circuit JSON contract is `quantum-api/CIRCUIT_FORMAT.md`: the engine must be live on Render before the web sends anything new, because an older engine ignores unknown fields and returns wrong results.

**Database migrations** are `supabase/migrations/<timestamp>_name.sql` (timestamps are sequence numbers and may be future-dated). There is no Supabase CLI setup: the owner runs them by hand in the SQL editor, so a feature whose migration hasn't been run must not ship. Write them idempotent (`create … if not exists`, `drop policy if exists` then `create policy`), enable RLS, `revoke` from anon/authenticated then grant only what's needed. Paid content and suspended accounts are enforced with restrictive RLS policies.

**Admin app.** Admins work from the QuantumLearn Admin phone app (`../quantumlearn-admin`), which calls `/api/admin/*` with a Bearer token. In production the web `/admin` pages answer 404 unless `ADMIN_WEB_ENABLED=true` (`lib/admin-attention.ts`); the API stays on. `requireAdminApi` also requires a verified two-factor factor (403 `code: mfa_enrollment_required`; `ADMIN_ALLOW_SINGLE_FACTOR=true` turns that off, e.g. local dev / e2e). App-only routes: `meta` (bootstrap + resource registry), `search`, `users/[id]` (detail via `lib/admin-user-detail.ts`), `users/[id]/account` (password reset, confirm email, reset 2FA), `users/[id]/notes`, `messages` (email / bell / push to people, roles or a college: `lib/admin-messaging.ts`, logged in `admin_messages`), `devices` (admin phone alerts: `lib/admin-alerts.ts`, called from support, feedback, reports, server errors, payments), `enrollments`, `reviews` GET. Migration `20261210000000_admin_app.sql`. Alert `url`s are admin-app paths.

**Platform switches.** `/admin/settings` writes `platform_settings`; `lib/platform-settings.ts` reads them (15 s cache, defaults if unreadable). Maintenance pauses learner writes (`withUser`, or `maintenancePause` from `lib/maintenance.ts` in routes that don't use it); AI, Quantum Lab server runs and practice each have an off switch (`featurePause`); sign-ups can be closed on `/signup`. Only offer a switch in the admin UI if something enforces it.

**Feature flags by env.** Missing config turns a feature off rather than erroring: Google sign-in (`NEXT_PUBLIC_GOOGLE_AUTH_ENABLED`), college SAML SSO (`NEXT_PUBLIC_SSO_ENABLED`), email (`BREVO_API_KEY` + `EMAIL_FROM`), the study-reminders cron (`CRON_SECRET`; schedule in `vercel.json`), Razorpay payments (`RAZORPAY_KEY_ID/SECRET/WEBHOOK_SECRET`), and LTI score sending (`LTI_PRIVATE_KEY`; without it `/api/lti/jwks` lists no keys, but launches still work). Core env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `QUANTUM_API_URL`, `NEXT_PUBLIC_SITE_URL`.

**Payments** (`lib/billing.ts`; pure price/coupon/receipt helpers in `lib/billing-format.ts`): Razorpay Standard Checkout. `/checkout/[productId]` opens Razorpay's window on our page (`components/billing/`); access is granted only by `confirmOrder`, which asks Razorpay itself, never trusting the browser or a webhook's contents. Coupons: `priceWith` does the maths, the `create_order` RPC checks limits under a lock; a coupon covering the whole price grants access with no payment (`payment_method` `coupon`). Razorpay webhook → `/api/billing/webhook`, events `order.paid` and `refund.processed`. Admin coupons: `/api/admin/coupons`. E2E fakes the window with `page.route` on checkout.razorpay.com.

**Premium** (what is locked, and the box that sells it). `lib/offers.ts` `getOffers()` lists products on sale (empty while payments are off); `/api/billing/offers` serves it (browsers may not cache it); `lib/premium-catalog.ts` describes each kind (benefits, colours, button). `components/premium/PremiumHost` (in the root layout) shows the premium box when `openPremium({ kind, courseId?, reason? })` is called; `PremiumLink` opens it instead of following a locked link; `notePremium(data)` opens it from an API answer, and `callApi` plus the AI chats call it. Server errors carry it through `new ApiFailure(message, status, { premium })`. Nothing locks until something is on sale: Masterclass lectures outside `FREE_MODULES` then need the pass (the lecture page sends no video), paid-course lessons send the learner to `/courses?unlock=<id>`, and the AI daily limit offers Plus. The home page's `PremiumSection` and `PremiumBadge` ("Premium" vs "Free") follow what is on sale.

**Plans.** Product kinds `premium` (Premium, ₹299) and `pro` (Premium Pro, ₹799) are 30-day passes (migration `20261219000000_premium_plans.sql` adds them, off sale). Either opens the Masterclass (`has_masterclass`) and every paid course (`can_open_course`); `premium_status(user)` → `lib/premium.ts` `getMembership` says which plan someone holds. Daily AI messages per plan are `AI_PER_DAY` in `lib/premium-catalog.ts` (free 10, Premium 30, Pro 100), applied in `lib/ai-guards.ts` only while a plan is on sale (otherwise the old 300 + Plus extra); college licences and the older Plus count as Pro. The premium box shows both plans side by side (`offersFor`). Members get the premium look: `/api/billing/membership` + `useMembership()` drive the navbar (`data-premium`, gold wordmark, avatar crown), the home page (`PremiumWelcome`, `MemberPanel`) and the dashboard's `MembershipChip`.

**Security headers/CSP** are set in `next.config.ts`. A new external origin (scripts, frames, fetch targets) must be added there or it will be blocked in production.

**Errors and monitoring.** `instrumentation*.ts` + `lib/monitoring/*` record client and server errors (redacted) through the `record_app_error` RPC into `app_errors`, shown in `/admin/errors`.

## Conventions

- New UI uses fill and spacing, not border lines: see `components/ui/Plain.tsx` (`card`, `primary`, `PlainPage`, `Problem`, `Empty`). The admin console builds only from `components/admin/AdminUI.tsx` (borderless too; toasts and confirm dialogs via `useAdminFeedback`, never `window.confirm`).
- Light/dark follows the visitor's system setting, in `src/app/theme.css` (CSS only, `light-dark()`): the palette flips inside "dark-drawn" and "light-drawn" areas, so write a page in one theme and don't use `dark:` variants. Reuse the page/card fills listed there (a new hex fill needs a line in that file); add `ql-always-dark` / `ql-always-light` for photos, video, certificates. Check new pages in both modes.
- User-facing text is plain, short English. API error messages are shown to users as-is, so write them for learners.
- Site-wide contact/operator details live in `src/lib/site.ts` and must match `../quantumlearn-mobile/src/lib/site.ts`. Legal texts live in `src/data/legal.ts` (rendered by `components/legal/LegalDocument.tsx`; run `npm run legal:sync` after editing, and change `policiesUpdated` in `site.ts` for a material change: signed-in learners then get a one-time notice through `lib/policy-notice.ts`).
- When an API route changes shape, check the mobile app's callers (`../quantumlearn-mobile/src/lib/*-api.ts`).
- Commits use conventional messages (`feat(scope): …`), typically one file per commit, pushed to `main` (Vercel deploys from `main`).

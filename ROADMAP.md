# OneSwasth — MVP Roadmap

> **Current status:** P0 ✅ and **P1 ✅** (built locally and in CI; 19 Dec 2026). The cloud deploy (Railway, Cloudflare Pages, Supabase prod) is deferred to **near the end of the MVP, before P8 at the latest** (decided 25 Dec 2026). The v2 design system and the P1 screen rebuild are done and visually checked. **P2 (clinic setup) ✅ is merged. P3 (patients) ✅ is merged.** The refactor and hardening before P4 ✅ is merged (plan: `docs/plans/PRE_P4_REFACTOR.md`). **P4 (queue and visits) ✅ is merged** (#14). **P5 (visit detail and notes) ✅ is merged** (#15). The refactor and hardening before P6 ✅ is merged (#16). The speed pass before P6 ✅ is merged (#17). **P6 (appointments) ✅ is merged** (#21). **P7 (follow-ups and documents) ✅ is built** on `feat/p7-follow-ups-documents` (26 Dec 2026, not merged yet; plan: `docs/plans/P7_FOLLOW_UPS_DOCUMENTS.md`)
> **Next milestone:** M4 Pilot-ready (M1, M2 and M3 are met locally; all three wait for the deploy)

This is the high-level plan for taking OneSwasth from greenfield to a pilot-ready MVP. It says **what** gets built and **in what order**. It does not say **how**: each phase gets its own detailed plan when work on it starts.

Product context is in `PROJECT_SUMMARY.md`. Tech decisions are in `ARCHITECTURE_DECISIONS.md` (finalised 18 Dec 2026), and the schema draft is in `DATA_MODEL.md`. The frozen invariants in `PROJECT_SUMMARY.md` §4 apply to every phase.

## How to use this roadmap

- **Status legend:** ⬜ not started · 🟡 in progress · ✅ done · ⏭️ deferred or moved
- Update the **Current status** line and the phase and item markers as you go.
- When a phase starts, write its detailed plan (data model, API, screens and tests). If the scope changes, edit this file so it stays the source of truth.
- Estimates assume **one developer** working on it full time. Use them to spot drift, not as deadlines. If a phase runs more than 50% over its estimate, stop and re-plan.
- At the start of each phase, check the **Launch track** and the **Open decisions** sections for anything that blocks it.

## Sequencing rationale

1. **Tenancy, auth and audit come first.** Every module depends on clinic scoping, the authorization check order (authenticate → membership → subscription/suspension → clinic-scoped resource → role) and audit logging. All of these are expensive to retrofit.
2. **Queue before appointments.** The walk-in → queue → consult → complete loop is the core value. It also tests the riskiest PRD hypothesis: will receptionists keep the queue updated? A walk-in-only build is enough to demo and shadow-test. Appointments then plug into the existing Visit model through _Confirm Arrival_.
3. **i18n and design tokens start at the scaffold.** Strings are externalised from day one, and the Hindi translation is filled in later.
4. **WhatsApp has a long external lead time** (business verification and template approval). That work starts in P0 on the launch track. The code runs against a stub provider until approval arrives.

---

## Milestones

|     | Milestone                   | Reached at end of | What it proves                                                                                                                                                        |
| --- | --------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟡  | **M1 Walking skeleton**     | P1                | A real user logs into a clinic-scoped, deployed app. Tenancy and auth gating work. _Met locally and in CI; the deployed part waits for the cloud deploy (before P8)._ |
| 🟡  | **M2 A walk-in clinic day** | P4                | Register → queue → consult → complete → Close Clinic Day, end to end. Ready to demo. _Met locally; shadow testing outside this laptop needs the cloud deploy._        |
| 🟡  | **M3 Feature-complete MVP** | P7                | Every in-scope workflow exists (WhatsApp may still use the stub). _Met locally; waits for the cloud deploy._                                                          |
| ⬜  | **M4 Pilot-ready**          | P9                | Hindi, dashboards, hardening, backups, monitoring and a provisioning runbook are in place.                                                                            |
| ⬜  | **M5 Pilot live**           | P10               | 3–5 paying clinics are using it daily.                                                                                                                                |

**Total engineering to M4: about 16–20 weeks.**

---

## Engineering phases

### ✅ P0 — Foundations & decisions (cloud deploy deferred) · 1–1.5 wk

**Goal:** settle the decisions every later phase depends on, and stand up an empty, deployable skeleton.
**Detailed plan:** `docs/plans/P0_SCAFFOLDING.md`

- ✅ Close the open architecture items (the RLS and connection model, region, concurrency, the first-login password flow, the deactivated-user check). See `ARCHITECTURE_DECISIONS.md`
- ✅ Core data model draft in `DATA_MODEL.md` (refine it while writing the Drizzle schema)
- ✅ Conventions: API shape, error format, audit-event design, testing strategy, environments, secrets handling
- ✅ pnpm monorepo: `apps/web`, `apps/api` (API + worker + CLI entrypoints), `packages/shared`, with Biome
- ✅ Root `CLAUDE.md` with the module template and rules, `withClinicTx()`, and `dependency-cruiser` boundary rules (the patients reference module follows in P3)
- ✅ GitHub Actions CI: typecheck, lint, unit and integration tests (local Supabase), OpenAPI drift check, migrations. Both jobs are green on GitHub. Dependabot is configured
- 🟡 Cloud environments (deploy deadline moved to **before P8**): the Supabase staging project (Singapore, Free) with `app` schema, roles and grants lockdown is ✅ and verified (ping, migrations, worker). Railway configs, `.env.example` files and the environments runbook are ✅. Still ⬜: re-run `cli db:ping --as api` against staging on port 6543 (verified on 5432 only; user step), the Supabase prod project, the Railway project (API + worker services) and Cloudflare Pages for the SPA (deferred)
- ✅ i18next scaffold (English and Hindi files, no hard-coded strings)
- ✅ Design tokens from `oneswasth_design_system.md`, plus base components (button, badge, card, table, alert, input, dialog)
- ✅ Post-P0 cleanup and maintenance (docs drift, dependencies and knip, refactors, CI tooling): `docs/plans/P0_CLEANUP.md`

**Exit:** a "hello" API and SPA deploy from `main` to staging, CI is green, and the decisions are written into `ARCHITECTURE_DECISIONS.md`. _Met except the staging deploy, which is deferred (see the cloud environments item)._

### ✅ P1 — Platform core: tenancy, auth, audit · 1.5–2 wk (built 19 Dec 2026, cloud deploy deferred)

**Goal:** every request is authenticated, clinic-scoped and audited.
**Detailed plan:** `docs/plans/P1_PLATFORM_CORE.md` (decisions, per-package implementation notes, deviations)

- ✅ Clinic, user, membership, role and status tables (Active / Deactivated), with `clinic_id` on every clinic-owned row and RLS on
- ✅ Auth middleware in the frozen check order, with backend authorization as the authority
- ✅ Subscription and suspension gating, plus the **Inactive clinic** screen
- ✅ Login with **mobile number + password**, logout and session expiry (Supabase Auth via a derived internal email; no SMS or SMTP)
- ✅ Forced password change at first login (temporary password from the platform admin; the owner never knows it)
- ✅ Change password in Profile. Forgot password = contact support (admin CLI reset). Email/SMS reset is post-MVP
- ✅ Audit-event infrastructure that every later module can call
- ✅ Admin CLI scripts: create clinic, create users (temporary password), reset password, set subscription Active/Inactive, suspend/reinstate (each one audited)
- ✅ App shell: a 240px left rail, role-based nav for Receptionist, Doctor and Owner, and a language switcher (pages are "Coming soon" placeholders until their phase)
- ✅ Profile/Account screen: view your details, change your password, set your language

- ✅ Post-P1 hardening (security review, refactor, cleanup): `docs/plans/P1_HARDENING.md`. Same branch, same PR as P1. **User steps before the first deploy:** re-run the bootstrap on staging and prod, turn on "Require current password when updating" in Supabase Auth, and confirm `TRUST_PROXY_HOPS` against a known client IP on Railway (see the runbook).
- ⏭️ Cloud deploy of P1 (Railway, Cloudflare Pages, Supabase prod): deferred to **before P8**, at your call. M1 was shown locally and in CI.
- ✅ Playwright E2E: deferred here, built in P4
- ✅ UI parity was rebuilt on the v2 design system (see the block below). ✅ The visual side-by-side check against `Designs/wireframe_mvp_v2_legacy/` (then v2) is done.

**Exit (M1):** a clinic created with the CLI, staff who can log in and see their role's empty nav, and an inactive clinic that is blocked. A cross-clinic ID-tampering test fails as expected.
_Met locally and in CI: the cross-tenant, role and pipeline suites pass; the deployed part of M1 waits for the cloud deploy._

### ✅ Engineering standards (between P1 and P2)

**Detailed plan:** `docs/plans/ENGINEERING_STANDARDS.md`; the standards themselves are in `docs/standards/`.

- ✅ Numbered coding standards for backend, API design, web, testing, security, performance, domain and git workflow
- ✅ Biome tightened, and the web code moved into `src/features/<name>/`, both enforced by lint and depcruise
- ✅ Cursor (keyset) pagination contract replaces offset pagination
- ✅ MSW with typed handlers for web tests
- ✅ CI guards: bundle-size budget, PR-title check, PR template
- 🟡 User steps on GitHub: squash merge only, then make the PR-title check required

### ✅ UI foundation (between standards and P2)

**Detailed plan:** `docs/plans/UI_FOUNDATION.md`; the spec is `docs/design/DESIGN_SYSTEM.md`. Branch `fix/ui-parity-roadmap`.

- ✅ Wireframes: v2 is the only reference; v1 moved to `Designs/wireframe_mvp_v1_legacy/`
- ✅ Foundation fixes: 16px root, `rounded` = 8px, `cn()` knows the type tokens, token aliases and layout tokens
- ✅ Primitives (button, field, input, select, badge, count badge, alert, card, table, tabs, dialog, avatar, empty state, segmented control …) and layout (`AuthSplitLayout`, `BrandPanel`, `PageHeader`/`PageBody`, `SideNav*`)
- ✅ `/dev/components` catalog (lazy, dev-only)
- ✅ P1 screens rebuilt on it: login, forced change-password, inactive clinic, shell and rail, profile, coming soon
- ✅ `docs/design/DESIGN_SYSTEM.md`, standards `FE-DS-1` and `FE-DS-2`
- ✅ Visual side-by-side check against v2 done by the user on the local stack (tablet pass stays in P9)

### ✅ P2 — Clinic setup (Owner) · 1–1.5 wk

**Detailed plan:** `docs/plans/P2_CLINIC_SETUP.md` (branch `feat/p2-clinic-setup`)

**Builds on:** the standards above and the `features/` layout. P2 also builds the shared helpers the standards specify but nobody has written yet: `<QueryState>`, `db-errors.ts` and the clinic-timezone formatters.

**Goal:** an owner can configure a clinic until it is ready to operate.

- ✅ Clinic profile
- ✅ Operating hours and holidays
- ✅ Contact and communication settings
- ✅ Manage doctors: profile, weekly schedule, deactivate or reactivate with an **impact preview**
- ✅ Manage the receptionist: one account, deactivate or reactivate
- ✅ Setup and configuration summary or checklist
- ✅ View-only Clinic Settings for the receptionist and doctors

**Exit:** a fresh clinic can be fully configured through the UI, and every change shows up in the audit log. ✅ (`setup-flow.int.test.ts` runs it end to end; the manual walk-through and the visual check are the user's, plan §6.)

Also built: setup mode (an owner works in an inactive clinic), the owner's own name and email edit on Profile, and the activation guard (`clinic:subscription active` needs a complete checklist, `--force` overrides and is audited).

### ✅ v3 Midnight UI (between P2 and P3)

**Detailed plan:** `docs/plans/V3_MIDNIGHT_UI.md`; the spec is `docs/design/DESIGN_SYSTEM.md`. Branch `design/v3-midnight-wireframes`.

- ✅ v3 wireframes are the only reference; v2 moved to `Designs/wireframe_mvp_v2_legacy/`
- ✅ Tokens, fonts and primitives; command bar, stat strip, settings rows, save actions, schedule timeline
- ✅ Navy rail with owner and doctor workspaces; auth, owner setup, doctor detail, profile and view-only clinic settings rebuilt
- ⬜ The user's final visual check (tablet pass stays in P9)

### ✅ P3 — Patients · 1.5 wk

**Detailed plan:** `docs/plans/P3_PATIENTS.md` (branch `feat/p3-patients`, merged as #12)

**Goal:** reliable registration and lookup without duplicates.

- ✅ Full-screen registration (only the name is required; mobile preferred; age or DOB optional with a hint; gender optional)
- ✅ Search by name, mobile or patient ID: partial match, debounced, paginated
- ✅ Possible-duplicate prompt during registration, enforced by the API (never auto-merge or overwrite). A likely same person (same mobile, similar name) asks for one deliberate "different person"; weaker matches are only a hint
- ✅ "Did you mean" with similar names when a search finds nobody, and registration starts with what was typed in the search
- ✅ Patient list (receptionist) and Patient Search (doctor)
- ✅ Shared Patient Profile: Overview tab, with the other tabs filled in by later phases
- ✅ Receptionist edits registration details. A doctor can **suggest a correction**, which reception resolves.
- ⏭️ WhatsApp consent and the patient's reminder channel moved to P7/P8, once the consent wording is settled
- ⬜ User steps: re-run `bootstrap.sql` on staging before deploying P3; visual check and a Hindi read-through

**Exit:** a receptionist registers and finds patients quickly. A likely duplicate is always surfaced.

### ✅ Refactor and hardening (between P3 and P4)

**Detailed plan:** `docs/plans/PRE_P4_REFACTOR.md`. Branch `refactor/pre-p4-hardening`, merged (#13). No change to normal use, the API contract or the schema.

- ✅ Bad input (NUL, broken Unicode, forged cursors) is a 400; slow DB or GoTrue calls end in a 503; floods with bad tokens and on `/health` are limited
- ✅ Shared helpers replace the copies; clinic, staff, patients and platform are split by topic
- ✅ Web: one edit-form, confirm-dialog and load-more composite; one exported component per file
- ✅ Shell tests on MSW; function length is now a lint error

### ✅ P4 — Queue & visits (core) · 3 wk

**Detailed plan:** `docs/plans/P4_QUEUE.md` (branch `feat/p4-queue`, merged as #14)

**Goal:** run a full walk-in clinic day. This is the heart of the product.

- ✅ Visit state machine: Registered → Waiting → Consulting → Completed / Cancelled, with no automatic transitions
- ✅ Walk-in flow: register or find a patient → create a visit (Registered) → add it to a doctor's queue (Waiting)
- ✅ One "Find or add patient" step starts the walk-in flow, and a search result or a duplicate match offers **Use this patient**, which goes straight to the visit (extends P3's search and duplicate panel)
- ✅ A queue per doctor: FCFS, manual up/down reorder, reassign Waiting patients (receptionist only, audited)
- ✅ Mark Consulting (receptionist primary, doctor secondary), which auto-completes that doctor's previous Consulting visit
- ✅ Complete, cancel, and correct a wrong status while keeping the original transition
- ✅ Only one active visit per patient per clinic
- ✅ Concurrency safety on queue and visit changes, so the queue state never corrupts
- ✅ Realtime change signal (no PHI), a live or reconnecting indicator, refetch on reconnect and on tab focus, and a stale-data banner with Refresh
- ✅ Live doctor availability (Available / Delayed / Temporarily Unavailable / Absent). The last two block new assignments.
- ✅ Screens: the receptionist **Queue** and the doctor **My Queue** (read-only plus Mark Consulting) and **My Availability**
- ✅ **Close Clinic Day**: lists unresolved items but never blocks. Previous-day unfinished visits stay visible for reconciliation.
- ✅ Playwright: a walk-in day in two browsers, first login, inactive clinic (locally and in CI)
- ⬜ User steps: visual check and a Hindi read-through; recommended: run `bootstrap.sql` and the migrations on staging once to prove realtime there (runbook §5)

**Exit (M2):** a simulated clinic day with 2 doctors and about 40 walk-ins runs end to end locally and in CI. Concurrent updates from two browsers stay consistent.

### ✅ P5 — Visit detail & consultation notes · 1 wk

**Detailed plan:** `docs/plans/P5_VISIT_DETAIL.md` (branch `feat/p5-visit-detail`, merged as #15)

**Goal:** a record of what happened in each encounter.

- ✅ Shared Visit Detail: facts and notes, with places for documents and follow-up (P7)
- ✅ Consultation notes: the visit's doctor only and optional, with amendments that keep the original, the actor and the time. The receptionist can only view them.
- ✅ Visit History tab on the Patient Profile (doctors see all of the clinic's history)
- ✅ From P3 and P4: Today's visit on the profile, Last visit in the patient lists, the previous visit in My queue, Recently seen in the doctor's search
- ⬜ User steps: visual check and a Hindi read-through

**Exit:** a doctor can add and amend notes on a visit, and the full history is visible.

### ✅ Refactor and hardening (between P5 and P6)

**Detailed plan:** `docs/plans/PRE_P6_REFACTOR.md`. Merged as #16. No change to normal use or the API contract; one migration, permissions only.

- ✅ Responses are never stored by the browser; limits count per user; a lost database is a 503; more fields are redacted from logs
- ✅ The worker has no rights on clinic data until it has a job that needs them
- ✅ One function changes a visit's status, with its history and audit; the queue module is split by topic, with every query in a repo
- ✅ Web: shared hooks, one dialog form, one component per file in queue and visits
- ✅ Integration tests run side by side

### ✅ Speed pass (between the refactor and P6)

**Detailed plan:** `docs/plans/PRE_P6_PERFORMANCE.md`. Merged as #17. No change to the API contract, the database or any workflow.

- ✅ First load 4.5 MB → 0.47 MB: a font with only our icons, and only the parts of Supabase we use
- ✅ Browsers remember CORS checks (2 hours) and built files (7 days)
- ✅ A tab older than the last deploy reloads once by itself instead of failing
- ✅ CI budgets for fonts and total size; icon names and lazy pages are checked
- ⬜ After the first cloud deploy: the speed checks in the runbook (§4)

### ✅ P6 — Appointments · 1.5 wk

**Detailed plan:** `docs/plans/P6_APPOINTMENTS.md` (branch `feat/p6-appointments`, merged as #21)

**Goal:** expected arrivals that feed into the existing queue.

- ✅ Book, edit and cancel an appointment against the doctor's schedule
- ✅ Statuses: Scheduled, Arrived, Completed, Cancelled, No-show. Manual, except that an appointment completes with its visit (decided 26 Dec 2026)
- ✅ **Confirm Arrival** creates a Registered visit. The patient joins the queue only when the receptionist adds them.
- ✅ Changes to a schedule or availability **flag** the affected appointments and never cancel them silently (the hook points are the clinic hours and doctor schedule services built in P2)
- ✅ **Doctor date exceptions** (leave, special days): moved here from P2, they only matter once appointments exist
- ✅ Walk-in check: adding a patient who has an appointment today asks whether they came for it
- ✅ Screens: receptionist **Appointments** and doctor **My Appointments** (read-only)

**Exit:** a mixed day of appointments and walk-ins works, with no automatic priority given to either.

### ✅ P7 — Follow-ups & documents · 2 wk

**Detailed plan:** `docs/plans/P7_FOLLOW_UPS_DOCUMENTS.md` (branch `feat/p7-follow-ups-documents`)

**Goal:** close the loop after a visit, and attach paper records.

- ✅ Follow-ups: create, edit and cancel (doctor and receptionist), active on save, no slot reserved
- ✅ A follow-up is marked Completed when its resulting visit completes
- ✅ Reminder-channel preference: WhatsApp / SMS (preference only) / Phone (manual) / None
- ✅ Screens: receptionist **Follow-ups**, doctor **My Follow-ups**, and the Follow-ups tab on the Profile and on Visit Detail
- ✅ Documents: photo or file upload (phone camera through the browser) to a private bucket, with type and size validation and no DB record if the upload fails
- ✅ Types: Prescription / Medical Report / Other, with a document date and an upload date and the original file kept
- ✅ Short-lived signed URLs issued by the API after authorization
- ✅ Optional visit link (never auto-linked to today's visit), and correction of that link by reception or a doctor, with history kept
- ✅ Replace a file (a new version, the old one kept) and mark a document as entered in error; nothing is deleted (decided 26 Dec 2026)
- ✅ Add to queue asks whether the patient came for their follow-up; an appointment can be booked from one; phone calls are logged
- ✅ Documents tab on the Patient Profile, plus the Prescriptions and Medical Reports sections on Visit Detail

**Exit (M3):** every in-scope workflow is usable end to end on staging. _Met locally and in the browser tests; staging waits for the deploy (before P8)._

### ⬜ P8 — Notifications (WhatsApp) · 1–1.5 wk

**Goal:** asynchronous reminders that can never break a workflow.

- ⬜ Worker process and a pg-boss job queue, with a migration that grants `app_worker` only what the reminders need (it has no rights on clinic tables since `0011`)
- ⬜ Nightly sweep of unconfirmed uploads by the worker (until then: `documents:sweep`)
- ⬜ Provider interface, with a stub or log provider for dev and staging
- ⬜ Patient WhatsApp consent and preferred reminder channel (moved from P3), and consent and opt-out checks before sending
- ⬜ Appointment reminder and follow-up reminder jobs
- ⬜ Communication events and server-side failure logging (no retry engine, no dashboard)
- ⬜ The UI shows "reminder scheduled" and never implies the message was delivered
- ⬜ Real provider integration once the templates are approved (see the launch track)

**Exit:** reminders fire on schedule through the stub. A provider failure never rolls back the action that triggered it.

### ⬜ P9 — Dashboards, Hindi, polish & hardening · 2 wk

**Goal:** something a clinic can rely on without the founders in the room.

- ⬜ Receptionist **Dashboard** and Doctor **Dashboard**
- ⬜ Full Hindi translation, reviewed by a native speaker
- ⬜ Error, empty, loading and Retry/Refresh states everywhere. A failed action is never shown as saved.
- ⬜ Tablet layout pass and PWA install
- ⬜ Security pass: cross-clinic tampering test suite, role-permission matrix tests, dependency audit
- ⬜ Backups: upgrade prod Supabase to **Pro** before the first pilot clinic and confirm daily backups are running (PITR and a restore drill are post-MVP)
- ⬜ Error monitoring and uptime alerts for the API and worker
- ⬜ Usage-metric queries for the PRD activation and usage signals (patients per day, queue updates, consultations completed, follow-ups, documents)
- ⬜ Production environment, plus a runbook for clinic provisioning and support

**Exit (M4):** the production stack is live and a full test clinic has been provisioned from the runbook.

### ⬜ P10 — Pilot · ongoing

- ⬜ Onboard pilot clinics with the CLI and runbook, then train the receptionist and doctors on site
- ⬜ Run a weekly feedback and bug-fix loop. Re-prioritise this roadmap based on what clinics actually do.
- ⬜ Track activation, usage and retention at 30/60/90 days, and whether clinics keep using it **without founder help**

**Exit (M5):** 3–5 clinics are paying and using it on most operating days.

---

## Maintenance checklist (end of every phase)

- `corepack pnpm knip` is clean
- `corepack pnpm audit --prod` reviewed
- `corepack pnpm outdated -r` triaged (Dependabot PRs merged or consciously deferred)
- Merged branches deleted, local and remote
- Doc drift checked: ADR vs runbook vs `.env.example` vs the code
- The finished phase's plan status header updated

_P2 run (20 Dec 2026): knip clean; `pnpm audit --prod` found nothing; outdated: `@hookform/resolvers` 7.0.22→7.0.24, `react-i18next` 18.0.3→18.0.4, `knip` 6.56.2→6.57.0 (patch bumps, deferred to Dependabot), `@types/node` 24→26 and `typescript` 6→7 (major, consciously deferred). Doc drift: ADR §2/§4/§8, DATA_MODEL, DESIGN_SYSTEM, the runbook and CLAUDE.md were updated in the P2 PR._

_P3 run (24 Dec 2026): knip clean; `pnpm audit --prod` found nothing; outdated: minor and patch bumps only (left to Dependabot), plus `@types/node` 24→26 and `typescript` 6→7 (major, still deferred). Doc drift: ADR §2/§3/§8/§12, DATA_MODEL §3, PROJECT_SUMMARY §6, DESIGN_SYSTEM §7–9, FE-STATE-1, the runbook and CLAUDE.md were updated in the P3 branch._

_P5 run (25 Dec 2026): knip clean; `pnpm audit --prod` found nothing; outdated: minor and patch bumps only (left to Dependabot), plus `@types/node` 24→26 and `typescript` 6→7 (major, still deferred). Doc drift: ADR §9 and the module list, DATA_MODEL §1, §5, §6, §10, PROJECT_SUMMARY §4 and §9, DESIGN_SYSTEM §8–9 and CLAUDE.md were updated in the P5 branch._

_P6 run (26 Dec 2026): knip clean; `pnpm audit --prod` found nothing; outdated: minor and patch bumps only (left to Dependabot), plus `@fontsource/*` 5→6, `@types/node` 24→26 and `typescript` 6→7 (major, deferred). Doc drift: ADR §1, §3, §5, §8, §9, DATA_MODEL §1, §2, §4, §5, §10, PROJECT_SUMMARY §4 and §9, DESIGN_SYSTEM §3, §6–9 and CLAUDE.md were updated in the P6 branch._

_Pre-P4 refactor run (25 Dec 2026): knip clean; `pnpm audit --prod` found nothing; outdated: minor and patch bumps only (left to Dependabot), plus `@types/node` 24→26 and `typescript` 6→7 (major, still deferred). Doc drift: ADR §2/§12, the runbook, six standards files, DESIGN_SYSTEM §3 and CLAUDE.md were updated in the branch._

_Pre-P6 refactor run (25 Dec 2026): knip clean; `pnpm audit --prod` found nothing; outdated: minor and patch bumps only (left to Dependabot), plus `@types/node` 24→26 and `typescript` 6→7 (major, still deferred). Doc drift: ADR §2/§4/§12, the runbook, four standards files, DESIGN_SYSTEM §3, the P5 status and CLAUDE.md were updated in the branch._

## Launch track (non-code, runs in parallel)

|     | Item                                                                                                                                                                                                                    | Must finish before        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| ⬜  | Clinic discovery and observation (15–20 GP clinics)                                                                                                                                                                     | P3                        |
| ⬜  | Hands-on review of competitor products                                                                                                                                                                                  | P3                        |
| ⬜  | Prototype testing of the wireframes with real receptionists and doctors                                                                                                                                                 | P4                        |
| 🟡  | Missing wireframes: first-login password (P1: designed in code following `auth_login`; confirm with the designer), owner setup checklist (built in P2 without a wireframe: confirm with the designer), Close Clinic Day | P1 / P2 / P4 respectively |
| ⬜  | WhatsApp: choose a provider (Meta Cloud API or a BSP), business verification                                                                                                                                            | start in P0               |
| ⬜  | WhatsApp: define reminder timing and templates, then submit them for approval                                                                                                                                           | P8                        |
| ⬜  | Legal: privacy policy, terms, the patient-consent approach (DPDP Act), the data-residency stance                                                                                                                        | P10                       |
| ⬜  | Pricing hypothesis and pilot offer                                                                                                                                                                                      | P10                       |
| ⬜  | Recruit 3–5 paid pilot clinics                                                                                                                                                                                          | P10                       |
| ⬜  | Training material and a quick guide (English and Hindi)                                                                                                                                                                 | P10                       |

## Open decisions register

|     | Decision                                                                                                                                                                        | Blocks             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| ✅  | Concurrency strategy for queue and visits: row lock per doctor-day, version column, partial unique indexes                                                                      | P0 (applied in P4) |
| ✅  | RLS and API connection model: `app` schema, non-BYPASSRLS role, `set_config` per transaction                                                                                    | P0                 |
| ✅  | First-login password flow: temporary password from the admin, forced change, support-led reset                                                                                  | P0 (built in P1)   |
| ✅  | Region: Singapore (Supabase + Railway), Supabase Free until pilot then Pro. India residency is deferred                                                                         | P0                 |
| ✅  | Doctor-requested queue priority changes: post-MVP. Doctors can't reorder, reassign or add to the queue                                                                          | P4                 |
| ✅  | QR check-in: out of the MVP                                                                                                                                                     | P6                 |
| ✅  | Unassigned follow-ups: the receptionist's list until someone claims them                                                                                                        | P7                 |
| ✅  | Documents: receptionist and doctor upload and view; any clinic doctor can view; both correct the visit association (history kept); no hard delete, replacement is a new version | P7                 |
| ✅  | Role combinations: the model allows any; MVP allowlist is single roles plus owner + doctor                                                                                      | P1                 |
| ✅  | Session: 2-hour idle timeout on user activity; no absolute cap in the MVP                                                                                                       | P1                 |
| ✅  | Reminder setting: clinic-level, set by the owner                                                                                                                                | P8                 |
| ⬜  | Reminder timing and templates                                                                                                                                                   | P8                 |
| ⬜  | WhatsApp provider                                                                                                                                                               | P8                 |

## Post-MVP parking lot

Not in this roadmap. Only reconsider these if pilot feedback demands them.

- Invitations (WhatsApp and email), self-service password reset (email/SMS), self-service onboarding, platform admin UI, subscription UI
- PITR, off-site backup dumps and restore drills. India data residency (move to Mumbai hosting) if pilots or legal review require it
- Takeover of an ongoing consultation by another doctor (until then: correct it to Waiting, then reassign)
- Multi-clinic users with a clinic switcher (the schema already supports it)
- QR check-in, WhatsApp queue-status notifications
- Doctor-requested queue priority changes (doctors can't reorder the queue in MVP)
- Treating-doctor-only document visibility (MVP lets any clinic doctor view)
- Server-side session limits (absolute cap, Supabase time-box or inactivity)
- Sentry error tracking (API, worker and web)
- SMS and email reminders, a retry engine and delivery dashboard
- Multiple receptionists, multi-branch, an owner-facing activity log, MFA
- Analytics and reporting, export tools, offline-first
- Payments and billing, EMR and digital prescriptions, OCR and AI
- Manual merge of duplicate patients (reception picks the record to keep; the other stays as a pointer to it) and a list of likely duplicates to review
- Auto-merge of duplicates, cross-clinic records, ABDM/ABHA
- Specialty verticals (dental, derm, physio)

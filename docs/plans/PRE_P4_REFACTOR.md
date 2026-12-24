# OneSwasth: refactor and hardening before P4

> **Status:** ✅ built 25 Dec 2026 on `refactor/pre-p4-hardening`, waiting for its PR

## Context

P3 is merged and `patients` is the module P4 (queue and visits) will copy. The codebase is in good shape: lint has no errors (5 length warnings) and tenancy, roles and audit are well enforced. But small helpers are copied between modules, a few files mix several topics, the web edit forms repeat the same shell, and some malformed input or slow dependencies end badly. This fixes that before P4 multiplies it.

**No product change.** Normal user flows, screens, texts, the database schema and the API contract stay the same. Only the responses to malformed input, abuse and outages change (WP1).

**Decisions (24 Dec 2026):** all three security items; refactor API, shared and web; one branch and one PR; light test cleanup plus guardrails.

## Ground rules

- Branch `refactor/pre-p4-hardening` from an up-to-date `main`. First commit saves this plan as `docs/plans/PRE_P4_REFACTOR.md`.
- One commit per work package, each green on the full check list. Ask before pushing or opening the PR.
- The user is sole author: no Claude trailer or attribution line (GIT-AUTH-1).
- `apps/api/openapi.json` and `schema.d.ts` must stay **byte-identical**. No migration.
- Existing test assertions do not change. If one has to, stop and record why in the plan's notes.
- Moves and behaviour changes go in separate commits. Anything larger than planned is noted, not added.

## WP0: Baseline
Recorded on `c32fcc5`, 24 Dec 2026: 531 unit and web tests, 811 integration tests, depcruise 415 modules with 0 violations, 5 lint warnings, initial JS 275.94 kB of 278 kB.

## WP1: Security and robustness (the only behaviour change)
Write each failing test first. The findings below come from reading the code, so the test also confirms them.

**1a. Bad input is a 400, not a 500**
- New `plugins/input-guard.ts`: a `preValidation` hook that refuses NUL characters and unpaired surrogates in any body or query string with `validation_failed`. It covers every future route and runs after auth, so 401/403 still win. The error names the field, never the value.
- `lib/cursor.ts`: `decodeCursor` takes a schema for the sort key. Today a forged cursor can send a non-date to `selectUpcomingDateExceptions`, or a number too big for a Postgres integer to `selectPatients`. Include year `0000` in the tests.

**1b. Time limits**
- `lib/supabase-auth.ts`: `AbortSignal.timeout` of 10 s covering the call and the body read. In `account.service.ts`, an unreachable or 5xx GoTrue becomes 503 `service_unavailable` instead of 500. A timed-out password change stays safe: the must-change flag is only cleared at the end.
- `db/tx-context.ts`: also set `statement_timeout` (10 s) and `lock_timeout` (5 s), transaction-local, in the existing `set_config` statement. This works through the transaction pooler and needs no DB change or user step.
- `plugins/errors.ts`: map Postgres `57014` and `55P03` to 503, and still log them.

**1c. Rate limits**
- Per-route limits replace the global one and run after auth, so bad-token calls to patient search, duplicate check and `/me/password` are unlimited. Add a per-IP ceiling before auth for routes with a per-user limit: 600 a minute, high enough for a clinic sharing one address. Use the plugin's `createRateLimit`, because its normal handler skips a second limit on the same request.
- `/health`: 60 a minute per IP, and concurrent probes share one DB ping.
- New `perUserLimit(max)` helper replaces the copies in `patients.rate-limit.ts` and `account.routes.ts`.

## WP2: Shared helpers
**`packages/shared`**
- Internal `src/contract.ts`: `Version`, `text(max)`, `FullName` and the "at least one field" check, now repeated across `api/clinic.ts`, `staff.ts`, `patients.ts` and `account.ts`.
- `cleanName` moves to `domain/` (DOM-NAME-1), used by patients and account. Add a `DEFAULT_TIMEZONE` constant.

**`apps/api/src/lib`**

| Helper | Replaces |
|---|---|
| `firstRow` | 4 copies of `first` in the repos (platform's returns `null`; align to `undefined`) |
| `assertVersion` | `staleUnless` ×2 and an inline check in patients |
| `foundOr404` | the repeated "no row, throw `not_found`" |
| `hasChanges` | 4 `JSON.stringify(before) !== …` checks and `same` in `audit.diff.ts` |
| `toTimeOfDay` | `hhmm` ×2 |
| `pgErrorOf` in `db-errors.ts` | the duplicate cause-walking in `platform.errors.ts` |

`clinicDateOf(tx, clinicId)` moves from patients to the clinic module's `index.ts`, since P4 needs it too.

Not abstracted: the three idempotent creates. Their replay rules differ, and a shared helper would hide that.

## WP3: API modules split by topic
Follow the `patients.<topic>.ts` naming already in use. Routes and exported behaviour stay the same.
- **clinic:** `clinic.service.ts` (335 lines) keeps profile and settings; hours, date exceptions and mappers get their own files.
- **staff:** `staff.service.ts` (295) becomes doctors, receptionists, membership and mapper files.
- **patients:** `patients.repo.ts` (312) gives up its corrections and duplicates queries; registration leaves `patients.service.ts`; the age rules become a pure, unit-tested file; `toCorrection` moves to the mapper.
- **platform, `supabase-auth.ts`, CLI commands:** split the long factories into top-level functions, and split `createUser` into steps. This clears all 5 lint warnings and one `biome-ignore`.

## WP4: Web
- `lib/form.ts`: `useRequestForm` wraps the form, resolver, clear-on-edit, discard and save state, and submits the **parsed** request, which removes the `as Update…Request` casts.
- `components/EditFormLayout.tsx`: the shared shell of `ContactForm`, `ClinicProfileForm` and `EditPatientForm`. `ProfileDetailsForm` uses only the hook, because its layout differs. `use-doctor-draft.ts` stays as is.
- `components/ConfirmDialog.tsx` for the holiday, doctor and receptionist confirmations; `components/LoadMore.tsx` for the patient and correction lists.
- One exported component per file (FE-COMP-1): split `ClinicSettingsView.tsx` (4 exports) and `RegisterPatientForm.tsx`. Drop the pointless phone casts and the local `DAYS` list (use `WEEKDAYS`).
- Add the new composites to the `/dev/components` catalog (FE-DS-1).

## WP5: Tests and guardrails
- `shell.test.tsx` moves from mocking `lib/api/client` to MSW (TEST-WEB-2), keeping every assertion. Merge the repeated web test helpers.
- `biome.json`: `noExcessiveLinesPerFunction` becomes an error; a declarative table may use a reasoned `biome-ignore`.
- A unit test fails if a route sets a per-user limit without the per-IP ceiling.

## WP6: Docs and close-out
- `CLAUDE.md` module template (topic files, new helpers). Standards: SEC-INPUT-1, SEC-RATE-1, BE-ERR-2, BE-TX-1, FE-FORM-1, API-LIST-1. ADR §2 and §12 (time limits, rate limits), and the runbook's rate-limit note.
- `ROADMAP.md`: add this block and correct P3's "waiting for its PR", since it is merged.
- Maintenance checklist, implementation notes and a before/after metrics table.

## Verification
1. After every WP: `corepack pnpm typecheck`, `lint`, `depcruise`, `knip`, `test`, `check:drift`; for WP1–WP3 and at the end also `test:int` (local DB running).
2. `git diff main -- apps/api/openapi.json apps/web/src/lib/api/schema.d.ts apps/api/db` is empty.
3. Web build and `check:bundle` within 278 kB; the budget is not raised.
4. New WP1 tests: NUL and broken Unicode in a body, forged cursors on each list, a hanging GoTrue stub, a held row lock giving 503, floods with a bad token and on `/health`, and a normal typing rate that is never limited.
5. Read the diff of existing tests: only imports, helpers and the MSW setup may differ.
6. Browser walk-through on the local stack with seeded data: owner edits clinic, contact, hours, a holiday and a doctor; receptionist searches, registers over a duplicate, edits and resolves a correction; doctor suggests one; profile and password change; two tabs for the stale-version reload; one pass in Hindi and at phone width.

## Risks
- **A split drops a rule** (lock order, audit row). Mitigation: move code unchanged first, tidy after; the integration, role and cross-tenant suites cover each route.
- **Limits too tight.** The numbers are named constants in one place. P3 measured every patient call under 50 ms at p95, far from 10 s.
- **Large diff** for one PR, over the GIT-PR-2 guidance. The commits are the review units.

## Noted, not changed
- The CLI trims staff names but does not collapse inner spaces (DOM-NAME-1).
- `resetPassword` calls GoTrue inside a transaction on purpose, so a failure rolls back. WP6 records it as the BE-TX-2 exception.
- Rate-limit counters stay in memory, which is fine for one API instance.
- Out of scope: P4 features, major dependency upgrades, Playwright, the cloud deploy.

## Implementation notes (25 Dec 2026)

**Findings confirmed by the new tests on the old code:** NUL, broken Unicode and forged cursors gave 500; there was no time limit on the DB or on GoTrue; bad-token floods and `/health` were not limited.

**Differences from the plan**
- An unreachable GoTrue is turned into 503 in `plugins/errors.ts`, not in `account.service.ts`. One place covers every route, and the existing service assertions stay as they were. Only the *title* of one test in `account-service.test.ts` changed.
- The ceiling per address is added by the plugin to every route with `perUserLimit`, so it cannot be forgotten. The unit test checks which routes set their own limit and that none switches it off.
- `ClinicDate` refuses the year `0000` in the shared schema, which covers forged cursors as well.
- `CorrectionAlerts.tsx` also had two exported components and was split. `RegisterPatientForm` keeps its own shell: it creates, and has a "done" state.
- Cancel in the holiday and doctor dialogs now also clears an old error, as the close button already did.

**One existing assertion was moved.** In `shell.test.tsx`, "an active clinic … does not ask for the setup status" could never fail: the mock was called with one argument and the assertion expected two. With real requests it failed, because `/setup` reads the status for its own checklist. The rule it meant (the *shell* does not ask) is now checked on `/profile`.

**Still open, on purpose:** a refused DB connection is still a 500, and waiting for a free pool connection has no limit of its own.

**Checked by hand (scripted browser, local stack, a separate test clinic):** forced password change; owner profile, contact, hours, holiday, doctor profile with schedule, doctor and receptionist off and on, stale version in two tabs; reception register, duplicate, search, load more, corrections, profile, password; the doctor's suggestion; Hindi; 390px width; the component catalog. No 5xx and no page errors.

| Metric | Before | After |
|---|---|---|
| Unit and web tests | 531 | 559 |
| Integration tests | 811 | 829 |
| Lint warnings | 5 | 0 (function length is now an error) |
| depcruise | 415 modules, 0 violations | 447 modules, 0 violations |
| Initial JS (budget 278 kB) | 275.94 kB | 275.96 kB |
| `openapi.json`, `schema.d.ts`, migrations | | unchanged |

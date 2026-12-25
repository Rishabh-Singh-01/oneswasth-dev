# OneSwasth: refactor and hardening before P6

> **Status:** ✅ built 25 Dec 2026, waiting for its PR. Branch: `refactor/pre-p6-hardening`. What differs from the plan is in the implementation notes at the end

## Context

P4 (queue) and P5 (visit detail) are merged. The base is sound: every check is green, tenancy, roles, locks and audit are enforced, and no large rewrite is needed. What the two phases left behind is repetition (the same status-change steps in five places, the same dialog form in four), a few files that mix topics, some queries outside the repos, and a handful of security gaps.

P6 (appointments) builds directly on this code: Confirm Arrival creates a visit, and schedule changes flag appointments. So it is worth tidying first.

**No product change.** Screens, texts, workflows and the API contract stay the same. The only behaviour changes are in WP1: response headers, limits, outages, logs and one database permission.

**Decisions (25 Dec 2026)**

| Question | Decision |
|---|---|
| Rate limit | Per user on signed-in routes, with a ceiling per address in front |
| Database | One migration, permissions only: the worker loses access to clinic tables |
| Delivery | One branch, one PR, one or more commits per work package |
| Web scope | Queue, visits, patients and what they share. Account, clinic and staff screens only where they use the same helper |

## Ground rules

- First commit saves this plan. Each commit is green on the fast checks; each work package on the full list.
- Code moves and behaviour changes go in separate commits. Move first, unchanged; tidy after.
- `openapi.json` and `schema.d.ts` stay **byte-identical**.
- Existing test assertions do not change, except the ones named in WP1. If another has to, stop and record why here.
- The user is sole author: no attribution lines (GIT-AUTH-1). Ask before pushing or opening the PR.
- Anything found on the way that is larger than planned is noted, not added.

## WP0: Baseline

Measured on `665507a`, 25 Dec 2026: 671 unit and web tests, 1,132 integration tests (78 s), depcruise 0 violations (585 modules), lint, typecheck and knip clean, `pnpm audit --prod` clean. Initial JS 271.75 kB of 273 kB (from the P5 notes; measure again at the start). Run the browser tests once too.

## WP1: Security and robustness (the only behaviour change)

Write the failing test first for each. **Confirmed** means it was reproduced while planning; the others come from reading the code.

| # | Finding | Fix |
|---|---|---|
| 1a | **Confirmed.** API responses have no `Cache-Control`, so a browser on a shared PC may keep patient data on disk after sign-out | `Cache-Control: no-store` on every response, in `plugins/security.ts` |
| 1b | **Confirmed.** `patientName`, `nameSearch`, `email`, `address` and the clinic phone fields are not redacted if a row is ever logged | Complete the list in `lib/logger.ts`. A unit test takes the text fields of the patient and visit contracts and fails if one is neither redacted nor on a short, reasoned safe list |
| 1c | All signed-in requests from a clinic share 300 a minute, and live updates make every open screen re-read after each change | Default for non-public routes: 300 a minute **per user**, after sign-in. The ceiling per address before sign-in goes from 600 to 1,200, because all routes now count towards it. Public and unknown routes keep 300 per address. Routes with a stricter limit keep it |
| 1d | **Confirmed.** A refused database connection is a 500; it should be "try again" | Map connection failures to 503 `service_unavailable` in `db-errors.ts`, still logged |
| 1e | **Confirmed.** Bodies up to 1 MiB are accepted; the largest real one (a 5,000-character note) is about 30 kB at worst | `bodyLimit` 64 KiB. P7 uploads set their own |
| 1f | The worker's database role can read and change every clinic table, including notes, but only runs a heartbeat | Migration `0011_worker_least_privilege.sql` revokes its rights on `app` tables, and `bootstrap.sql` stops granting them by default. P8 grants back exactly what reminders need |
| 1g | In `lib/realtime.ts`, if reading the session fails while joining, nothing handles it: live updates would stay off until a reload | Handle the failure and try again when the network returns or the user presses Refresh |

**Trade-off in 1c:** one address may now send 1,200 bad tokens a minute, up from 300 on most routes. Such a request is refused before it reaches the database, and sign-in itself is limited by Supabase, so this is acceptable.

**Tests that change on purpose:** `rate-limit.test.ts` (which routes have a limit of their own) and `grants-rls.int.test.ts` (the worker's default rights).

**User step:** migrate staging. _(Corrected: no bootstrap re-run is needed, see the notes.)_

## WP2: Shared contracts

- `contract.ts`: one `Instant` (now defined in both `api/queue.ts` and `api/visits.ts`).
- Export the text limits next to their schema (`REASON_MAX`, `NOTE_MAX`, `NAME_MAX`, …) and use them for `maxLength` in the web forms in scope, which repeat 120, 200, 300, 500 and 5000 by hand.
- `domain/visit.ts`: `OPEN_VISIT_STATUSES`, now a mutable list inside the queue's repo.

## WP3: API

**One way to change a visit's status.** Updating the row, adding to the status history and writing the audit row are repeated in start, end, correct, resolve-earlier and add-to-queue. One `applyStatus(tx, ctx, visit, change)` does all three, so P6 cannot forget one. The order of events and every audit action stay as they are.

**Queue module by topic**

| Today | After |
|---|---|
| `queue.changes.ts` (status fields, events, positions, access, signal) | `queue.status.ts` (`fieldsFor`, pure and unit-tested, and `applyStatus`), `queue.access.ts`, `queue.signal.ts`; positions move to `queue.order.ts` |
| `queue.repo.ts` (275 lines) | visits stay; `queue.doctors.repo.ts` (doctors, availability); `queue.events.repo.ts` |
| Queries inside `queue.day.ts` and `queue.locks.ts` | `queue.day.repo.ts` and `queue.locks.repo.ts`. `queue.locks.ts` keeps the lock order and its rules (BE-LAYER-4) |
| `queue.visits.ts` (236 lines) | `queue.visits.ts` (create, add to queue) and `queue.earlier.ts` (visits left open) |

**Small helpers**

| Helper | Replaces |
|---|---|
| `ownDoctorIdOf(tx, ctx)` | the repo function that `queue/index.ts` exports, and 5 repeated lookups |
| `idInUse()` | 7 copies of "The id is already in use" |
| `selectDoctor` | `selectDoctors(…)[0]`, 4 times |
| one patient-exists check | `selectPatientId` in both the queue and visits repos |
| one query in `clinicDateOf` | two round trips on almost every request |

**Left alone on purpose:** the idempotent creates (their replay rules differ), and the "open transaction, read the date, lock" opening of each command, because the lock order should be readable in place.

## WP4: Web

- **Shared hooks:** `useHasRole(role)` (4 copies), `useOffline()` (7), and one `useClinicTime()` in `auth` for the timezone and formatting used by the queue, visits and patients (3 copies). `minutesSince` moves to `lib/format.ts` (2 copies).
- **One dialog form:** `components/DialogForm.tsx` holds the form, error alert and footer that Cancel, Correct, Reassign and Add to queue each repeat.
- **One way to follow a command:** `whenSaved` moves to `lib/`; the complete button and the note draft use it instead of their own version.
- **Data stays on screen:** the "show data, otherwise `QueryState` with an empty child" pattern (10 places) becomes an option of `QueryState`. This includes a few setup pages, because it is the same helper.
- **One exported component per file** (FE-COMP-1): split `ClinicDay.tsx` and `TodayVisit.tsx`. Move the current-patient card out of `MyQueueView.tsx`.
- **Clearer names:** `useTodayVisit` (the visit being created during registration) becomes `useRegistrationVisit`, so it is not confused with `useTodayVisitOf`.
- **Casts:** remove `as QueueVisit` in `DoctorQueuePanel.tsx`, and parse the duplicate probe with its schema instead of casting it (GEN-TYPE-3).
- New composites go into the `/dev/components` catalog (FE-DS-1). The bundle budget is **not** raised; only about 1.2 kB is free.

## WP5: Tests and guardrails

- depcruise `module-queries-in-repos`: only `*.repo.ts` files in a module may import `db/schema` (type imports allowed). Only two files break it today, and WP3 fixes both.
- depcruise: a module's `index.ts` may not export from a repo.
- Unit tests for `fieldsFor` and `applyStatus`, including a table of every allowed status change with its history and audit row.
- Integration tests run one file at a time. Check which files share state, then try running independent groups side by side. Adopt it only if five runs in a row are green (TEST-STYLE-3); otherwise leave it.

## WP6: Docs and close-out

- `CLAUDE.md` (queue files, new helpers, limits), ADR §2, §10 and §12, `backend.md`, `frontend.md`, SEC-RATE-1, a new rule for `no-store`, and the runbook (bootstrap re-run, worker rights, limits).
- `ROADMAP.md`: add this block, correct P5's "waiting for its PR" (merged as #15), and add "grant the worker what reminders need" to P8.
- Maintenance checklist, implementation notes and a before/after table here.

## Order

WP1 → WP2 → WP3 → WP4 → WP5 → WP6. WP3 and WP4 do not depend on each other. If time runs short, WP1 and `applyStatus` matter most for P6.

## Verification

1. Each work package: typecheck, lint, depcruise, knip, unit and web tests, `check:drift`; integration tests for WP1–WP3 and at the end.
2. `git diff main -- apps/api/openapi.json apps/web/src/lib/api/schema.d.ts` is empty. The only change under `db/` is `0011` with its journal entry, and the bootstrap grants.
3. The queue concurrency suite passes five times in a row after WP3.
4. Migration and bootstrap on an empty database (CI does this) and on the existing local one. The worker still starts and beats.
5. Web build and `check:bundle` within 273 kB; browser tests pass.
6. Read the diff of existing tests: only imports, helpers and the assertions named in WP1 may differ.
7. By hand on the local stack: a walk-in day with reception and a doctor side by side (add, move, reassign, start, undo, correct, cancel, close and reopen the day), a note and an amendment, an offline save, Hindi, and phone width.

## Risks

- **A move drops a rule** (lock order, history or audit row). Moves are separate commits, and the queue, concurrency, role and cross-tenant suites cover every command.
- **The per-user limit is not applied to a route.** A unit test walks all routes and checks that each one has a limit and the ceiling.
- **The PR is large.** The commits are the review units, as in the pre-P4 refactor.

## Noted, not changed

- Waiting for a free database connection has no limit of its own.
- Rate-limit counters are in memory: fine for one API instance.
- Someone deactivated while connected may receive live signals until their token is renewed. Signals hold ids only.
- Out of scope: P6 features, major dependency upgrades (`typescript` 7, `@types/node` 26), the cloud deploy.

## Implementation notes (25 Dec 2026)

**Findings confirmed by the new tests on the old code** include the worker's rights: `app_worker` could read `consultation_notes`.

**Differences from the plan**
- **Body limit 128 KiB, not 64.** An existing test sends 100 KB of nested JSON and expects a 400. With 64 KiB it would get a different answer, so the limit moved and the assertion stayed.
- **No bootstrap re-run for the worker's rights.** Migration `0011` runs as `app_owner` and also removes the default grants for new tables.
- **Unknown routes are not limited**, before or after this work: the limits attach to registered routes. The plan said they keep 300 a minute.
- The rate-limit package counts per route, so the limit shared by all of a user's routes is built in `plugins/rate-limit.ts`.
- `applyStatus` takes several changes at once, because starting a consultation can also complete the previous one.
- Integration files now run side by side, four at a time (five green runs in a row).

**Existing tests that changed:** the ceiling in `rate-limit.test.ts` (600 to 1,200), as planned. Not named in WP1: `clinic-date.int.test.ts` calls the new query through its helper, because `clinicToday` is gone; its assertions are the same. Everything else is imports, setup or additions.

**Checked by script in a real browser, on the local stack:** the browser tests (a walk-in day with reception and doctor side by side, notes and an amendment, offline, first login, inactive clinic), then reassign, cancel, correct, add and suggest a correction, with their empty-field messages; Hindi; 390px width. No 5xx, no page errors, `no-store` on every API response. The worker starts and beats with its reduced rights.

**Not checked:** the migrations on an empty database (CI does this) and anything on hosted Supabase.

| Metric | Before | After |
|---|---|---|
| Unit and web tests | 671 | 718 |
| Integration tests | 1,132 in 78 s | 1,134 in 20 s |
| depcruise | 585 modules, 0 violations | 602 modules, 0 violations, 2 new rules |
| Initial JS (budget 273 kB) | 271.75 kB | 271.83 kB |
| `openapi.json`, `schema.d.ts` | | unchanged |
| Migrations | | one, permissions only (`0011`) |

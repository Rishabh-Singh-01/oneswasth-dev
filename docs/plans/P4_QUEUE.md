# OneSwasth: P4 queue and visits plan

> **Phase:** P4 Queue & visits (core) · **Status:** ✅ built 25 Dec 2026, waiting for its PR
> **Branch:** `feat/p4-queue`, cut from an up-to-date `main`. **All P4 work, starting with this plan, goes on this one branch**: at least one commit per work package, one PR at the end (squash merge). Push and open the PR only after asking the user.
> **Saved as:** `docs/plans/P4_QUEUE.md` (the first commit on the branch).
> **Sources of truth:** `PROJECT_SUMMARY.md` §4 (1–9, 16, 17), §7 · ADR §2, §3, §5, §8, §9, §11 · `DATA_MODEL.md` §2, §5 · `CLAUDE.md` · `docs/standards/*` · `docs/design/DESIGN_SYSTEM.md` · v3 wireframes `receptionist_queue`, `doctor_my_queue`, `doctor_my_availability`, plus the queue parts of `receptionist_patient_list`, `receptionist_patient_registration`, `shared_patient_profile` and the close-day dialog in `receptionist_dashboard`.
> **Exit (M2):** a simulated clinic day with 2 doctors and about 40 walk-ins runs end to end **locally and in CI**, and updates from two browsers stay consistent.

## Context

After P3 a clinic can be set up and patients registered, but nobody can be queued: `/queue`, `/my-queue` and `/my-availability` are "Coming soon" and there is no visit table. P4 builds the core loop (walk-in → queue → consult → complete → close the day). P5 (visit detail), P6 (Confirm Arrival) and P7 (follow-ups) all build on its Visit model. It also brings the first realtime channel and the first Playwright tests.

## 0. Ground rules

- All CLAUDE.md hard rules apply. Read the area's standards before writing code; cite rule IDs in commits and the PR.
- **The user is the sole commit author: no Claude trailer or attribution line** (GIT-AUTH-1).
- Every WP ends green on `typecheck`, `lint`, `depcruise`, `knip`, `test`, `check:drift`; from WP2 also `test:int`. Run `corepack pnpm gen` with every route change.
- Anything bigger than planned goes under *Implementation notes*: take the smallest safe option or ask.

## 1. Decisions

**Taken with the user (25 Dec 2026):**

| Topic | Decision |
|---|---|
| Open visit from an earlier day | **Resolved in the same step.** The Add to queue dialog shows the old visit and asks Completed or Cancelled, then adds today's. One active visit per patient per clinic stays (invariant 4). |
| Takeover of an ongoing consultation | **Post-MVP.** Changes invariant 8 and the frozen workflow §8.5. Meanwhile: correct to Waiting, then reassign. |
| Corrections | **A fixed list** (§2), not any-to-any. |
| Availability | **Starts as Available each clinic day.** A status counts only for the day it was set. |
| Walk-in | **"Add to queue" is one click** (visit created and queued). A second choice, **"Not yet"**, records the arrival only (Registered), with the doctor optional. |
| After closing the day | **Adding patients is blocked until reception clicks Reopen day.** Work on visits that already exist stays possible. |
| Cloud deploy | **Later, near the end of the MVP.** Not needed for P4. Consequences in §7. |

**Technical decisions** (recorded in the ADR and DATA_MODEL in WP9):

| Topic | Decision | Why |
|---|---|---|
| Consulting per doctor | Unique per **queue day**, not per doctor (differs from DATA_MODEL). | With one index per doctor, yesterday's unfinished consultation would block today's first patient or be silently auto-completed, which the workflow forbids. |
| Queue position | `EXCLUDE USING btree (queue_day_id WITH =, position WITH =) WHERE (status = 'waiting') DEFERRABLE INITIALLY IMMEDIATE`. A swap is **one** `UPDATE`. | Postgres cannot defer a partial unique index, so DATA_MODEL's version cannot be built. Drizzle has no exclusion constraint: hand-written in the migration. |
| What people see | `#` is the row's rank, never `position`. Gaps and negative positions are fine. | A corrected visit goes to the front as `min - 1`; nothing is renumbered. |
| Lock order | `visit_counters` (create, add to queue, close, reopen) → `doctor_queue_days` in id order → visits. | BE-TX-3. The counter row serialises creates and "close vs add" races per clinic. |
| Stale screens | Every command sends `expectedVersion`. Start consulting also sends `expectedConsultingVisitId` (or null); move sends the neighbour's id. A mismatch is 409 `stale_version`. | If the doctor and reception both press "next", the second press must not complete the patient who just went in. |
| Position and versions | A move does not bump `version`. | Quick repeated moves would fail, and the neighbour check already protects them. |
| Realtime | Two narrow functions in a new private schema `live`, created by `bootstrap.sql` (§4). | Checked locally: `app_api` has no rights on `realtime`, and `realtime.send` turns every failure into a warning. |
| Visit number | Per clinic from `visit_counters`, first is `VIS-1001`. | The wireframes mix `V-` and `VIS-`. |
| Reason for visit | Optional, up to 200 characters. Never in audit rows or logs. | It is in the wireframes; it is health data. |
| Optimistic UI | Only for move up/down, with rollback. Everything else waits for the server. | A failed action is never shown as saved (invariant 17). |

## 2. State machine (`shared/src/domain/visit.ts`, DOM-STATE-1)

| Action | From → to | Who | Rules |
|---|---|---|---|
| Add to queue | registered → waiting | reception | Doctor active and not Temporarily unavailable/Absent; day open; goes to the end |
| Start consulting | waiting → consulting | reception, that doctor | Auto-completes the doctor's current visit **of the same queue day** (`auto` event) |
| Complete | consulting → completed | reception, that doctor | |
| Cancel | registered, waiting → cancelled | reception | Optional reason |

**Corrections (reception only, `is_correction`, original event kept):**

| Correction | Rules |
|---|---|
| consulting → waiting | Front of the queue. Optionally reopens the visit this start auto-completed, if nothing has changed on it since |
| completed → consulting | Only if that doctor has nobody consulting |
| cancelled → the status it had before | Not if the patient has another active visit. A visit that was waiting goes to the end |
| consulting or completed → cancelled | |
| waiting → completed | **Earlier days only** (seen, but never marked) |

Visits of an earlier day can only be moved to Completed or Cancelled. They never re-enter a queue.

## 3. Data model

`apps/api/src/db/schema/visits.ts` → one generated migration with RLS and grants appended, as in `0008_patients.sql`.

- **`visit_counters`**: `clinic_id` PK, `last_number`.
- **`doctor_queue_days`**: `id`, `clinic_id`, `doctor_id`, `clinic_date`; unique `(doctor_id, clinic_date)`. Created on first use.
- **`visits`**: as DATA_MODEL §5, with `visit_number`, `reason?`, `doctor_id` **nullable while registered**, `created_by`, `updated_by?`. `visit_type` has both values; `appointment_id` arrives in P6.
  - Composite FKs on `(clinic_id, …)` to patients, doctor profiles and queue days.
  - Unique `(clinic_id, id)` and `(clinic_id, visit_number)`; partial unique `(clinic_id, patient_id)` where waiting/consulting; partial unique `(queue_day_id)` where consulting; the position constraint above.
  - Checks: waiting has a position and a queue day; consulting and completed have a doctor.
  - Indexes: `(clinic_id, clinic_date)`; `(clinic_id, clinic_date)` where status is open.
- **`visit_status_events`** (append-only): DATA_MODEL columns plus `cause_event_id?`, which links an auto-complete to the start that caused it.
- **`visit_queue_events`** (append-only): reorder and reassign.
- **`doctor_availability`**: DATA_MODEL columns plus `clinic_date`. The effective status is the row's if its date is today, else `available`.
- **`clinic_day_closures`**: `id`, `clinic_id`, `clinic_date`, `closed_by`, `closed_at`, `unresolved_snapshot` (ids and counts only), `reopened_by?`, `reopened_at?`. Partial unique `(clinic_id, clinic_date)` where not reopened. Closing again adds a row.

## 4. Realtime

- **`live.signal(entity, id, doctor_id)`**: security definer, executable by `app_api` and `app_worker` only. It builds the topic from `app.current_clinic_id()`, so a caller cannot signal another clinic, and calls `realtime.send(..., private => true)`. Called inside the business transaction, so a rollback sends nothing. Payload: ids only (PERF-RT-1).
- **`live.can_join(topic)`**: security definer, executable by `authenticated` only. True for `clinic:<id>` when `auth.uid()` is an active user with an active membership in an active, unsuspended clinic. Used by one SELECT policy on `realtime.messages`. There is no INSERT policy, so browsers cannot broadcast.
- Both have `search_path = ''`. They are the **one exception** to the ADR's "no security-definer function" rule: the alternative is opening the `app` schema to `authenticated`. The ADR entry says so.
- **Failures must be visible:** `initDb` gets an `onnotice` that logs `realtime.signal_failed` without the payload.
- **Web:** `lib/realtime.ts` owns the channel; `app/shell/LiveUpdates.tsx` subscribes, invalidates query keys, and refetches on reconnect. Focus refetch already exists. A small store gives `live | reconnecting | offline`. After about 5 s without a connection the stale banner with Refresh shows. Logout removes the channel. No polling.

## 5. API (`/v1`, new module `modules/queue`, contracts in `shared/src/api/queue.ts`)

| Route | Roles | Notes |
|---|---|---|
| `GET /queues/today` | receptionist | One call for the screen: clinic date, server time, doctors (availability, consulting, waiting in order), arrived-not-queued, earlier open visits, completed count, closure |
| `GET /queues/mine` | doctor | The same shape for the caller's own queue |
| `POST /visits` | receptionist | `{ id, patientId, doctorId?, reason?, addToQueue, resolveEarlier? }`; 201, replay 200; 409 `duplicate_active_visit`, `doctor_unavailable`, `clinic_day_closed` |
| `POST /visits/{visitId}/add-to-queue` · `/move` · `/reassign` · `/cancel` · `/correct` | receptionist | Reassign: Waiting only, to an available doctor, at the end |
| `POST /visits/{visitId}/start-consulting` · `/complete` | receptionist, doctor | A doctor on another doctor's visit → 403 |
| `GET /doctor-availability` | any role | The owner may view it (PROJECT_SUMMARY §7) |
| `POST /doctors/{doctorId}/availability` | receptionist, doctor | A doctor for another doctor → 403. Locks today's queue day, so it cannot race an assignment |
| `GET /clinic-day` · `POST /clinic-day/close` · `POST /clinic-day/reopen` | receptionist | Close is never refused because of open items |

- **New problem code:** `clinic_day_closed` (409). `duplicate_active_visit` and `doctor_unavailable` already exist.
- While closed, only `POST /visits` and `/add-to-queue` are refused.
- A second visit for a patient who is already Registered today is also `duplicate_active_visit`.
- **Audit:** `visit.registered`, `.queued`, `.consulting_started`, `.completed`, `.cancelled`, `.corrected`, `.reordered`, `.reassigned`, `doctor.availability_changed`, `clinic_day.closed`, `.reopened`. No reason or note text.
- `GET /doctors/{doctorId}/deactivation-impact` gains `waitingVisits` and `consultingVisits`. A deactivated doctor's queue stays on the board while it has open visits, and takes no new ones. Dependency: `staff` → `queue`, never back.

## 6. Work packages (in order)

### WP0: Branch and plan
`git switch main && git pull && git switch -c feat/p4-queue`. Save this plan. ROADMAP: P4 🟡, the deploy moved, M2's exit reworded. Record the baseline (tests, bundle, depcruise). Commit `docs(p4): queue and visits plan`.

### WP1: Shared contracts and domain
`domain/visit.ts` (statuses, transition and correction tables, `formatVisitNumber`), `domain/availability.ts` (`blocksAssignment`), `api/queue.ts`, the new problem code, i18n namespace `queue` (en + hi). Unit tests cover every status pair, including the refused ones.

### WP2: Schema, migration, bootstrap
§3 and §4's SQL. Extend `grants-rls` and `platform-rls` tests and `TENANT_TABLES`. New `realtime.int.test.ts`: a commit writes a message, a rollback writes none, `app_api` cannot insert directly, and `can_join` refuses another clinic, a deactivated user and a malformed topic.

### WP3: Queue module, core commands
Files by topic: `queue.board.ts`, `queue.visits.ts` (create, add), `queue.progress.ts` (start, complete, cancel), `queue.order.ts` (move, reassign), each with its routes, plus `queue.locks.ts`, `queue.repo.ts`, `queue.mapper.ts`. Reuse `withClinicTx`, `recordAudit`, `clinicDateOf`, `foundOr404`, `assertVersion`, `actorOf`, `mapDbError` (extended with `23P01`), and the counter pattern of `registerPatient`.
Role-matrix rows and cross-tenant fixtures (including foreign `patientId` and `doctorId` in bodies) land with each route.

### WP4: Availability, corrections, closing, impact counts
`queue.availability.ts`, `queue.corrections.ts`, `queue.day.ts`; the staff impact change.

### WP5: Concurrency and the simulated day
- `queue-concurrency.int.test.ts`: parallel start consulting, move, reassign in both directions, add vs close, add vs Absent, and duplicate creates. After each: one consulting per queue day, one active visit per patient, no duplicate positions, no deadlock.
- `clinic-day.int.test.ts`: 2 doctors, 40 walk-ins, mixed actions, close, reopen, close; then the next day with leftovers.
- Measure the board and commands with 20,000 past visits against PERF-API-1; record `EXPLAIN`.
- `db:seed`: a half-run day for the demo clinic, through the services.

### WP6: Web foundations
- **Bundle first:** 275.96 of 278 kB is used, so new texts will not fit. Load the inactive language on demand and measure. The budget is not raised.
- `lib/realtime.ts`, `LiveUpdates`, the live indicator and stale banner, `lib/use-now.ts` (waiting times, corrected with the server time), Toast and `SpotlightCard` (specified in DESIGN_SYSTEM §7), an optional count on `SideNavItem`. Add the new pieces to `/dev/components`. Extend the fake Supabase client in `test/app.tsx` with a channel.

### WP7: Reception screens
- **`/queue`**: doctor tabs in the URL, stat strip, a panel per doctor (availability select, consulting band, waiting table with Move, Mark consulting, Reassign, Cancel, Correct status), "Arrived, not in a queue", "Earlier days" with Completed/Cancelled, Close clinic day and the closed banner with Reopen day. Toast Undo for Mark consulting and Cancel uses the correction command.
- **`/queue/add`** ("Find or add patient"): `PatientFinder` with a row action, then `AddToQueueDialog` (doctor, reason, Not yet, the earlier-visit question).
- **Use this patient** on search results and duplicate matches; Add to queue on the patient list and profile. Features stay isolated: pages pass these in as render props (FE-LAYOUT-1).
- **Registration** gets the "Today's visit" section. It is two calls, patient then visit. If the second fails, the page says the patient is saved and offers a retry of the visit only.

### WP8: Doctor and owner screens
`/my-queue` (spotlight with Complete, waiting list with Mark consulting), `/my-availability` (radio cards plus the read-only `ScheduleTimeline`), availability badges on the owner's doctors list, the new counts in `DoctorStatusDialog`. Web tests for WP7–WP8 on MSW: roles, 409 paths, rollback of a failed move, offline and stale states, closed day.

### WP9: E2E, docs, close-out
- **Playwright** (`apps/web/e2e`, dev dependency; browsers kept inside the project with `PLAYWRIGHT_BROWSERS_PATH=0`), and a CI job on the local Supabase stack. Specs: the walk-in day with reception and doctor in two browsers, login with forced password change, the inactive clinic.
- **Docs:** ADR §2, §3, §5, §11; DATA_MODEL §2, §5; PROJECT_SUMMARY §4 (8, 16), §8, §9; DESIGN_SYSTEM §6–9; ROADMAP (P4, takeover in the parking lot, deploy); CLAUDE.md (module list, lock order); the runbook (§7 below). Maintenance checklist, implementation notes, before/after metrics.

## 7. Deploying later: what it means

Nothing in P4 needs the cloud, so building can continue. Known costs:

- **Realtime is only proven locally.** Hosted Supabase may differ in rights on `realtime.messages`. **Recommended small step (user, no Railway needed):** run the new `bootstrap.sql` and the migrations on the existing staging Supabase project, then point a local API and web at it once.
- **The transaction pooler (port 6543) is still untested** with real load, as are proxy hops, CORS and the CSP's websocket rule.
- **First deploy gets bigger**, with P1–P4 or more at once. Suggested latest point: **before P8**, since real WhatsApp sending needs a running worker. It is mandatory before the P10 pilot.
- On the first deploy: run `bootstrap.sql` before the migrations, and turn off public channel access in the Realtime settings.

## 8. Verification

1. `corepack pnpm typecheck && corepack pnpm lint && corepack pnpm depcruise && corepack pnpm knip && corepack pnpm test && corepack pnpm check:drift`, then the web build and `check:bundle`.
2. `corepack pnpm db:bootstrap && corepack pnpm db:migrate && corepack pnpm test:int`, each of the first two run twice. `db:reset` wipes local data: ask first, otherwise CI covers the empty database.
3. The Playwright suite, locally and in CI.
4. Browser walk-through (`db:seed`, `dev`), reception and doctor side by side:
   - Add a walk-in, reorder, reassign, mark consulting; the doctor's screen updates without a reload.
   - Both press "next" together: one wins, the other sees the current state.
   - Mark the wrong patient, correct it, and the previous visit reopens.
   - Set Absent: adding is refused, waiting patients stay.
   - Go offline: the banner shows and nothing looks saved. Back online: the list refreshes.
   - Close with open visits, try to add, reopen, add.
   - A patient with an open visit from yesterday is resolved in the dialog.
5. The API log and realtime payloads hold no names or reasons; `audit_events` has a row per change.
6. Side-by-side with the wireframes and a Hindi check (the user's).

## 9. Risks

- **Realtime silently failing.** Mitigated by the logged warning, the tests in WP2, and refetch on focus and reconnect.
- **Work past midnight.** Open visits move to "Earlier days" at midnight in the clinic's timezone and cannot return to a queue. Accepted for GP clinics; noted for the pilot.
- **Reopen adds a gate** the workflow doc warned against. Kept to one click, offered where the refusal appears.
- **A large PR**, over GIT-PR-2's guidance, as in P2 and P3. Commits are the review units.

## 10. Out of scope

Takeover of a consultation, doctor-requested priority, patient-facing tokens → post-MVP. Visit detail, notes, history tab → P5. Confirm Arrival, appointments, date exceptions → P6. Follow-up links → P7. Dashboards → P9 (until then Close clinic day lives on the Queue screen).

## Implementation notes
**WP0 (baseline, 25 Dec 2026).** 829 integration tests, depcruise 0 violations (447 modules), lint and knip clean, initial JS 275.96 kB of 278 kB.


**Built 25 Dec 2026.** WP1–WP9 are done on `feat/p4-queue`.

**Deviations and choices made while building**

- API:
  - There is no `GET /clinic-day`: the board carries the closure.
  - `move` has a direction as well as the neighbour's id.
  - `visits` also stores `cancelled_from` and `replaced_visit_id`, which the corrections need.
  - `QueueVisit` has `doctorName`, and the board has a `finished` list instead of a completed count, so a finished visit can be corrected.
  - A `registered` visit of an earlier day does not block a new one. `resolveEarlier` also works for "Not yet".
  - Correcting back to Waiting is allowed while the doctor is absent: the patient was already theirs.
- Realtime: any signal refetches all queue data (signals that arrive together cause one refetch). The web does not read the payload. `initDb` got an `onWarning` hook for failed signals.
- Web:
  - Changes fail at once when offline, and are never sent later.
  - Doctors get no Undo, because corrections are reception's.
  - After a design review (25 Dec 2026) the screens were aligned with v3, and what had been built without a drawing was drawn and approved: `DESIGN_SYSTEM.md` §9, "Added to the wireframes after P4". Undo now also covers Mark completed, a move and a reassignment.
  - A wait counts as long from 30 minutes.
  - English stays in the bundle; Hindi is downloaded when used. The budget was **lowered** to 273 kB.
- E2E: runs as steps of the CI integration job, not as a job of its own, because it needs the same database setup. The test data comes from a small API process (`apps/api/test/e2e/serve-data.ts`), since the web may not import API code.

**Metrics**

| | Before (`main`) | After |
|---|---|---|
| Unit and web tests | 531 (24 Dec) | 631 |
| Integration tests | 829 | 1,064 |
| Browser tests | none | 3 (about 12 s, with the build) |
| Initial JS, gzip | 275.96 kB of 278 | 269.81 kB of 273 |

With 20,000 past visits in one clinic (local, p95): add a patient 17.8 ms, board 6.9 ms, move 9.4 ms, start consulting 8.5 ms. The targets are 300 ms for reads and 500 ms for writes.

**Verification (§8).** Items 1–3 pass locally; the CI run waits for the push. Item 4 is covered by the browser spec, except reassign and the visit left open from yesterday, which the integration and web tests cover. Item 5: realtime messages in the local database hold ids only, and every `recordAudit` call in the module was read: ids, statuses and counts, no names or reasons. Not done: an empty-database run (`db:reset` wipes local data; CI does it), and item 6, the user's visual and Hindi check.

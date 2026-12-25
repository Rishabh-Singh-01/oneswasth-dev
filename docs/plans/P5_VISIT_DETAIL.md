# OneSwasth: P5 visit detail and consultation notes plan

> **Phase:** P5 Visit detail & consultation notes · **Status:** ✅ built 25 Dec 2026, waiting for its PR
> **Branch:** `feat/p5-visit-detail`, cut from an up-to-date `main`. **All P5 work, starting with this plan, goes on this one branch**: at least one commit per work package, one PR at the end (squash merge). Push and open the PR only after asking the user.
> **Saved as:** `docs/plans/P5_VISIT_DETAIL.md` (the first commit on the branch).
> **Sources of truth:** `PROJECT_SUMMARY.md` §4 (6, 7, 14, 15, 17), §6, §7 · IA §7.3, §8, §14.5 · ADR §2, §3, §5, §9 · `DATA_MODEL.md` §5, §6 · `CLAUDE.md` · `docs/standards/*` · `docs/design/DESIGN_SYSTEM.md` · v3 wireframes `shared_visit_detail`, `shared_patient_profile`, `doctor_my_queue`, `doctor_patient_search`, `receptionist_patient_list`.
> **Exit:** a doctor can add and amend notes on a visit, and the patient's full visit history is visible.

## Context

After P4 a clinic can run a walk-in day, but nothing records what happened in a visit. The profile's Visit history tab says "Coming soon", and a finished visit cannot be opened. P5 adds the shared Visit Detail screen, doctor-only notes with amendments, and the history tab. It also adds four things P3 and P4 left out because they needed visit history. P7 later fills the Prescriptions, Medical reports and Follow-up places on the same screen.

## 0. Ground rules

- All CLAUDE.md hard rules apply. Read the area's standards before writing code; cite rule IDs in commits and the PR.
- **The user is the sole commit author: no Claude trailer or attribution line** (GIT-AUTH-1).
- Every WP ends green on `typecheck`, `lint`, `depcruise`, `knip`, `test`, `check:drift`; from WP2 also `test:int`. Run `corepack pnpm gen` with every route change.
- Anything bigger than planned goes under *Implementation notes*: take the smallest safe option or ask.

## 1. Decisions

**Taken with the user (25 Dec 2026):**

| Topic | Decision |
|---|---|
| Amendments | **Added below.** The original always stays visible; an amendment is a new signed and dated entry under it. Nothing is edited. (Replaces DATA_MODEL's previous/new text design.) |
| Who writes | **Only the visit's doctor**, the original and the amendments. Every doctor reads every visit. |
| Reception | Reads notes **only in an opened visit**. The history table tells reception only that notes exist. |
| Extras | All four: Today's visit on the profile, Last visit in the patient lists, Previous visit in My queue, Recently seen in the doctor's search. |

**Technical and product defaults** (say so if any is wrong; recorded in the docs in WP7):

| Topic | Decision | Why |
|---|---|---|
| Storage | **One append-only table**, `consultation_notes`. Entry 1 is the original, later ones are amendments. No amendments table. | With "added below" there is no old and new text to keep. |
| When | Visit is `consulting` or `completed`, with no time limit. Otherwise 409 `invalid_transition`. | "The doctor can still add notes afterwards" (wireframe). |
| Status later corrected | Notes stay on the visit and stay readable. If the visit goes to another doctor, that doctor may add an entry under their own name. | Invariant 17. |
| Length | 1 to 5,000 characters, plain text, line breaks kept. | Notes are optional, not an EMR. |
| Versions | Adding a note does not change `visits.version`. | It must not make reception's queue buttons stale. |
| Locks | `FOR UPDATE` on the visit row only, taken after no other lock. | Serialises the entry number and the status check; fits the queue's lock order, so no deadlock. |
| What reception is sent | The **API** leaves `reason` and `notePreview` out of history rows for a caller without the doctor role. | Hiding it only in the browser is not a rule (SEC-AUTHZ-1). |
| "Last visit" | The newest visit that is `consulting` or `completed`. | The patient was seen. Cancelled and waiting visits do not count. |
| "Recently seen" | The signed-in doctor's own last 20 patients, newest visit first. | One screen; search finds the rest. |
| Unsaved text | Never in browser storage (SEC-STORE-1). Leaving the page with text asks first. A refetch never clears it. | A lost note is the worst failure here. |
| Owner | An owner who is not a doctor has no access (403). | PROJECT_SUMMARY §7. |

## 2. Data model

One generated migration, `0010_consultation_notes.sql`, with RLS and grants appended as in `0009_queue.sql`. `bootstrap.sql` does not change.

**`consultation_notes`** (append-only), in `apps/api/src/db/schema/notes.ts`: `id`, `clinic_id`, `visit_id`, `doctor_id` (the author's doctor profile), `entry_number int` (1 = original), `body text`, `created_at`.

- Composite FKs `(clinic_id, visit_id)` → visits and `(clinic_id, doctor_id)` → doctor profiles.
- Unique `(clinic_id, visit_id, entry_number)`, which is also the read index. Checks: `entry_number >= 1`, `char_length(body) between 1 and 5000`.
- SELECT and INSERT policies on `clinic_id`; UPDATE, DELETE and TRUNCATE revoked.

**Indexes on `visits`:** replace `(clinic_id, patient_id)` with `(clinic_id, patient_id, visit_number)` for the history and last visit; add `(clinic_id, doctor_id, visit_number)` for Recently seen.

## 3. API (`/v1`)

New module `apps/api/src/modules/visits` (reading and notes; the queue keeps the commands). Contracts in `packages/shared/src/api/visits.ts`. Module dependencies: `patients` → `visits` → `queue`, never back.

| Route | Roles | Notes |
|---|---|---|
| `GET /visits/{visitId}` | receptionist, doctor | `VisitDetail` = `QueueVisit` + `cancelReason?`, `notes[]` in order (`id`, `entryNumber`, `doctorName`, `body`, `createdAt`), `canAddNote` (own visit and right status), `serverTime` |
| `POST /visits/{visitId}/notes` | doctor | `{ id, body }`; 201, replay 200 with the stored entry; 403 on another doctor's visit; 404; 409 `invalid_transition` |
| `GET /patients/{patientId}/visits?status=&cursor=&limit=` | receptionist, doctor | Newest first, keyset on `visitNumber`. Row: number, type, status, `clinicDate`, `registeredAt`, doctor and specialization, `noteCount`; doctors also get `reason` and `notePreview` (first 160 characters of the original). The response also carries today's `clinicDate` |
| `GET /patients/recently-seen` | doctor | In the `patients` module; `{ items }`, at most 20 |
| `POST /patients/search` | unchanged | Items and suggestions gain `lastVisit?` (`visitId`, `clinicDate`, `doctorName?`) |

- `PatientListItem` = `PatientSummary` + `lastVisit?`, used only by the two lists, so elsewhere a missing value cannot be mistaken for "never".
- **Replay:** the same `id` on the same visit by the same doctor returns the stored entry; any other reuse is `validation_failed`, as in `suggestCorrection`.
- **Audit:** `consultation_note.added` with `{ visitId, entryNumber }`. Never the text.
- **Logs:** add `*.body`, `*.notePreview` and `*.reason` to the redaction list in `lib/logger.ts`.
- **Realtime:** a new note sends the existing signal with entity `visit`, so an open Visit Detail updates.

## 4. Screens

**Visit detail** (`/visits/:visitId`, receptionist and doctor, lazy route)
- Command bar: back to the patient's Visit history, monogram, `Visit VIS-1042`, status badge, patient link, date and time. Actions: Add amendment (`canAddNote` and a note exists), Mark completed with the confirm dialog (consulting; reception, or the visit's doctor).
- Stat strip: doctor, visit type, checked in, the time that fits the status (waiting since, consulting since with minutes, completed or cancelled at), reason. A cancelled visit shows its cancel reason.
- Consultation notes: original, then amendments indented, as drawn. Reception sees the "View only for reception" badge. With no note yet, the visit's doctor gets the open text box; everyone else sees "No notes recorded", with "Notes can be added once the consultation starts" where that applies.
- Prescriptions, Medical reports and Follow-up: cards in their final place saying "Coming soon" (P7). No upload buttons.
- **Text box:** save disabled while empty or pending; one id per draft, so a retry cannot save twice; "saved" appears only after the API answers; on failure the text stays with the reason above it. If the visit stops accepting notes while someone types, the text stays visible with a warning so it can be copied.

**Patient profile**
- Visit history tab: the table as drawn, without Records (P7), with Load more and Open. For doctors, Summary shows the preview and "+1 amendment" where there is one, since an amendment may correct the original; without a note, the reason and "No notes recorded". For reception the column says "Has notes" or a dash.
- Overview: **Today's visit** card with Open visit detail, from the first history page (newest visit dated today that is not cancelled). The reason shows for doctors only, as in P4. The command bar gets "Open today's visit".

**Lists and My queue**
- Patient list, walk-in finder and doctor search: **Last visit** (date, doctor) replaces Registered. "Today" stays out.
- Doctor search starts with **Recently seen**; a doctor who has seen nobody gets a short explanation and can still search.
- My queue: Open visit detail on the current patient, and beside them "Last visit" with date, doctor and preview (`?status=completed&limit=1`). Loading or failing there never blocks the queue.

## 5. Work packages (in order)

### WP0: Branch and plan
`git switch main && git pull && git switch -c feat/p5-visit-detail`. Save this plan. ROADMAP: P5 🟡, P4 merged (#14). Fix P4's status line. Record the baseline (tests, bundle, depcruise). Commit `docs(p5): visit detail and consultation notes plan`.

### WP1: Shared contracts
`api/visits.ts`, `PatientListItem` and `RecentlySeenResponse` in `api/patients.ts`, `acceptsNotes(status)` in `domain/visit.ts`, i18n namespace `visits` (en + hi). Unit tests: every status, body trimming and limits.

### WP2: Schema and migration
§2. Add the table to `TENANT_TABLES` (`raw-seed.ts`, before `visits`) and to the append-only test in `platform-rls.int.test.ts`; check cross-clinic FKs are refused.

### WP3: Visits module
- Files: `visits.routes.ts`, `visits.service.ts` (detail, history), `visits.notes.ts` (`addNote`), `visits.recent.ts` (`lastVisitsOf`, `recentlySeenBy`, both taking `tx`), `visits.repo.ts`, `visits.mapper.ts`, `index.ts`. Register it in `app.ts`.
- `queue/index.ts` additionally exports `loadVisit`, `sendSignal` and `selectOwnDoctorId`; no copies. Reuse `withClinicTx`, `recordAudit`, `clinicDateOf`, `foundOr404`, `actorOf`, `decodeCursor`, `pageOf`.
- First note and count per page come from one batched query, not one per row (BE-QRY-2).
- `visits.int.test.ts`: original then amendment; replay; another doctor 403; each refused status; note after completion; notes kept after a correction and a reassignment; role-dependent history fields; paging; audit and signal without text. Two notes sent at once get numbers 1 and 2; a note sent during Mark consulting does not deadlock.
- Role-matrix rows and cross-tenant fixtures for each route.

### WP4: Patient lists
`patients` uses `visits/index.ts` for `lastVisit` (one query per page) and for `patients.recent.ts`. Extend `patients.int.test.ts`. Measure history, search and Recently seen with 20,000 visits against PERF-API-1 and record `EXPLAIN`. `db:seed`: complete one visit per doctor and add a note and an amendment through the services.

### WP5: Web, visit detail
- `features/visits`: `api.ts`, `query-keys.ts`, `VisitFacts`, `NotesPanel`, `NoteEntry`, `NoteEditor`, `VisitHistory`, `TodayVisitCard`, `PreviousVisit`; page `pages/visits/VisitDetailPage.tsx`; the route in `router.tsx`.
- Shared pieces: `StatStrip` with optional `progress`; `VisitStatusBadge` moves to `components/` (two features need it); `lib/use-unsaved-guard.ts` (`useBlocker` plus `beforeunload`) with a `ConfirmDialog`. Add new visual pieces to `/dev/components`.
- `features/queue` exports `CompleteVisitButton` (existing `useEndVisit` in a `ConfirmDialog`, off when offline).
- `LiveUpdates` also refreshes the `visits` keys. `nav.ts`: `also` accepts several paths, so `/visits` marks Patients (reception) and Patient search (doctor).

### WP6: Web, profile, lists and My queue
§4's other screens. Features stay isolated: pages pass visits components into `PatientFinder` and `MyQueueView` as render props (FE-LAYOUT-1). `SpotlightCard` gets an `aside` slot. MSW tests for WP5 and WP6: both roles, failed save keeps the text, leave warning, refetch while typing, visit that stops accepting notes, no preview for reception, empty states.
**Bundle:** 269.81 of 273 kB is used and English texts are in the first load. Measure after WP1 and here; the budget is not raised.

### WP7: E2E, docs, close-out
- **Playwright** `visit-notes.spec.ts`, with its own clinic in `serve-data.ts`: the doctor opens the visit from My queue and writes a note; reception, with the visit open, sees it without a reload and has no editor; reception completes the visit; the doctor amends; the history shows both roles' views.
- **Docs:** DATA_MODEL §6, §10 and the append-only list; ADR §9 and module list; PROJECT_SUMMARY §4 (14: only the visit's doctor), §9; DESIGN_SYSTEM §8 and §9 (remove the deviations this closes, add the new ones); ROADMAP; CLAUDE.md (module list). Maintenance checklist, implementation notes, before/after metrics.

## 6. Verification

1. `corepack pnpm typecheck && corepack pnpm lint && corepack pnpm depcruise && corepack pnpm knip && corepack pnpm test && corepack pnpm check:drift`, then the web build and `check:bundle`.
2. `corepack pnpm db:migrate` (twice) and `corepack pnpm test:int`. `db:reset` wipes local data: ask first; CI covers the empty database.
3. `corepack pnpm e2e`, locally and in CI.
4. Browser walk-through (`db:seed`, `dev`), doctor and reception side by side:
   - Write a note during a consultation, complete the visit, add an amendment; the original is unchanged.
   - Open a colleague's visit: readable, no editor.
   - Type a note, go offline, save: the error shows and the text stays. Back online, save: exactly one entry.
   - Type a note and click away: the page asks first.
   - As reception, check in the browser's network tab that history rows carry no reason or preview.
5. The API log, realtime messages and `audit_events` hold no note text.
6. Side-by-side with the wireframes and a Hindi read-through (the user's).

## 7. Risks

- **A doctor who has left:** nobody can amend their visits, as only the visit's doctor writes. Accepted; raise it in the pilot if it matters.
- **A wrong original stays visible** above its correction. That is the chosen model; the "+1 amendment" mark in the history keeps the correction from being missed.
- **A draft is lost** if the browser crashes or the 2-hour idle sign-out runs. Accepted, because patient text may not be stored on shared devices.
- **Work past midnight:** a visit from yesterday still accepts notes, but Today's visit no longer shows it. It is in the history.
- **The cloud deploy is still open** (before P8). P5 adds no new cloud requirement, only a migration.

## 8. Out of scope

Documents, prescriptions, reports, follow-ups, the Records column, and the profile's stat strip and tab counts → P7. Appointment details → P6. Dashboards → P9. Notes by other doctors, templates, formatting, search inside notes, a status timeline on the visit, a "Today" column, last visit in the duplicate panel → not planned.

## Implementation notes

**WP0 (baseline, 25 Dec 2026).** 639 unit and web tests, 1,064 integration tests, depcruise 0 violations (549 modules), initial JS 269.81 kB of 273 kB (as measured at the end of P4).

**Built 25 Dec 2026.** WP1–WP7 are done on `feat/p5-visit-detail`.

**Deviations and choices made while building**

- API: `NumberKey` (the cursor's number) moved from the patients service to `lib/cursor.ts`, now that two lists page on a number. `*.cancelReason` is redacted from logs too.
- **A retry keeps its id only while the text is the same.** After a failed save the first text may have been stored; a changed text sent with the old id would be answered with the stored one and be lost without a word. It gets a new id instead. At worst both versions are kept.
- **Two more ways to lose a draft were closed:** a failed background refetch of the visit, or of `/v1/me` (`Gate`), no longer replaces the page with an error while its data is there.
- Leaving asks first, except when the app itself ends the session or access (`/login`, `/inactive`, `/change-password`): patient data must not stay on screen. So Sign out does not ask either.
- `PatientFinder` takes `idle`: what a doctor sees before typing. No search is sent until then.
- Mark completed on the visit asks first and has no Undo, unlike the queue screens.
- The panel beside the current patient in My queue is hidden when the previous visit cannot be loaded.

**Design review (25 Dec 2026).** The screens were compared with v3 side by side. What had drifted was fixed: the main buttons (Add amendment, Open today's visit), the facts in the visit's command bar, "Note saved" there instead of in a toast, Today's visit, At a glance, the status beside the patient's name, the count in Recently seen. History rows gained `doctorId`, so that My queue can say "you". What had been built without a drawing was drawn: `DESIGN_SYSTEM.md` §9, "Added to the wireframes after P5".

**Metrics**

| | Before (`main`) | After |
|---|---|---|
| Unit and web tests | 639 | 671 |
| Integration tests | 1,064 | 1,132 |
| Browser tests | 3 | 4 |
| Initial JS, gzip | 269.81 kB of 273 | 271.75 kB of 273 |
| depcruise | 0 violations, 549 modules | 0 violations, 584 modules |

With 20,000 past visits and notes in one clinic (local, `EXPLAIN ANALYZE` as `app_api` with RLS, in a transaction that was rolled back): history page 0.25 ms, last visit of 20 patients 0.56 ms, Recently seen 0.05 ms, note summaries of 20 visits 0.07 ms. All use an index. These are query times, not request times; the target is 300 ms per read.

**Verification (§6).** Items 1–3 pass locally; the CI run waits for the push. Item 4 is covered by `visit-notes.spec.ts` (offline save, leave question, both roles, no preview in reception's response) and the web tests (a colleague's visit). Item 5: the dev API's log and the local realtime messages hold no note text, and the audit row is asserted in `visits.int.test.ts`. `db:seed` was run on a throwaway clinic, which was removed. Not done: an empty-database run (`db:reset` wipes local data; CI does it), and item 6, the user's visual and Hindi check.

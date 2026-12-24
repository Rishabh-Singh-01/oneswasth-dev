# OneSwasth: P3 patients plan

> **Phase:** P3 Patients · **Status:** ✅ built 24 Dec 2026, merged (#12)
> **Branch:** `feat/p3-patients`, cut from an up-to-date `main`. **All P3 work, starting with this plan, goes on this one branch**: at least one commit per work package, one PR at the end (squash merge). Push and open the PR only after asking the user.
> **Saved as:** `docs/plans/P3_PATIENTS.md` (the first commit on the branch).
> **Sources of truth:** `PROJECT_SUMMARY.md` §4 (12, 17), §6, §7 · `ARCHITECTURE_DECISIONS.md` §2, §3, §8, §9, §12 · `DATA_MODEL.md` §3 · `CLAUDE.md` · `docs/standards/*` · `docs/design/DESIGN_SYSTEM.md` · wireframes `receptionist_patient_list`, `receptionist_patient_registration`, `doctor_patient_search`, `shared_patient_profile` in `Designs/wireframe_mvp_v3_midnight/`.
> **Exit (ROADMAP):** a receptionist registers and finds patients quickly. A likely duplicate is always surfaced.

## Context

After P2 a clinic can be set up, but the Patients and Patient search pages are still "Coming soon" and no patient table exists. P4 (queue), P6 (appointments) and P7 (follow-ups, documents) all point at a patient, so P3 comes first. It adds registration, search, duplicate detection, the shared profile and doctor corrections. The `patients` module also becomes the **canonical reference module** that later modules copy (ADR §1), so its shape matters as much as its features.

## 0. Ground rules

- All CLAUDE.md hard rules apply. Read the area's standards before writing code, and cite rule IDs in commits and the PR.
- **Commits have the user as sole author, with no Claude trailer** and no attribution line on the PR (GIT-AUTH-1).
- Every WP ends green on `typecheck`, `lint`, `depcruise`, `knip`, `test`, `check:drift`; from WP2 also `test:int`. Run `corepack pnpm gen` with every route change and commit the result with it.
- Anything bigger than planned goes under *Implementation notes*: take the smallest safe option or ask. Don't grow the scope.

## 1. Decisions

**Taken with the user (24 Dec 2026):**

| Topic | Decision |
|---|---|
| Age / DOB | **Optional, with a nudge.** Only the name blocks saving. With both empty, the form hints that age or DOB helps find the patient later. This follows the IA, the Workflow and the wireframe, and replaces "at least one" in ROADMAP, PROJECT_SUMMARY §6 and the DATA_MODEL check. |
| Duplicates | **The API enforces that matches were shown; one click to continue.** Never blocks registration, never merges. |
| Doctor corrections | **Free text.** Reception edits the record itself, then marks the suggestion done or dismisses it. |
| WhatsApp consent and reminder channel | **Not in P3.** They arrive in P7/P8, once the consent wording is settled. No columns are added now (GEN-DRY-2). |

**Technical decisions** (recorded in the ADR and DATA_MODEL in WP8):

| Topic | Decision | Why |
|---|---|---|
| Access | `requireRole("receptionist", "doctor")` for search, count and profile. Receptionist only: register, edit, duplicate check, corrections list, apply and dismiss. Doctor only: suggest a correction. An owner without another role gets 403, and an inactive clinic is blocked as usual (not setup routes). | PROJECT_SUMMARY §7 |
| Search by body | `POST /v1/patients/search { query?, cursor?, limit? }`. An empty query is the full list. Sort is fixed: `patient_number desc` (newest first). | API-PHI-1, API-LIST-2. The number is server-assigned, while a UUIDv7 depends on the client's clock. |
| Matching | A `name_search` column holds the normalised name (lower case, Latin accents stripped, whitespace collapsed). Every typed word must match as a substring. A query with 3+ digits matches inside the 10-digit subscriber number, **after** `+91`. `PAT-1042` or `1042` also matches the patient number. `%`, `_` and `\` are escaped. | DOM-NAME-1. Strip only `U+0300–U+036F`: removing all combining marks would destroy Devanagari vowel signs. |
| **No trigram GIN index** (differs from DATA_MODEL §3) | Search scans one clinic's rows through the unique `(clinic_id, patient_number)` index. Mobile equality uses btree `(clinic_id, mobile_e164)`. | Our tables force RLS, and `LIKE` is not leakproof (checked in the local DB), so Postgres will not use a trigram index for `app_api`. It would only slow writes. WP3 measures this on 20,000 patients in one clinic. |
| Name similarity | `extensions.similarity()` from `pg_trgm`, on `name_search`, threshold **0.5**. The extension and `USAGE` on schema `extensions` for `app_api` and `app_worker` are added to `bootstrap.sql`. | `app_owner` cannot use that schema today, and bootstrap already runs as `postgres`. By hand count, 0.4 (DATA_MODEL) would pair "Ramesh Patil" with "Suresh Patil"; the threshold is one constant, fixed by a table test. |
| What counts as a match | (a) the same mobile, whatever the name, or (b) similar name **and** compatible age (either unknown, or within 3 years) **and** no conflicting gender. Order: mobile + name, mobile, name by similarity. At most 5. Each carries `reasons: ("mobile" \| "name")[]`. | Families share a mobile, so the UI must say why each one matched. |
| Enforcement | `POST /v1/patients` carries `acknowledgedDuplicateIds`. The server recomputes the matches **inside the transaction** and returns 409 `possible_duplicate` if one is missing from that list. The client then refetches the matches and shows them. | Closes the slow-network gap. Problem bodies carry no patient data (BE-ERR-3). |
| Registration order | One transaction: lock the clinic's counter row → look for the id (replay returns 200) → check duplicates → insert → audit. | The lock also serialises registrations per clinic, so two people registering the same patient at once cannot both pass. A replay or a 409 uses no number. |
| Patient number | `patient_counters.next_number`, first patient **1001**, shown as `PAT-1001` through `formatPatientNumber` in shared. | The wireframe says `PAT-1042`; DATA_MODEL's `P-000123` is replaced (FE-DS-2). |
| Age storage | Either `dob`, or `age_years` + `age_recorded_on` (the server's clinic date). If both are sent, DOB wins and the age is not stored. Responses carry the **current** `ageYears`, derived on the server. | An age typed in 2026 must not still read 54 in 2028. |
| Edit | `PATCH /v1/patients/{patientId}` with `expectedVersion`. No duplicate check on edit in the MVP. | API-VER-1 |
| Edit history | The audit row of an edit keeps **before and after values** of the changed fields. `patient.registered` stores only the number and the acknowledged duplicate ids. | Invariant 17: the audit is the only record of the old values. SEC-PHI-1 covers places outside the database. The acknowledged ids are the Workflow's "flagged for later review"; a review screen is post-MVP. |
| Corrections | `patient_correction_suggestions` with `status` `open → applied \| dismissed` (state machine in shared, DOM-STATE-1). Resolving never edits the patient. | Free text cannot be applied automatically. |
| Search text and the URL | The search text stays in component state, never in the URL. Tabs stay in the URL. | SEC-PHI-1 outranks FE-STATE-1; the exception is added to the standard. |
| Rate limit | Search and duplicate check: 120/min **per user**, using the `/me/password` pattern (`hook: "preHandler"`). | SEC-RATE-1. Staff behind one clinic router would otherwise share the 300/min per-IP limit while typing. |

## 2. Data model

`apps/api/src/db/schema/patients.ts` → migration `0008_patients.sql` (generated, with RLS and grants appended as in `0005`; check that enum types are schema-qualified, a known drizzle gap).

- **`patients`**: `id`, `clinic_id`, `patient_number int`, `full_name`, `name_search`, `dob date?`, `age_years smallint?`, `age_recorded_on date?`, `gender?` (`male|female|other`), `mobile_e164?`, `additional_contact?` (≤ 300), `version`, `created_by`, `updated_by?`, timestamps.
  - Unique `(clinic_id, id)` (the target for later FKs) and `(clinic_id, patient_number)`. Index `(clinic_id, mobile_e164)`, **not unique**.
  - Checks: age 0–120; `dob` and `age_years` not both set; `age_years` and `age_recorded_on` set together.
- **`patient_counters`**: `clinic_id` PK, `next_number`. Created on first use by an upsert, so no backfill is needed.
- **`patient_correction_suggestions`**: `id`, `clinic_id`, `patient_id` (composite FK), `note` (1–500), `status`, `suggested_by`, `resolved_by?`, `resolved_at?`, timestamps. Check: resolved fields are set exactly when the status is not `open`. Index `(clinic_id, id) where status = 'open'`, and one on `(clinic_id, patient_id)`.
- All three: ENABLE + FORCE RLS, select/insert/update policies on `app.current_clinic_id()`, `REVOKE DELETE, TRUNCATE`.

## 3. API (`/v1`, clinic from the session)

| Route | Roles | Notes |
|---|---|---|
| `POST /patients/search` | receptionist, doctor | `{ items: PatientSummary[], nextCursor? }` |
| `GET /patients/count` | receptionist, doctor | "148 registered" (API-LIST-2) |
| `POST /patients/find-duplicates` | receptionist | `{ fullName?, mobileE164?, dob?, ageYears?, gender? }` → up to 5 matches with `reasons` |
| `POST /patients` | receptionist | client id; 201, replay 200, 409 `possible_duplicate` |
| `GET /patients/{patientId}` | receptionist, doctor | registration details, `registeredBy` name, `openCorrections`, `version` |
| `PATCH /patients/{patientId}` | receptionist | `null` clears; 409 `stale_version` |
| `POST /patients/{patientId}/corrections` | doctor | `{ id, note }`; 201, replay 200 |
| `GET /patient-corrections` | receptionist | open only, oldest first, with patient name and number; cursor list |
| `POST /patient-corrections/{correctionId}/apply` · `/dismiss` | receptionist | already resolved → 409 `invalid_transition` |

- **New problem code:** `possible_duplicate` (409), in shared, `PROBLEMS` and the `errors` i18n files.
- **Audit actions:** `patient.registered`, `patient.updated`, `patient_correction.suggested`, `.applied`, `.dismissed`. The correction note is never put in the audit row.
- **Logging:** extend `redactPaths` in `lib/logger.ts` with `*.mobileE164`, `*.dob`, `*.additionalContact`, `*.query`, `*.note`.

## 4. Work packages (in order)

### WP0: Branch and plan
`git switch main && git pull && git switch -c feat/p3-patients`. Save this plan, set ROADMAP P3 to 🟡, and record the baseline (test counts, bundle size, depcruise) in the notes. Commit `docs(p3): patients plan`.

### WP1: Shared contracts and domain
- `domain/patient.ts`: `Gender`, `formatPatientNumber`, `ageOn({ dob | ageYears + recordedOn }, today)`. `domain/correction.ts`: status and `canTransitionCorrection`.
- `api/patients.ts`: strict, trimmed request schemas and responses for §3, named per API-NAME-1. The search body reuses the limits in `pagination.ts`.
- i18n: new `patients` namespace, plus `errors` and `nav` additions, `en` + `hi` together (Hindi stays a draft until P9). Register it in `i18n/index.ts`.
- Unit tests: age across birthdays, 29 Feb and age 0; transitions; schema edge cases.

### WP2: Schema, migration, bootstrap
- The schema and migration from §2, and the `pg_trgm` + grants block in `bootstrap.sql`.
- Extend `grants-rls.int.test.ts` and `platform-rls.int.test.ts` for the three tables. Add them to the cleanup list in `helpers/raw-seed.ts`, children first. Run `db:reset` and migrate twice.

### WP3: `patients` module, core
- `modules/patients/`: `index.ts`, `patients.routes.ts`, `patients.corrections.routes.ts` (WP4), `patients.service.ts`, `patients.duplicates.ts`, `patients.search.ts` (normalise and parse a query; pure), `patients.repo.ts`. Register it in `app.ts`.
- Reuse `withClinicTx`, `recordAudit`, `decodeCursor`/`pageOf`, `clinicToday`, `definedFields`, `actorOf` and `guardedSchema`. The insert and replay flow follows `addDateException` in `clinic.service.ts`.
- `patients.int.test.ts`: every route's happy and problem paths. In particular:
  - two parallel registrations of the same person: one 201, one 409; numbers have no gaps or repeats
  - shared family mobile: 409 without acknowledgement, 201 with it
  - replay creates nothing; stale edit gets 409; DOB wins over age; setting one clears the other
  - search: partial name, word order, accents, Hindi names, last digits of a mobile, `%` typed literally, paging while new patients arrive
- Performance: a throwaway script (scratchpad, not committed) puts 20,000 patients in one local clinic. Record `EXPLAIN` and timings, including the no-match worst case and `find-duplicates`, against p95 ≤ 300 ms (PERF-API-1). Remove the data afterwards.

### WP4: Corrections, tenancy and role coverage
- The four correction operations, with tests for replay, double resolve, and a patient in another clinic.
- `cross-tenant.int.test.ts`: fixtures for every `{patientId}` and `{correctionId}` route. The suite always calls as the **owner**, who gets 403 on these routes, so add an optional `as` to a fixture to call as the receptionist or doctor.
- `roles.int.test.ts`: a row per route. This is the first real receptionist-only and doctor-only coverage.
- `db:seed`: about 40 demo patients in the demo clinic, created through the service, including a family on one mobile and some Hindi names.

### WP5: Web foundations, list and doctor search
- `app/shell/RoleOnly.tsx` generalises `OwnerOnly` (which then uses it). `nav.ts`/`LeftRail.tsx`: keep Patient search highlighted for a doctor on `/patients/:id`.
- `components/SearchField.tsx` (icon, clear, `/` shortcut) and `lib/use-debounced-value.ts`; add the field to the `/dev/components` catalog.
- `features/patients/`: `api.ts` (infinite query, passes the abort signal, keeps the previous results while typing), `query-keys.ts`, `components/PatientsTable.tsx`.
- `/patients` (receptionist): count in the command bar, Register button, search, table (patient, age · gender, mobile, registered on, Open), "Load more", and an empty state offering Register. A **Corrections** tab (`?tab=corrections`) with a count.
- `/patient-search` (doctor): same table, titled "Recently registered" until something is typed; the empty state says reception registers patients.

### WP6: Web registration and edit
- `/patients/new`, full screen: patient details (name, mobile, gender, age, DOB) and other contact. One UUIDv7 per form instance (FE-FORM-1), validated through `requestResolver`.
- `DuplicatePanel`: a debounced check once there are 3+ letters or a full mobile. Shows the reason for each match and an Open profile link. While matches show, the submit button reads **Register as new patient** and sends their ids. On 409 `possible_duplicate` the matches refetch and the panel takes focus.
- After saving: "Registered as PAT-1043", Register another, Open profile.
- `/patients/:patientId/edit`: the same fields with `SaveActions` and the `stale_version` reload (pattern: `ContactForm.tsx`).
- Add the patient fields to `components/field-error.ts`.

### WP7: Web shared profile
- `/patients/:patientId` for both roles: command bar with monogram, number, age, gender and mobile; four URL tabs. **Overview** is real; Visit history, Documents and Follow-ups show the "Coming soon" empty state until P5/P7.
- Receptionist: Edit registration, and open corrections shown as an alert with **Edit registration**, **Mark as done** and **Dismiss**. Doctor: Suggest correction (dialog), a "View only" note, and their open suggestions.
- Web tests for WP5–WP7 (MSW, TEST-WEB-1/2): debounce and paging, the duplicate flow including the 409 path, edit and stale version, role differences, corrections. Check that no search text reaches the URL.

### WP8: Docs and close-out
- **CLAUDE.md** and `backend.md`: `patients` is now the canonical module. **ADR:** search under RLS, `possible_duplicate`, the bootstrap extension. **DATA_MODEL §3**, **PROJECT_SUMMARY §6** and **ROADMAP** (age/DOB wording, P3 ✅, consent moved to P7/P8, the duplicate-prompt wireframe item). **FE-STATE-1:** the PHI exception.
- **DESIGN_SYSTEM §7–9:** patterns built, screens ✅, and the deviations: no "Add to queue" or today's-visit section (P4), no last visit, today column or filter chips (P4/P7), Load more instead of page numbers, no stat strip yet, "Recently registered" instead of "Recently seen".
- **Runbook:** re-run `bootstrap.sql` on staging **before** deploying P3 (user step).
- ROADMAP maintenance checklist, Implementation notes and a before/after metrics table.

## 5. Verification

1. `corepack pnpm typecheck && corepack pnpm lint && corepack pnpm depcruise && corepack pnpm knip && corepack pnpm test && corepack pnpm check:drift`, then the web build and `check:bundle` (budget 278 kB, never raised).
2. `corepack pnpm db:reset && corepack pnpm test:int`, including cross-tenant, roles and grants-rls.
3. Walk-through on the local stack (`db:seed`, `dev`), in a browser:
   - Receptionist: search "ram", the last 4 digits of a mobile, and a Hindi name. Register a new patient. Register one with an existing mobile: the match shows, and one click continues.
   - Two browser windows register the same person at the same moment: the second is shown the first.
   - Doctor: find that patient, suggest a correction. Receptionist: sees it in the tab and on the profile, edits, marks it done.
   - Owner-only user: no patient pages, and the API returns 403.
   - The API log holds no names, mobiles or search text; `audit_events` has a row per change.
4. Side-by-side with the four v3 wireframes and a Hindi layout check (the user's).

## 6. Risks

- **`pg_trgm` missing on an environment:** the duplicate check, and so registration, would fail with a 500. Mitigated by the runbook step and by an integration test that calls it as `app_api`.
- **Too many false matches:** reception learns to ignore the panel. The threshold and age window are constants in one file, covered by a table of Indian-name pairs, and can be tuned in the pilot.
- **Search slower than expected at 20,000 patients:** WP3 measures it before any UI is built. The fallback is a word-prefix index, since `starts_with` is leakproof.

## 7. Out of scope

- Visits, "Add to queue", last visit and today's status → P4/P5. Documents and follow-ups tabs → P7. Consent and reminder channel → P7/P8.
- Merging patients, a duplicate-review screen, Hindi-to-English name matching, and an edit-history screen → post-MVP.

## Implementation notes
**WP0 (baseline, 24 Dec 2026).** 447 unit and web tests, 611 integration tests, depcruise 0 violations (360 modules), lint 5 warnings (all older), initial JS 274.56 kB of 278 kB. Only 3.4 kB of the bundle budget is left, so the new `patients` texts must not land in the initial bundle.

**WP1.** The `dev` texts (component catalog) moved out of the shared `resources` into `@oneswasth/shared/i18n/dev`, loaded by the catalog's own chunk. That freed about 5 kB, so the `patients` texts can stay in the initial bundle like every other namespace, with typed keys and no loading state.

**WP2.** The counter column is `last_number`, not `next_number` (same behaviour, no off-by-one to explain). `SETUP_TABLES` in the test helpers is now `TENANT_TABLES`. Bootstrap and migrate were each run twice on the existing local database; `db:reset` was not run (it wipes local data), so the first build from an empty database is CI's.

**WP3 and WP4** were built and committed together: the profile response already carries the open corrections, and the coverage rules need every route's fixtures at once.
- Added beyond the plan: database errors are logged without their values. Drizzle puts the query parameters (names, mobiles) in the error message, which path redaction cannot reach. A live API at `debug` level with a failing query showed no personal data.
- An edit that changes nothing keeps the version and writes no audit row.
- Performance, 20,000 patients in one clinic, local, through the services as `app_api`:

| Call | p50 | p95 |
|---|---|---|
| list, first page | 4.2 ms | 8.7 ms |
| search "ram" | 2.2 ms | 2.4 ms |
| search, no match (worst case) | 3.1 ms | 3.3 ms |
| search, last 4 digits | 6.3 ms | 7.5 ms |
| find-duplicates, name + mobile | 29.9 ms | 35.9 ms |
| register | 42.4 ms | 46.9 ms |

**WP5 to WP7** were committed together.
- `OwnerOnly` is replaced by `RoleOnly allow={["owner"]}`, not kept as a wrapper.
- The field messages live in `patients:fieldErrors.*`, not in `components/field-error.ts`, which holds the clinic and staff messages.
- A date of birth in the future is refused by the API only, because only it knows the clinic's date (ADR §8). The form shows that refusal on the field.
- "Open profile" on a match opens a new tab, so the typed form is not lost.
- A name under 3 letters is not checked while typing. If the API then finds a match, the form checks it anyway, so there is no dead end.

**Verified in a browser** (headless Chromium, local stack): search by name, last digits and a Hindi name with nothing in the URL; registering over a match; two windows registering the same person at the same moment (one registered, the other shown the match); doctor suggests, reception edits and marks done; Hindi and a 390 px phone width without sideways scrolling; no console errors.

**After the build: search and duplicate UX (24 Dec 2026, with the user).** The rules stay: duplicates never block and are never merged in the MVP, and a manual merge is post-MVP. Three changes make the right choice the easy one:
- **Two levels of match.** `PatientMatch.likelySame` is true for the same mobile and a similar name with no conflicting age or gender. The form then asks for "No, this is a different person" once before it registers. Other matches are a neutral hint. This replaces "one click to continue" for likely matches only; the API rule is unchanged.
- **Did you mean.** A name search that finds nobody returns up to 5 `suggestions`, compared word by word at 0.33. Known limit: spellings that differ a lot (Laxmi/Lakshmi, Pooja/Puja) or are in another script are not suggested; a lower threshold brought in other names.
- **Register keeps the typed text.** A name and a complete mobile go into the form through the query cache, in memory only (SEC-PHI-1), and are used once.
- Also fixed: matches of an older version of the form were acknowledged when someone saved before the check caught up. Now only current matches are.
- "Find or add patient" and **Use this patient** are in P4's roadmap, because they need visits.

**Design review against v3 (24 Dec 2026, with the user).** The built screens were compared with the wireframes and brought in line: the form stays after registering with the next steps in the command bar, "Not saved yet" and Cancel, the `+91` prefix, the white search box, ID chips and marked matches, the bordered back arrow (also on the doctor page of P2), the profile header and buttons. What P3 had built without a wireframe is now drawn in `Designs/wireframe_mvp_v3_midnight/`; the list is in `DESIGN_SYSTEM.md` §9.

**Found here, fixed in `PRE_P4_REFACTOR.md` (older than P3, every module):** a NUL character inside any text field gave a 500 instead of a 400, because Postgres refuses it.

| Metric | Before | After |
|---|---|---|
| Unit and web tests | 447 | 530 |
| Integration tests | 611 | 811 |
| depcruise | 360 modules, 0 violations | 413 modules, 0 violations |
| Lint warnings | 5 | 5 (the same) |
| Initial JS (budget 278 kB) | 274.56 kB | 275.66 kB |

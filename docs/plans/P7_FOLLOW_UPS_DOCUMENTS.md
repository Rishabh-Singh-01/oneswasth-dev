# OneSwasth: P7 follow-ups and documents plan

> **Phase:** P7 Follow-ups & documents · **Status:** ✅ built 26 Dec 2026, not merged yet
> **Branch:** `feat/p7-follow-ups-documents`, cut from an up-to-date `main` (after #21). **All P7 work, starting with this plan, goes on this one branch**: at least one commit per work package, one PR at the end (squash merge). Push and open the PR only after asking the user.
> **Saved as:** `docs/plans/P7_FOLLOW_UPS_DOCUMENTS.md` (the first commit on the branch).
> **Sources of truth:** `PROJECT_SUMMARY.md` §4 (1, 11, 13, 15, 17), §5, §7, §9 · IA §4.5, §5.5, §7.4, §7.5, §8, §9 · Workflow (unified) §10, §11 · ADR §2, §3, §5, §7, §9 · `DATA_MODEL.md` §7, §8 · `CLAUDE.md` · `docs/standards/*` · `docs/design/DESIGN_SYSTEM.md` · v3 wireframes `receptionist_follow_ups`, `doctor_my_follow_ups`, `shared_patient_profile`, `shared_visit_detail`, plus parts of `doctor_my_queue` and `receptionist_patient_list`.
> **Exit (M3):** every in-scope workflow works end to end. M3 says "on staging"; staging waits for the deploy (before P8), so P7 proves it locally and in CI.

## Context

After P6 a clinic can run a mixed day and record notes, but the loop does not close. Nobody is told who should come back, and paper prescriptions and reports have no place. `/follow-ups`, `/my-follow-ups`, two profile tabs and three visit cards still say "Coming soon". P7 fills them. It is the last feature phase before reminders are sent (P8).

**On approval, only WP0 is done** (branch, this file, ROADMAP). The implementation starts when the user asks for it.

## 0. Ground rules

- All CLAUDE.md hard rules apply. Read the area's standards before writing code; cite rule IDs in commits and the PR.
- **The user is the sole commit author: no Claude trailer or attribution line** (GIT-AUTH-1).
- Every WP ends green on `typecheck`, `lint`, `depcruise`, `knip`, `test`, `check:drift`; from WP3 also `test:int`. Run `corepack pnpm gen` with every route change.
- Anything bigger than planned goes under *Implementation notes*: take the smallest safe option or ask.

## 1. Decisions

**Taken with the user (26 Dec 2026):**

| Topic | Decision |
|---|---|
| Wrong upload | **Replace** (a new version, the old one kept) and **Entered in error** (hidden from the normal list, with a reason; can be restored). Nothing is deleted. |
| Return visit | **Ask reception**: "Did they come for this follow-up?" in Add to queue. Preselected when due or overdue, not when upcoming. |
| Several pages | Several files at once with one type, date and visit. **Each file is its own document.** |
| Extras | Book appointment from a follow-up · Log call · "Follow-up due" filter in the patient list |
| My queue | The user asked for a recommendation: **yes, included.** It is drawn in v3 and reuses reads the profile needs. An extra like Last visit: if it fails to load, the queue works on. |

**Defaults to check** (they change or settle something the docs say; tell me if one is wrong):

| Topic | Decision | Why |
|---|---|---|
| Storage access | The API signs in to Storage as a **service account that can only add and read files in one bucket**. The Supabase secret key stays off the API. | Keeps the hard rule. The account cannot overwrite or delete a file, so the original is safe even if the API is compromised. S3 keys would open every bucket. |
| Document date | **Optional**, "Date unknown" when empty | IA §8.7 and Workflow §10.5 say optional; DATA_MODEL says required. |
| Correcting details | Type, name and document date can be corrected as well as the visit, with old and new value in the history. The file and the upload date never change. | A mistyped date is the likeliest mistake. ADR §7 now says the document date never changes. |
| Document name | Optional ("Lipid panel"). Without one, the type is shown. The device's file name is not stored. | v3 shows names; file names often contain the patient's. |
| Reminder wording | Only the chosen channel is shown. Nothing says scheduled, sent or delivered. | Nothing is sent until P8. v3 shows "delivered", which invariant 11 forbids. |

**Other defaults:**

| Topic | Decision |
|---|---|
| Who may change a follow-up | Reception, and every doctor of the clinic (§7). My follow-ups lists only those assigned to the doctor. |
| Assigned doctor | Optional. Prefilled with the source visit's doctor, or the doctor who creates it. Unassigned ones are on reception's list; a doctor takes one with "Assign to me" on the patient's profile. |
| Due date | Today to 2 years ahead. An edit that does not touch a past date is allowed. |
| Channel | Prefilled from the clinic's default. WhatsApp, SMS or Phone without a mobile number shows a hint and never blocks. |
| Log call | Reception, active follow-ups with channel Phone. Outcome: Reached, No answer, Wrong number. Changes no status. |
| Files | JPEG, PNG, WebP, PDF; 10 MB each, 10 at once. Photos become JPEG, 2000px, in the browser (also removes the photo's location). PDFs go up unchanged. |
| Files entered in error | Reason required. The entry stays visible under "Show entries made in error"; the file cannot be opened until restored. |
| Who may correct | Reception and every doctor: details, replace, error, restore. |
| Owner | No access, unless also a doctor. |

## 2. Rules for follow-ups (`shared/src/domain/follow-up.ts`, DOM-STATE-1)

| Action | From → to | Rules |
|---|---|---|
| Complete | active → completed | By its visit completing, or by hand |
| Cancel | active → cancelled | Optional reason |
| Reopen (correction) | completed or cancelled → active | Only if done by hand; one completed by a visit goes back by correcting the visit |

- **Due state** (overdue, due today, upcoming) is derived from `due_date` and the clinic's today, never stored.
- **Links:** `resulting_visit_id` (the visit it led to) and `appointment_id` (booked from it). It **stays active** while the patient is Registered, Waiting or Consulting.
- The visit completes, automatically or not → its active follow-ups complete. The visit is corrected away from Completed → those it completed become active again.
- A link to a cancelled visit, or to a cancelled or no-show appointment, no longer counts and may be replaced.
- **Booked from a follow-up:** the arrival links the visit without a question.
- One visit may answer several follow-ups. A visit never touches a follow-up nobody linked to it.

## 3. Data model

One generated migration, `0013_follow_ups_documents.sql`, with RLS and grants as in `0012`.

- **`follow_ups`**: `id`, `clinic_id`, `patient_id`, `source_visit_id?`, `assigned_doctor_id?`, `due_date`, `instructions?` (up to 500; health data), `reminder_channel`, `status`, `appointment_id?`, `resulting_visit_id?`, `completed_at?`, `completed_by_visit bool`, `cancelled_at?`, `cancel_reason?`, `version`, `created_by`, `updated_by?`, timestamps.
- **`follow_up_events`** (append-only): `kind` `status | edited | linked | call`, from and to status, due date and doctor, `visit_id?`, `appointment_id?`, `call_outcome?`, `is_correction`, `actor_id`, `at`.
- **`documents`**: `id`, `clinic_id`, `patient_id`, `visit_id?`, `type`, `title?` (up to 120; health data), `document_date?`, `sort_date` (document date, else the upload day), `error_at?`, `error_by?`, `error_reason?` (up to 200), `version`, `created_by`, `updated_by?`, timestamps.
- **`document_files`** (append-only): `id`, `clinic_id`, `document_id`, `version_number`, `storage_path` (unique), `mime_type`, `size_bytes`, `uploaded_by`, `uploaded_at`. The highest number is the current file.
- **`document_events`** (append-only; replaces DATA_MODEL's `document_visit_link_history`): `kind` `corrected | replaced | marked_error | restored`, from and to visit, type, title and date, `reason?`, `actor_id`, `at`.
- **Same patient, guaranteed by the database:** new unique `(clinic_id, id, patient_id)` on `visits` and `appointments`, and three-column FKs to them. A document or follow-up can never point to another patient's visit.
- **Indexes:** follow-ups `(clinic_id, due_date, id)` where active, the same per doctor, `(clinic_id, patient_id)`, and partial ones on the two links; documents `(clinic_id, patient_id, sort_date, id)` and `(clinic_id, visit_id)`.

**`bootstrap.sql` changes** (Storage belongs to Supabase, not to our migrations): the private bucket `documents` with its size and type limits, and SELECT and INSERT policies on `storage.objects` for the service account only. No UPDATE or DELETE policy. **User step: re-run it on staging.**

## 4. How it fits the API

**Modules.** As with `calendar` and `appointments`, two modules avoid an import cycle, because the queue must update follow-ups:

| Module | Holds | May use |
|---|---|---|
| `follow-up-links` (no routes) | `applyFollowUpStatus` (the only way to change a status: row, event, audit, signal), linking, following visits, the next due per patient, counts | `audit`; callers pass `today` |
| `follow-ups` | Routes: lists, create, edit, complete, cancel, reopen, calls | `follow-up-links`, `queue`, `clinic`, `audit` |
| `documents` | Routes, storage checks | `queue`, `clinic`, `audit`; the storage client is injected (BE-LAYER-3) |

`queue`, `appointments`, `patients` and `staff` use only `follow-up-links`.

**Hooks into existing code**
- `insertNewVisit` and `addToQueue` (`queue.visits.ts`) link the chosen follow-ups, and those of the appointment.
- `applyStatus` (`queue.status.ts`) calls `followUpsFollowVisits` after `followVisits`.
- `bookAppointment` (`appointments.booking.ts`) sets `appointment_id`.

**Locks** (extends BE-TX-3): … → appointments by id → **follow-ups by id, always last**. Follow-up commands take the clinic `FOR KEY SHARE` first through `lockClinicForQueue`; P6 found the deadlock that prevents. Document commands lock only the document row.

**Upload, in four steps** (no Storage call inside a transaction, BE-TX)
1. `POST /documents/upload-url`: the API checks the patient, type and size, and returns a signed URL for `clinic/<clinic>/patient/<patient>/<document>/<file>`.
2. The browser sends the file straight to Storage.
3. `POST /documents`: the API builds the path itself from the ids, never from the browser. It reads the stored size and type, and the first bytes, to see that the file really is a JPEG, PNG, WebP or PDF.
4. Only then are the rows written. A failed upload leaves no record.

**Service account:** `lib/supabase-storage.ts`, a typed `fetch` client like `lib/supabase-auth.ts`. It signs in with a password from the new env var `SUPABASE_STORAGE_PASSWORD`, keeps the token in memory and renews it before it expires; unreachable → 503. A new CLI command, `storage:setup`, creates or resets the account and marks it in `app_metadata`, which users cannot edit. The account has no `users` row, so our own API refuses its token.

**Left-over files** (uploaded, never confirmed): CLI `documents:sweep`, which lists them and deletes those older than 24 h only with `--delete`. The nightly job of ADR §6 moves to P8, when the worker gets its first rights.

## 5. API (`/v1`; contracts in `shared/src/api/follow-ups.ts` and `documents.ts`)

R = receptionist, D = doctor.

| Route | Roles | Notes |
|---|---|---|
| `GET /follow-ups?view=due\|upcoming\|completed\|cancelled&doctorId=&unassigned=` | R | Paged. Due and upcoming: oldest date first; the others newest first. With the counts for tabs and strip |
| `GET /follow-ups/mine?view=` | D | Own only |
| `GET /follow-ups/count` | R, D | Due and overdue, for the rail; a doctor's own |
| `GET /follow-ups/{followUpId}` | R, D | With its history and calls |
| `GET /patients/{patientId}/follow-ups?status=&visitId=` | R, D | Profile, visit, Add to queue |
| `POST /follow-ups` | R, D | Client UUIDv7; 201, replay 200 |
| `PATCH /follow-ups/{followUpId}` | R, D | Date, instructions, channel, doctor; active only |
| `POST /follow-ups/{followUpId}/complete` · `/cancel` · `/reopen` | R, D | `expectedVersion` |
| `POST /follow-ups/{followUpId}/calls` | R | `{ id, outcome }`; no version, two calls do not conflict |
| `POST /documents/upload-url` | R, D | Own limit per user (60 a minute) |
| `POST /documents` | R, D | Confirms the upload; 201, replay 200 |
| `GET /patients/{patientId}/documents?visitId=&errors=&cursor=` | R, D | Newest first by `sort_date`; with `count` |
| `GET /documents/{documentId}` | R, D | Files and history |
| `GET /documents/{documentId}/url?fileId=&download=` | R, D | Signed URL, 60 s. 409 while entered in error |
| `PATCH /documents/{documentId}` | R, D | Visit, type, title, date |
| `POST /documents/{documentId}/files` · `/mark-error` · `/restore` | R, D | `expectedVersion` |

**Changed contracts (additive):** `CreateVisitRequest` and `AddToQueueRequest` take `followUps?: { id, expectedVersion }[]`; `CreateAppointmentRequest` takes `followUp?`; `SearchPatientsRequest` takes `followUpDue?`; `PatientListItem` gains `followUp?`; `PatientVisit` gains document counts and `followUp?`; `DeactivationImpact` gains `activeFollowUps`.

- **New problem codes:** `upload_missing` (409: the file is not in Storage) and `file_invalid` (400: wrong type or size, or not what it claims to be).
- **Audit:** `follow_up.created | updated | completed | cancelled | reopened | linked | call_logged`, `document.uploaded | corrected | replaced | marked_error | restored | viewed`. Never instructions, title or reason. **`document.viewed`** is written whenever a link to a file is issued: who opened a medical document should be answerable.
- **Logs:** add `*.instructions`, `*.title`, `*.errorReason` and signed URLs to the redaction list.
- **Realtime:** new signal entities `follow_up` and `document`, ids only.

## 6. Screens

**Follow-ups** (`/follow-ups`, reception) and **My follow-ups** (`/my-follow-ups`, doctor)
- Tabs as drawn: Due and overdue, Upcoming, Completed, Cancelled. Tab and doctor filter (with "Unassigned") live in the URL.
- Strip: Overdue, Due today, Next 7 days, Calls to make. "Reminders not confirmed" waits for P8.
- Reception's row: Book appointment, Add to queue, Log call (phone only), and a menu with Edit, Mark completed, Cancel, Open profile. Once booked it shows the appointment's time; once the patient is here, "In clinic today" with the visit.
- The rail shows the number due, for both roles.
- One form for creating and editing. On the list screens its first field is the patient.

**Patient profile**
- **Documents:** list, upload, preview, and a menu with Download, Correct details, Replace file, Entered in error. Earlier versions and history open from the preview.
- **Follow-ups:** list, create, edit, complete, cancel, "Assign to me".
- **Overview:** the stat strip (visits, last visit, documents, next follow-up) and the Next follow-up card beside Today's visit. Tab counts for documents and due follow-ups.
- **Visit history:** the Records column ("1 Rx · 1 report · follow-up").

**Visit detail:** Prescriptions, Medical reports and Follow-up cards with their Add buttons. An "Other" document of the visit is listed under Medical reports with its type, otherwise nobody would see it there.

**Upload dialog**
- Drop or choose files, or take a photo on a phone. Then type, document date, name (one file only) and visit.
- From a visit, the visit is filled in and shown, because the user opened that visit. From the profile it starts as "Not linked to a visit" and never suggests today's (invariant 13).
- Each file shows its progress and result. If 2 of 5 fail, 3 are saved, the dialog says so and offers Retry for the 2. Closing during an upload asks first.

**Preview:** images in the dialog; a PDF gets an "Open PDF" link to a new tab, so the CSP stays as strict as it is.

**Other screens**
- **Add to queue:** the follow-up question, under the appointment question. Not asked when the chosen appointment was booked from that follow-up. If the follow-ups cannot be read, the patient can still be added.
- **My queue:** due follow-up and "3 on file · latest: …" beside the last visit.
- **Patient list:** "All" and "Follow-up due" chips, and the due state in the row.
- **Doctor detail (owner):** active follow-ups in the deactivate dialog.

## 7. Work packages (in order)

### WP0: Plan and baseline *(on approval)*
Create the branch and save this plan. ROADMAP: P6 merged (#21), P7 🟡; fix P6's status line. Commit `docs(p7): follow-ups and documents plan`.

### WP1: Prove the storage design
Before building on it, against the local stack (storage-api v1.112.4). Record the baseline (tests, bundle) first. Prove:
- the service account can issue upload and download URLs with only SELECT and INSERT;
- a second upload to the same path is refused, also with a URL that is still valid;
- a doctor's own token can neither list, read nor add files;
- the bucket enforces type and size;
- files can be stored so that the browser does not keep them on disk (SEC-CACHE-1), and the API can check that on confirm;
- `bootstrap.sql` may create the bucket and policies as `postgres`, twice in a row.

Keep these as `storage.int.test.ts`. **If the service account does not work, stop and ask**: every alternative weakens a hard rule.

### WP2: Shared contracts and domain
`domain/follow-up.ts`, `domain/document.ts`, both API files, the additive changes, limits, problem codes, i18n namespaces `followUps` and `documents` (en + hi). Unit tests for every status pair and due state.

### WP3: Schema, bootstrap, storage client, CLI
§3 and the client of §4; `storage:setup` and `documents:sweep`; env schema, `.env.example`, CI step. Extend `TENANT_TABLES`, the append-only test and the cross-clinic FK checks.

### WP4: Follow-ups API
`follow-up-links`, then `follow-ups`, then the hooks in queue and appointments, the patient filter and the deactivation count. Role-matrix rows and cross-tenant fixtures land with each route, including foreign ids in bodies.

### WP5: Documents API
Upload, confirm, list, open, correct, replace, error, restore. Tests include: another patient's visit, another clinic's ids, a renamed `.exe`, a wrong size, confirming without uploading, a retried confirm, Storage unreachable.

### WP6: Races, speed and demo data
- Races: complete visit vs cancel follow-up; two visits claiming one follow-up; book vs cancel; replace twice at once; correct vs mark as error. After each: no deadlock, no lost link, one current file.
- Measure with 20,000 follow-ups and 50,000 documents against PERF-API-1; record `EXPLAIN`.
- `db:seed`: follow-ups in every state and a few made-up documents.

### WP7: Web, follow-ups
`features/follow-ups`, two pages, the profile tab and card, Add to queue, booking from a follow-up, rail count, patient filter.

### WP8: Web, documents
`features/documents`: `lib/image.ts` (resize with the browser's own canvas instead of the `browser-image-compression` package of the ADR), upload queue (2 at a time), dialog, preview, list; visit cards; My queue. New icons, and new shared pieces in `/dev/components` (`FileDrop`, filter chips). Features stay isolated: pages pass one feature's parts to another (FE-LAYOUT-1).

MSW tests for WP7 and WP8: both roles, each 409, partly failed uploads, offline, empty states, closing while uploading.

**Bundle:** first load 232.85 of 241 kB, which stays. All files 2,312 of 2,410 kB; if both pages need more, raise that limit with the reason in the PR (PERF-WEB-6).

### WP9: E2E, docs, close-out
- **Playwright** `follow-up-documents.spec.ts`, own clinic: the doctor adds a follow-up and a prescription during a visit; reception sees both live, books from the follow-up, confirms arrival and completes the visit; the follow-up is Completed. Reception marks a document as an error and it disappears for the doctor.
- **Docs:** DATA_MODEL §1, §7, §8, §10; ADR §3, §5, §6, §7, §9 and module list; PROJECT_SUMMARY §9; DESIGN_SYSTEM §3, §6–9 (remove the deviations this closes); the runbook (env var, `storage:setup`, bootstrap re-run, sweep); SEC-UPLOAD-1; ROADMAP; CLAUDE.md (modules, lock order, storage account). Draw in v3 what was built without a drawing. Maintenance checklist, implementation notes, before/after numbers.

## 8. Critical files

- **API, changed:** `queue/queue.visits.ts`, `queue/queue.status.ts`, `appointments/appointments.booking.ts`, `patients/patients.repo.ts`, `patients/patients.recent.ts`, `visits/visits.repo.ts`, `db/live-signal.ts`, `config/env.ts`, `app.ts`, `db/bootstrap/bootstrap.sql`
- **Reused:** `withClinicTx`, `recordAudit`, `assertVersion`, `idInUse`, `foundOr404`, `decodeCursor`/`pageOf`, `assertPatientExists`, `ownDoctorIdOf`, `lockActiveDoctor`, `perUserLimit`; in the web `DialogForm`, `ConfirmDialog`, `LoadMore`, `QueryState`, `Menu`, `StatStrip`, `RadioCard`, `PatientPicker`, `AddToQueueButton`, `BookingDialog`
- **Web, changed:** `PatientProfilePage.tsx`, `VisitDetailPage.tsx`, `AddToQueueForm.tsx`, `use-visit-form.ts`, `MyQueueView.tsx`, `router.tsx`, `LiveUpdates.tsx`, `nav.ts`

## 9. Verification

1. In parallel: `typecheck`, `lint`, `depcruise`, `knip`, `test`. Then `check:drift`, the web build and `check:bundle`.
2. `db:bootstrap` and `db:migrate`, twice each, then `test:int`. `db:reset` wipes local data: ask first; CI covers the empty database.
3. `corepack pnpm e2e`, locally and in CI.
4. Browser walk-through, reception and doctor side by side:
   - Create a follow-up from the profile, a visit and the list; edit, cancel, reopen.
   - A patient with a due follow-up arrives: once with yes, once with no. Complete the visit, then correct it: the follow-up completes and comes back.
   - Book from a follow-up, cancel the appointment: it can be booked again.
   - Upload 3 photos and a PDF, with the network cut half-way. Replace one, mark one as an error, restore it, move one to another visit.
   - Open a file, wait 60 seconds and use the link again: refused. Sign out: nothing is left in the browser's cache.
   - Take a photo on a real phone, iPhone included.
5. The API log, realtime messages and `audit_events` hold no instructions, names, reasons or signed URLs.
6. Side-by-side with v3 and a Hindi read-through (the user's).

## 10. Risks

- **The storage account is a new pattern.** The Supabase docs say signed upload URLs need only [INSERT on `storage.objects`](https://supabase.com/docs/guides/storage/security/permissions) and that [S3 keys bypass every policy](https://supabase.com/docs/guides/storage/s3/authentication). How long an upload URL lives and what a second upload does were not confirmed there, so WP1 tests them first.
- **Hosted Storage is unproven** until the staging bootstrap is re-run, like realtime since P4. Do both before P8.
- **Free plan: 1 GB of files**, roughly 2,000 photos at 0.5 MB. Fine for testing, not for a pilot (Pro is planned before it).
- **Every visit completion now touches follow-ups.** A bug there could block the queue. The change is one call at the end of `applyStatus`, covered by the races in WP6 and the existing queue suites.
- **A signed link works for anyone who has it, for 60 seconds.** Accepted in ADR §7.
- **A large PR**, as in P4 and P6. If it grows too big, documents (WP5, WP8) can be cut off cleanly, but the branch stays one.

## 11. Out of scope

Sending reminders, consent and the patient's own channel, nightly sweep → P8. Dashboards → P9. Several pages in one document, OCR, viewer annotations, restricting who sees a document, moving a document to another patient (mark as error and upload again), recurring follow-ups, "In clinic today" chip, HEIC files on computers → not planned.

## Implementation notes

Built 26 Dec 2026, WP1 to WP9, on `feat/p7-follow-ups-documents`.

**What WP1 found (storage-api v1.112.4, local)**

- The service account works with SELECT and INSERT only. It cannot delete, move or overwrite; users can neither list, read nor add files.
- An upload URL lives for 2 hours. A path that has a file refuses a second one, also with a valid URL and `x-upsert`. So each attempt uses a new file id, and the old file is left for the sweep.
- A signed download sends **no `Cache-Control`**, even if the file was stored with `no-store`. The web therefore fetches files with `cache: "no-store"` and shows them from memory.

**Differences from the plan**

- **API:** `unassigned=` became `doctorId=unassigned`. The links are called `signedUrl`, which the log redaction covers. A link to a cancelled visit or a cancelled or missed appointment is left out when reading. The sweep refuses files of clinics it does not know.
- **Two requests confirming one upload at the same time** both succeed: one creates, the other gets 200.
- **`GET /follow-ups/{id}`** returns the history, but no screen shows it yet.
- **UI texts** came with WP7 and WP8, their first users.
- **Patient filter:** a `SegmentedControl` instead of chips.
- **Compared with v3 after the build (26 Dec 2026):** the plan calls the four tabs "as drawn", but v3 drew only three for My follow-ups; Cancelled was added. Brought in line with v3: Upload document in the top bar of the profile and the visit, the upload dialog (width, patient ID, doctor of each visit, help text), "1 due" on the tab, "In consultation now", age and gender in My follow-ups, a red Cancelled badge, Download at the top of the preview, and the visit cards. The Follow-up column was taken out of Patient search and Add walk-in. The reminder channel in My follow-ups is new in v3 as well.
- **Add to queue:** the queue feature reads the follow-ups itself, and waits for them before it shows the form. If they cannot be read, the form opens without the question.
- **Uploads show a state per file,** not a percentage: `fetch` cannot report progress. If only the confirmation failed, a retry does not send the file again.
- **PDFs open from memory** in a new tab, not from the signed link. Checked in Chrome with the production CSP; Safari and Firefox are not checked.
- **The profile's strip** has no Registered cell and no "not linked" count; visits read `25+` when there are more.
- **`LiveUpdates`** also marks patient lists as old, because their rows show the due state.
- **All built files:** the budget went from 2,410 to 2,520 kB. The growth is the code and texts of the two features; no font or image was added.

**Before and after**

| | Before | After |
|---|---|---|
| Unit tests | 857 | 946 |
| Integration tests | 1,374 | 1,709 |
| Browser tests | 5 | 6 |
| First load, JS (budget 241 kB) | 232.85 kB | 235.00 kB |
| All built files | 2,312 kB | 2,420 kB (budget 2,520) |

Local, with 20,000 follow-ups, 50,000 documents, 2,000 patients and 8,000 visits (p95): due list 13 ms, upcoming 8 ms, completed 25 ms, one doctor's 11 ms, count 4 ms, a patient's follow-ups 6 ms, a patient's documents 6 ms, a patient's visits 7 ms, patients with a follow-up due 8 ms, creating a follow-up 12 ms. `EXPLAIN` shows the indexes made for them (`follow_ups_active_due_idx`, `follow_ups_active_doctor_idx`, `follow_ups_closed_idx`, `follow_ups_patient_idx`, `documents_patient_idx`).

**Checked:** 489 lines of API log from the browser test, 14,795 realtime messages and the audit rows of the demo data hold no instruction, title, reason, name of the test patient or signed link. `db:bootstrap` and `db:migrate` run twice in a row.

**Not done yet**

- The parts of §9.4 that need a person: a photo from a real phone (iPhone included), and cutting the network by hand. A failed upload is covered by tests.
- The user's approval of what was drawn in v3 after the build (list in DESIGN_SYSTEM §9). The Hindi read-through.
- Staging: re-run `bootstrap.sql`, run `storage:setup`, set `SUPABASE_STORAGE_PASSWORD` (runbook §3d). Hosted Storage is unproven until then.

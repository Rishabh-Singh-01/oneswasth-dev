# OneSwasth — P2 clinic setup plan (Owner)

> **Phase:** P2 — Clinic setup · **Estimate:** 8.5–9 dev-days (ROADMAP says 1–1.5 wk; this is slightly over, because P2 also builds shared helpers: `<QueryState>`, `db-errors.ts`, `cursor.ts`, the clinic-date and format helpers) · **Status:** ✅ built 20 Dec 2026 (WP0–WP10 on `feat/p2-clinic-setup`); the manual walk-through (§6.3) and the visual check (§6.4) are the user's, then the PR
> **Branch:** `feat/p2-clinic-setup`, cut from an up-to-date `main`. **All P2 work, starting with this plan, goes on this one branch.** Commit at least once per work package; one PR at the end (squash merge). Push and open the PR only after asking the user.
> **Saved as:** `docs/plans/P2_CLINIC_SETUP.md` (the first commit on the branch).
> **Sources of truth:** `PROJECT_SUMMARY.md` §4, §5, §6, §7 · `ARCHITECTURE_DECISIONS.md` §2, §4, §8, §9 · `DATA_MODEL.md` §1, §2 · `CLAUDE.md` · `docs/standards/*` · `docs/design/DESIGN_SYSTEM.md` · wireframe `Designs/wireframe_mvp_v2/clinic_owner_clinic_settings_premium`.
> **Exit (ROADMAP):** a fresh clinic can be fully set up through the UI, and every change shows up in the audit log.

## Context

P1 gave us tenancy, auth, audit and an empty shell for each role. The owner's "Clinic setup" nav items are only "Coming soon" placeholders. Today a clinic can only be set up with the CLI, and the profile, hours, doctors and receptionist data that P3–P7 need (doctor IDs for queues, schedules for appointments, reminder channel for follow-ups) does not exist yet. P2 lets the owner set up the clinic until it is ready to run. It also turns the PRD's provisioning order (create inactive → owner sets up → checklist complete → admin activates) into working code.

## 0. Ground rules

- All CLAUDE.md hard rules apply: `withClinicTx` only, `recordAudit` in the same transaction, a foreign clinic's ID gives 404, client UUIDv7 creates with `ON CONFLICT (id) DO NOTHING`, `expectedVersion` → 409 `stale_version`, `ProblemCode`s only, camelCase JSON, no PHI in logs, `en` + `hi` keys together, no hard deletes, no `PUT`/`DELETE` (API-METH-1).
- Read the area's standards before writing code (backend, api-design, frontend, testing, domain), and cite rule IDs in commits and the PR.
- **Commits have the user as the sole author, with no Claude co-author trailer** (the standing preference in memory and GIT-AUTH-1).
- Every WP ends green on `typecheck`, `lint`, `depcruise`, `knip`, `test`, and `check:drift`. From WP2 on, `test:int` (local Supabase) also has to pass. Regenerate with `corepack pnpm gen` whenever routes change, and commit the result together with those routes.
- If an item turns out bigger than planned, write it under *Implementation notes* and take the smallest safe option or ask. Don't grow the scope.

## 1. Decisions

**Taken with the user (20 Dec 2026):**

| Topic | Decision |
|---|---|
| Adding staff accounts | **CLI only** (as in P1). The owner manages profiles, schedules and status. In the UI, "+ Add Doctor" / "Add Receptionist" opens a "Contact support to add a staff account" dialog. The Supabase secret key stays off the API. |
| Setup while inactive | **Yes.** The owner can use the setup routes and screens while the subscription is **Inactive**, but never while the clinic is **Suspended**. Other roles in an inactive clinic still see the inactive screen. |
| Owner deactivation of staff | **Deactivates the role membership only**, never the user. The pipeline blocks the user on their next request (no active membership → 403). No GoTrue ban is needed. An owner + doctor who loses the doctor role keeps owner access. Deactivating the whole account (and banning it) stays a CLI action. |
| Doctor schedule scope | **Weekly blocks only** (split shifts allowed), plus slot length. `doctor_date_exceptions` moves to **P6**. |

**Technical decisions in this plan** (to be recorded in the ADR and DATA_MODEL in WP10):

| Topic | Decision | Why |
|---|---|---|
| Doctor identity | `doctor_profiles.id` **equals the doctor membership id** (composite FK `(clinic_id, id)` → `clinic_memberships(clinic_id, id)`). `doctorId` everywhere (later visits, appointments, follow-ups) points to `doctor_profiles(clinic_id, id)`. | A FK to `doctor_profiles` guarantees the row is a doctor, which a FK to memberships cannot. There is one ID per doctor. |
| Profile status | No `status` column on `doctor_profiles`. The membership status is the only status. | One source of truth: the CLI `user:deactivate` already deactivates memberships. |
| Receptionist profile | **No `receptionist_profiles` table** (it would hold no fields). `receptionistId` = the membership id. | GEN-DRY-2: no speculative tables. |
| Names | `users.full_name` is the only name (DOM-NAME-1). The user edits it on their own Profile (`PATCH /v1/me` gains `fullName` and `email`). The owner does not edit staff names or mobiles: the mobile is the login ID, so changing it is a CLI job. Doctor profile fields (specialisation, registration number, room, slot length) are edited by the owner. | Avoids widening the `users_update` RLS policy. |
| Weekly hours and blocks without deletes | `clinic_hours` and `doctor_schedule_blocks` have `retired_at`. Saving the week retires the current rows and inserts new ones in one transaction, under `expectedVersion`. A partial index covers the active rows. | No hard deletes (BE-DB-3). We keep history of what the hours were on a date, which P6 needs for flagging. |
| Singleton edits | `PATCH /v1/clinic` (profile, `clinics.version`), `PATCH /v1/clinic/settings` (communication, `clinic_settings.version`), `PATCH /v1/clinic/hours` (the whole week, `clinic_settings.hours_version`), `PATCH /v1/doctors/{doctorId}` and `PATCH /v1/doctors/{doctorId}/schedule` (both `doctor_profiles.version`). | API-METH-1 (no PUT). A whole-week replace is a PATCH of the `weekly` field. |
| Holidays | `clinic_date_exceptions` (`closed` or `modified_hours`) are created with `POST` and a client id, and cancelled with the command `POST …/{exceptionId}/cancel` (`cancelled_at`, `cancelled_by`). Only one active exception per date. Only today or later (the server's clinic date) can be added. | API-METH-2, no deletes. |
| Weekday | ISO **1–7, Monday = 1** (`extract(isodow)`). Times are `time` in the DB and `"HH:MM"` (24h) in JSON, in 5-minute steps, with start < end (no overnight blocks). Blocks on the same day must not overlap. This is checked in shared Zod and with a DB check on start < end. | One rule used by the client and the server (FE-FORM-1). |
| Doctor blocks vs clinic hours | **Not enforced.** The UI shows a warning when a block is outside clinic hours. | Changing clinic hours must never invalidate doctor data (invariant 10: flag, never cancel). |
| Setup checklist | A pure `setupChecklist(facts)` in `shared/src/domain/setup.ts`. It has **5 mandatory items**: (1) clinic profile (name, address, city, phone), (2) an active owner account, (3) at least one active doctor with at least one weekly block, (4) an active receptionist, (5) clinic weekly hours set. Contact/communication and the logo are optional and never block. | The wireframe has 4 items. Adding hours is a **deviation** (appointments need them), recorded in DESIGN_SYSTEM §9. |
| `setup_status` upkeep | `refreshSetupStatus(tx, ctx)` (exported from `modules/clinic`) runs at the end of every setup mutation, in the same transaction. It switches between `setup_incomplete` and `pending_activation` and writes an audit row (`clinic.setup_status_changed`). It never touches `active`. The CLI `clinic:subscription … active` sets `setup_status = active`. It refuses an incomplete clinic unless `--force` is given, and prints the missing items. The CLI `user:*` commands also call `refreshSetupStatus`. | Readiness is stored and audited. Access still depends only on the subscription (PROJECT_SUMMARY §9.4). |
| Inactive-clinic access | `RouteAccess` gains `allowInactiveFor?: Role[]`. When the clinic is **inactive (not suspended)**, the pipeline lets the request through only if the caller holds one of those roles. The preset `setupAccess(...roles)` = `{ roles, allowInactiveFor: ["owner"] }`. `ownAccount` is unchanged. | Keeps the frozen pipeline order. Receptionists in an inactive clinic stay blocked, even on shared GET routes. |
| Impact preview | `GET /v1/doctors/{doctorId}/deactivation-impact` returns `{ activeDoctorsAfter, setupBecomesIncomplete, isSelf, weeklyBlocksKept }`. P4 adds `waitingVisits`, P6 adds `upcomingAppointments`, and P7 adds `activeFollowUps`, as additive fields (API-EVO-1). After deactivation the profile and schedule are kept, and later phases block new assignments to that doctor. | The roadmap requires an impact preview, and P2 shows only what exists today. |
| Lists | `GET /v1/doctors`, `/v1/receptionists`, `/v1/clinic/date-exceptions` use `CursorQuery` + `cursorPage`. `apps/api/src/lib/cursor.ts` is built now, not in P3. | API-LIST-1 consistency. |
| New ProblemCodes | `receptionist_already_active` (409) and `date_exception_exists` (409). Both are mapped from constraint names in `lib/db-errors.ts`. | BE-ERR-1, BE-ERR-2. |

## 2. Target changes (layout)

```
packages/shared/src/
  domain/{schedule.ts (Weekday, TimeOfDay, WeeklyBlocks + overlap check), setup.ts (setupChecklist),
          membership.ts (membership transitions, DOM-STATE-1), phone.ts (moved from auth/mobile.ts +
          normalizeIndianPhone for landlines), reminder.ts (ReminderChannel), status.ts}
  api/{clinic.ts, staff.ts, account.ts (+fullName, email)}
  problem.ts (+2 codes) · i18n/locales/{en,hi}/{clinic,staff}.json (+ nav, errors additions)
apps/api/
  db/migrations/0005_clinic_setup.sql (generated + appended RLS/grants) · 0006_clinic_setup_backfill.sql
  src/db/schema/{clinic.ts, staff.ts} (+ platform.ts: clinics.city)
  src/lib/{db-errors.ts, cursor.ts, clinic-date.ts}
  src/plugins/auth/{access.ts (allowInactiveFor, setupAccess), pipeline.ts}
  src/modules/clinic/{index.ts, clinic.routes.ts, clinic.service.ts, clinic.repo.ts, clinic.setup.ts}
  src/modules/staff/{index.ts, staff.routes.ts, staff.service.ts, staff.repo.ts}
  src/modules/platform/* (doctor profile on doctor role; refreshSetupStatus; activation guard)
  test/integration/{clinic, staff, setup-flow}.int.test.ts (+ cross-tenant, roles, grants-rls, platform)
apps/web/src/
  components/QueryState.tsx · lib/format.ts
  features/clinic/{api.ts, query-keys.ts, components/*, index.ts}
  features/staff/{api.ts, query-keys.ts, components/*, index.ts}
  features/auth/{components/Gate.tsx (setup mode)} · app/shell/{nav.ts, ShellRoute.tsx}
  pages/setup/{SetupSummaryPage, ClinicProfilePage, HoursPage, ContactPage, DoctorsPage,
               DoctorDetailPage, ReceptionistsPage}.tsx · pages/clinic-settings/ClinicSettingsPage.tsx
  pages/account/ProfilePage.tsx (edit name/email)
```

## 3. Data model (migration `0005_clinic_setup.sql`)

All tables are in schema `app` and follow BE-DB-1/2: `clinic_id`, `created_at`/`updated_at`, actor columns where they matter, composite in-clinic FKs, and constraint names `_key/_fkey/_check/_idx`. Postgres enums are built from the shared Zod enums, as `platform.ts` does.

- **`clinics`** + `city text` (nullable). The profile fields stay nullable, and the checklist requires them.
- **`clinic_settings`** (1:1, PK `clinic_id`): `reception_phone_e164?`, `whatsapp_number_e164?` (mobile only), `default_reminder_channel` enum `whatsapp|sms|phone|none` (default `whatsapp`), `version`, `hours_version`, `updated_by?`. The reminder offsets are **P8**.
- **`clinic_hours`**: `id`, `clinic_id`, `weekday smallint` (check 1–7), `opens_at time`, `closes_at time` (check `<`), `retired_at?`, `created_by`. Index `(clinic_id, weekday) where retired_at is null`.
- **`clinic_date_exceptions`**: `id`, `clinic_id`, `date`, `kind` enum `closed|modified_hours`, `opens_at?`, `closes_at?` (check: both set if and only if `modified_hours`, and `<`), `note?` (≤ 200), `cancelled_at?`, `cancelled_by?`, `created_by`. Unique `(clinic_id, date) where cancelled_at is null`. Index `(clinic_id, date, id)` for the cursor.
- **`doctor_profiles`**: `id` (= membership id), `clinic_id`, `specialization?`, `registration_number?`, `room?`, `slot_minutes smallint` default 10 (check 5–60, step 5), `version`, `updated_by?`. Composite FK `(clinic_id, id)` → memberships, and `unique (clinic_id, id)` as the target for later FKs. `photo_path` moves to **P7** (storage).
- **`doctor_schedule_blocks`**: `id`, `clinic_id`, `doctor_id` → `doctor_profiles(clinic_id, id)`, `weekday`, `starts_at`, `ends_at`, `retired_at?`, `created_by`. Index `(clinic_id, doctor_id, weekday) where retired_at is null`.
- **RLS + grants appended to the same migration** (BE-DB-4): ENABLE + FORCE, policies `clinic_id = app.current_clinic_id()` for SELECT/INSERT/UPDATE `TO app_api, app_worker`, no DELETE policy, and `REVOKE DELETE, TRUNCATE`. Hand edits to the generated file are noted at the top of the file (as in P1).
- **`0006_clinic_setup_backfill.sql`** (its own migration, BE-MIG-1): one `clinic_settings` row per clinic, and one `doctor_profiles` row per doctor membership (active or not). It is idempotent with `ON CONFLICT DO NOTHING`.
- From now on the platform services write these rows: `createClinic` → `clinic_settings`, `createUser`/`addRole` with doctor → `doctor_profiles` (same transaction).

## 4. API (all under `/v1`, clinic taken from the session)

| Route | Access | Notes |
|---|---|---|
| `GET /clinic` | `setupAccess("owner","receptionist","doctor")` | Profile + settings + `setupStatus`, with versions |
| `PATCH /clinic` | `setupAccess("owner")` | name, address, city, primaryPhone, email; `expectedVersion` |
| `PATCH /clinic/settings` | `setupAccess("owner")` | reception phone, WhatsApp number, default reminder channel |
| `GET /clinic/hours` | `setupAccess(all three)` | active weekly rows + `hoursVersion` |
| `PATCH /clinic/hours` | `setupAccess("owner")` | `{ expectedVersion, weekly: [{weekday, opensAt, closesAt}] }` |
| `GET /clinic/date-exceptions` | `setupAccess(all three)` | upcoming (from the clinic's today), cursor list sorted by date |
| `POST /clinic/date-exceptions` | `setupAccess("owner")` | client id; replay returns 200 |
| `POST /clinic/date-exceptions/{exceptionId}/cancel` | `setupAccess("owner")` | already cancelled → 409 `invalid_transition` |
| `GET /clinic/setup` | `setupAccess("owner")` | checklist items + status |
| `GET /doctors` | `setupAccess(all three)` | name, roles, status, profile, weekly-block count |
| `GET /doctors/{doctorId}` | `setupAccess(all three)` | profile + active weekly blocks + version |
| `PATCH /doctors/{doctorId}` | `setupAccess("owner")` | profile fields + `expectedVersion` |
| `PATCH /doctors/{doctorId}/schedule` | `setupAccess("owner")` | `{ expectedVersion, blocks }` |
| `GET /doctors/{doctorId}/deactivation-impact` | `setupAccess("owner")` | §1 shape |
| `POST /doctors/{doctorId}/deactivate` · `/reactivate` | `setupAccess("owner")` | membership transition from shared; reactivate refused (`invalid_transition`) if the user account is deactivated |
| `GET /receptionists` | `setupAccess(all three)` | active + deactivated, newest first |
| `POST /receptionists/{receptionistId}/deactivate` · `/reactivate` | `setupAccess("owner")` | reactivate while another is active → `receptionist_already_active` |
| `PATCH /me` | `anyRole` (unchanged) | + `fullName`, `email` (strict, trimmed) |

- Each mutation runs in one `withClinicTx` and calls a repo that filters on `clinic_id` explicitly. Then it writes `recordAudit` and, for setup-relevant changes, calls `refreshSetupStatus`, all in the same transaction (BE-TX-1, BE-TX-4).
- **Audit actions:** `clinic.profile_updated`, `clinic.settings_updated`, `clinic.hours_updated`, `clinic.date_exception_added`, `clinic.date_exception_cancelled`, `clinic.setup_status_changed`, `doctor.profile_updated`, `doctor.schedule_updated`, `membership.deactivated`, `membership.reactivated` (with `role`), `user.updated`. For `user.updated` the diff stores only **field names** for name and email. It never stores the values, as P1 does for names and mobiles.
- Every route uses `guardedSchema`. GET responses list their columns explicitly (BE-QRY-1). Lists are bounded (BE-QRY-2).

## 5. Work packages (in order)

### WP0 — Branch, plan, baseline (≈0.25 d)
- `git switch main && git pull && git switch -c feat/p2-clinic-setup`. Save this plan as `docs/plans/P2_CLINIC_SETUP.md` and set ROADMAP P2 to 🟡. Commit `docs(p2): clinic setup plan`.
- Record the baseline in Implementation notes: unit and integration test counts, depcruise, bundle size, and the `openapi.json` hash.

### WP1 — Shared contracts and domain (≈0.75 d)
- `domain/schedule.ts`: `Weekday`, `TimeOfDay` (`HH:MM`, 5-minute steps), `WeeklyBlocks` (refine: start < end, no overlap per day, ≤ 6 blocks a day). `domain/setup.ts`: `SetupItem` enum + `setupChecklist(facts)` → items + `isComplete`. `domain/membership.ts`: `canTransitionMembership(from, to)`. `domain/phone.ts`: move `auth/mobile.ts` here (DOM-PHONE-1, second use), and add `normalizeIndianPhone` (landline or mobile, `+91` + 10 digits) and `formatIndianPhone` for display. `domain/reminder.ts`: `ReminderChannel`.
- `api/clinic.ts`, `api/staff.ts`: the request and response schemas from §4 (strict, trimmed, names without a `Schema` suffix). `api/account.ts`: `UpdateMeRequest` + `fullName?`, `email?` (at least one field).
- `problem.ts`: the two new codes. i18n: `clinic` and `staff` namespaces, plus `errors` and `nav` additions, `en` + `hi` (Hindi is a draft for P9).
- Unit tests: overlap and boundary cases, the checklist truth table, membership transitions, phone normalisation (`packages/shared/test`).

### WP2 — Schema, migrations, RLS (≈1 d)
- Drizzle `schema/clinic.ts`, `schema/staff.ts`, `clinics.city`. Run `db:generate` → `0005_clinic_setup.sql`, append the RLS and grants, then write `0006_clinic_setup_backfill.sql`.
- Tests: extend `grants-rls.int.test.ts` (no DELETE, no TRUNCATE on the new tables, RLS forced) and `platform-rls.int.test.ts` (cross-clinic reads and writes get nothing). Run the backfill on seeded P1 data, then `db:reset` + migrate twice.
- Platform services create `clinic_settings` and `doctor_profiles`. Extend `platform.int.test.ts`.

### WP3 — API foundations (≈0.5 d)
- `plugins/auth/access.ts`: `allowInactiveFor` and `setupAccess`. `pipeline.ts` step 3: inactive + a held role in `allowInactiveFor` → pass, while suspended always fails. Unit tests in `auth-pipeline.test.ts` and integration cases (owner passes while inactive, receptionist gets 403 `clinic_inactive`, owner gets 403 when suspended).
- `lib/db-errors.ts`: `mapDbError(err, { <constraint>: () => AppError })` for 23505/23503 (BE-ERR-2). `lib/cursor.ts`: encode and decode `{ sortKey, id }` as base64url, rejecting a bad cursor with `validation_failed`. `lib/clinic-date.ts`: `clinicToday(tz)` from the DB clock. Unit tests for each.

### WP4 — `clinic` module (≈1.25 d)
- Routes, service and repo for profile, settings, hours, date exceptions, and setup. `clinic.setup.ts`: `loadSetupFacts(tx, clinicId)` (one query batch) and `refreshSetupStatus(tx, ctx)`, both exported from `index.ts` for `staff` and `platform`.
- Hours and schedule replace: lock the parent row (`clinic_settings` / `doctor_profiles`) `FOR UPDATE`, check `expectedVersion`, retire the active rows, insert the new ones, bump the version, audit. The lock order is documented (BE-TX-3): clinic, then settings, then doctor.
- `clinic.int.test.ts`: the happy path and problem paths for each route (stale version, invalid times, overlap, past date, duplicate date, replayed create, cancel twice), an audit row per mutation, and the setup status flipping both ways.

### WP5 — `staff` module, account and CLI (≈1.25 d)
- Doctors: list, detail, profile PATCH, schedule PATCH, impact, deactivate and reactivate. Receptionists: list, deactivate and reactivate. Each transition is checked against `domain/membership.ts`, and a foreign or missing ID gives 404.
- `PATCH /v1/me`: `fullName` and `email`.
- Platform/CLI: call `refreshSetupStatus` after `user:*` changes. `clinic:subscription … active` sets `setup_status = active`, refuses an incomplete checklist without `--force`, and prints the missing items. Update `cli.int.test.ts` and `platform.int.test.ts`.
- `staff.int.test.ts`: the happy and problem paths, including owner + doctor deactivating their own doctor role (keeps owner access, and `/me` shows no doctor role), a deactivated doctor getting 403 on the next request, reactivating while the user is CLI-deactivated being refused, and the receptionist uniqueness rule.

### WP6 — Tenancy and role coverage (≈0.5 d)
- `cross-tenant.int.test.ts`: fixtures for every `{doctorId}`, `{receptionistId}` and `{exceptionId}` route (B's ID with A's token → 404; A's own ID works). Remove the P1 test-only route if real ones now cover the harness.
- `roles.int.test.ts`: a row for every new route × {receptionist, doctor, owner, owner + doctor}, plus inactive-clinic rows (owner allowed, others `clinic_inactive`).
- `setup-flow.int.test.ts`: the exit scenario through the API: CLI-created inactive clinic → owner completes every item → `pending_activation` → CLI activates → `active`; then the audit log lists every action in order.

### WP7 — Web foundations (≈0.5 d)
- `components/QueryState.tsx` (loading skeleton or spinner, `EmptyState`, error `Alert` with Retry; FE-ASYNC-1) and a catalog entry on `/dev/components`.
- `lib/format.ts`: `formatClinicDate`, `formatClinicTime`, `formatTimeOfDay` (`"14:30"` → `2:30 pm`, locale from i18n), `formatWeekday` (DOM-DATE-1). Unit tests.
- Gate "setup mode": `access === "inactive"` and the user holds owner → the shell with only the owner section and Profile, plus a "Pending activation / setup incomplete" banner. Suspended, and non-owners, still see `/inactive`. `navFor(roles, { setupOnly })`. Add `/clinic-settings` to the doctor nav (view-only), and hide it when the user is also owner. Update `nav.test.ts` and `shell.test.tsx`.

### WP8 — Web owner screens (≈2 d)
Built from the v2 wireframe with `PageHeader` + `PageBody width="settings"`, the Card family, `Field`, `Table`, `Dialog` and `Badge` (FE-DS-1). Forms use react-hook-form + `zodResolver(<shared request>)`. A create form generates one UUIDv7 per form instance. `validation_failed` maps to field errors and `stale_version` shows a "changed elsewhere, reload" alert (FE-FORM-1).
- `/setup`: the checklist card (5 items, each linking to its page, status badges), the status pill, and the permission-boundary note.
- `/setup/profile`, `/setup/contact`: forms.
- `/setup/hours`: a weekly editor (per day: closed, or 1–3 rows with time selects) plus the holidays table (upcoming, add dialog, cancel confirm).
- `/setup/doctors`: a table (avatar, name, specialisation, room, status, "Owner" chip) and an "Add Doctor" contact-support dialog. `/setup/doctors/:doctorId`: profile form, weekly schedule editor (shared with hours, with the "outside clinic hours" warning), and a deactivate dialog that fetches the impact preview first. Reactivate is a single confirm.
- `/setup/receptionists`: the single-account card or table, deactivate and reactivate with a confirm, the one-receptionist note, and the contact-support dialog.
- Web tests (MSW, TEST-WEB-1/2): each form's save, validation, and stale-version paths; the impact dialog; the setup-mode gate.

### WP9 — View-only Clinic Settings and profile edit (≈0.5 d)
- `/clinic-settings` (receptionist and doctor): tabs for Profile, Hours & holidays, Contact, Doctors and Reception. These reuse the read-only view components from WP8 and show the "View-only" badge.
- `ProfilePage`: edit name and email (Save Changes, as in the wireframe). Mobile stays read-only, with a "contact support to change" hint.

### WP10 — Docs and close-out (≈0.5 d)
- ADR §2 (`allowInactiveFor`, setup mode), §4 (owner deactivates roles, CLI deactivates accounts), §8 (new codes, `cursor.ts`). DATA_MODEL §1–2 (doctor id = membership id, no receptionist profile, `retired_at`, ISO weekday, doctor exceptions moved to P6). DESIGN_SYSTEM §8 (P2 ✅) and §9 deviations (5 checklist items, Add Doctor = contact support, separate pages instead of one scrolling page). Runbook: the activation step and `--force`. CLAUDE.md: module list (`clinic`, `staff`). ROADMAP: P2 items ✅, the missing owner-checklist wireframe on the launch track, and the doctor exceptions note on P6.
- Maintenance checklist (ROADMAP): knip, `pnpm audit --prod`, outdated triage, doc drift. Fill in Implementation notes with a before/after metrics table.

## 6. Verification (exit checklist)

1. `corepack pnpm typecheck && corepack pnpm lint && corepack pnpm depcruise && corepack pnpm knip && corepack pnpm test && corepack pnpm check:drift` all green.
2. `corepack pnpm db:start && corepack pnpm db:reset && corepack pnpm test:int` green, including the cross-tenant, roles, grants-rls and the new `setup-flow` suite.
3. **Manual walk-through on the local stack** (`corepack pnpm dev`):
   - `pnpm cli clinic:create`, then `user:create` for an owner + doctor, a doctor and a receptionist (the clinic stays inactive).
   - Owner logs in, sees setup mode with the banner, fills in profile, hours + a holiday, contact, doctor profiles and schedules. The checklist reaches "Pending activation".
   - The receptionist logging in now still sees the inactive screen.
   - `pnpm cli clinic:subscription <code> active` → the status becomes Active. The receptionist and doctor now see view-only Clinic Settings.
   - Owner deactivates a doctor (the impact preview shows), and that doctor's open session is signed out on its next request. Then reactivate.
   - Check `audit_events` for the clinic: one row per change above.
4. Visual side-by-side with `clinic_owner_clinic_settings_premium` (the user's check), with the Hindi layout spot-checked.

## 7. Risks

- **The setup-mode gate is the riskiest change** (pipeline step 3 and the web Gate). It is covered by unit and integration tests for inactive vs suspended × role, and by a mutation check (drop the `allowInactiveFor` check → tests fail).
- **The whole-week replace under concurrency**: parent row lock + `expectedVersion`, with a test for two saves from the same version (one gets 409).
- **Backfill on staging and prod**: the migration is idempotent. Re-run the backfill check at the first deploy (before P4).
- **Scope creep from the wireframe** (logo upload, room assignment logic, multiple receptionists): out of scope, see §8.

## 8. Out of scope (moves later)

- Clinic logo and doctor photo upload → P7 (storage). Reminder timing offsets → P8. Doctor date exceptions → P6. Live doctor availability → P4.
- Owner-created staff accounts, changing a mobile number, and multiple receptionists → CLI or post-MVP.
- Flagging appointments after hours or schedule changes → P6 (no appointments exist yet). The hook point is the hours and schedule services.
- Impact counts for visits, appointments and follow-ups → P4, P6, P7 (additive fields).

## Implementation notes
_(filled in per WP during the build)_

**WP1 (shared contracts).** `UpdateMeRequest` (`fullName`, `email`) moved to WP5 so the contract changes together with the `PATCH /v1/me` handler (widening it earlier would accept fields the API silently ignores). Landline phone numbers allow a first digit of 1-9 (Delhi's STD code is 11). Unit tests: 339.

**WP2 (schema, migrations, RLS).**
- `0005_clinic_setup.sql` was renamed from drizzle's generated name; the journal tag was updated to match. Two hand edits are noted at the top of the file: `clinic_date_exceptions.kind` is schema-qualified (drizzle emitted the enum type unqualified), and the RLS + grants section is appended.
- `0006_clinic_setup_backfill.sql` has to switch FORCE RLS off on `clinic_settings` and `doctor_profiles` for its two inserts and back on afterwards: FORCE applies to the table owner and no policy admits the migration role. Checked by running it twice on raw rows (idempotent, FORCE restored). `db:reset` twice is clean.
- Platform services: `createClinic` inserts the settings row; `createUser` and `addRole` insert the doctor profile (`repo.insertStaffMemberships`, same transaction).
- `rawSeed().cleanup()` now clears the five new tables first (`SETUP_TABLES`).
- Integration tests: 200 passing, including the new RLS, grants and platform cases.

**WP3 (API foundations).**
- `allowInactiveFor` and `setupAccess(...roles)` are in `plugins/auth/access.ts`. Pipeline step 3 moved into `assertClinicOpen`, and step 1 into `authenticate`, to stay under the line limit; the order is unchanged. An inactive clinic admits only a caller holding a role in `allowInactiveFor`; a suspended clinic never does; step 5 still enforces the route's own roles.
- Mutation check done: forcing the setup gate open, or letting a suspended clinic through, fails the unit tests.
- `lib/db-errors.ts` has `mapDbError(err, byConstraint)`. It returns the mapped `AppError`, or the original error, so callers write `throw mapDbError(...)`. It handles 23505 and 23503.
- `lib/cursor.ts` adds `pageOf(rows, limit, sortKeyOf)` on top of encode/decode. Queries fetch `limit + 1` rows.
- `lib/clinic-date.ts` has `clinicToday(tx, timezone)`, which reads the DB clock.

**WP4 (`clinic` module).**
- Routes are split over three plugins (`clinic.routes.ts`, `clinic.hours.routes.ts`, `clinic.exceptions.routes.ts`) to stay under the function-length lint limit; one module, one `index.ts`.
- Lock order is simpler than planned: every setup mutation locks the **clinic row first** (`repo.lockClinic`), then settings. That also serialises setup edits per clinic, which is fine at this volume, and makes `refreshSetupStatus` deadlock-free.
- `clinics.version` is bumped by the CLI's `setSubscription` too (existing `updateClinic`), so a clinic's profile `version` is not always 1 on a fresh clinic. The web form must read it from `GET /v1/clinic`, never assume 1.
- `refreshSetupStatus` is already called from the platform `createUser`, `addRole`, `deactivateUser` and `reactivateUser` (moved up from WP5 so the export is used). `loadSetupFacts` stays internal until `staff` needs it (deactivation impact).
- Response phone fields are plain strings (lenient), request fields are strict E.164: a row created by the CLI with a free-text phone must not break `GET /v1/clinic`.
- Added `lib/service-utils.ts` (`definedFields`, `actorOf`) for PATCH handling, and the P2 audit actions to `AuditAction`.
- `cross-tenant` gets a fixture for the cancel route; the role matrix has a row for every clinic route (the matrix learned `:param` substitution). Inactive-clinic rows come in WP6.
- Tests: 287 integration (43 in `clinic.int.test.ts`), 357 unit.

**WP5 (`staff`, account, CLI).**
- `staff` has three route plugins (`staff.doctors.routes.ts`, `staff.status.routes.ts`, `staff.receptionists.routes.ts`) for the function-length limit. `lockClinicForSetup` and `loadSetupFacts` are exported from `modules/clinic` so staff and platform share the lock order and the checklist.
- A `FOR UPDATE OF <table>` over a join cannot be generated by Drizzle for a schema-qualified table (Postgres rejects it), so `lockMembership` locks the membership row alone and reads the user's status in a second query.
- `PATCH /v1/me` takes `fullName` and `email` (whitespace collapsed in the service, DOM-NAME-1). The audit row keeps the language value, but for name and email only the field *names* (`changedFields`), never the values.
- Deactivating a doctor or receptionist changes the **membership only**; the user account stays active, the pipeline blocks the next request (403 `forbidden`, no active membership), and the doctor's profile and schedule are kept. Reactivation is refused (`invalid_transition`) while the account is deactivated.
- `clinic:subscription active` now needs a complete checklist, names what is missing, and takes `--force` (recorded in the audit row with the missing items). `setup_status` follows the subscription: `active` when subscribed, otherwise the checklist's state. Existing callers (fixtures, seed, tests) pass `force: true`.
- `0006_clinic_setup_backfill.sql` also marks already-subscribed clinics `setup_status = 'active'` (FORCE RLS on `clinics` is switched off for that statement only).
- Tests: 378 integration, 357 unit. `staff.int.test.ts` has 32 cases; cross-tenant fixtures and role-matrix rows exist for every new route.

**WP6 (tenancy and role coverage).**
- The cross-tenant harness no longer has a test-only route: every fixture runs against a real route (`GET /v1/doctors/:doctorId` stands in for the "own ID works" and "foreign looks like missing" checks). The role matrix keeps its `_test/*` routes, because they cover role combinations no real route has (receptionist-only, owner-or-doctor).
- The role matrix now runs every row three times: active, **inactive** and **suspended**. The inactive expectation is derived from each route's declared access (own-account routes ignore the state, setup routes admit the owner, everything else is `clinic_inactive`), and a separate check asserts that every `/v1/clinic`, `/v1/doctors` and `/v1/receptionists` route declares `allowInactiveFor: ["owner"]`.
- The matrix sends hundreds of requests, so each (clinic, role) pair uses its own client address to stay under the global 300/min rate limit; the limit itself is unchanged.
- `setup-flow.int.test.ts` runs the exit scenario with the real CLI as a child process (clinic and three users, temporary passwords changed through the API), the owner completing every item through the API, `pending_activation`, `clinic:subscription active` without `--force`, view-only access for the other roles, deactivating and reactivating a doctor, and finally the whole audit trail in order, with no names, mobiles or free-text notes in it.
- Tests: 606 integration, 357 unit.

**WP7 (web foundations).**
- `isSetupMode(me)` (`features/auth/roles.ts`) is the one rule: `access === "inactive"` and the user holds owner. The Gate has a new `setup` kind and takes a list (`allow={["ok", "setup"]}`), so the shell routes serve both states; a suspended clinic's owner, and every non-owner, still land on `/inactive`.
- `navFor(roles, { setupOnly })` keeps just the owner section in setup mode (Profile stays reachable from the user block). The doctor nav gained a view-only `/clinic-settings`, hidden when the same user is an owner.
- The banner (`features/clinic/SetupBanner`) reads `GET /v1/clinic/setup` and is only mounted in setup mode, so an active clinic never makes that call. The `clinic` feature's other exports (`useSetup`, `clinicKeys`) join the index when WP8 uses them (knip).
- `lib/format.ts` takes the language as an optional last argument (default: the current i18n language) so `lib/` stays a leaf. A `clinicDate` (`YYYY-MM-DD`) is shown as that day with no timezone shift; an instant is shown in the clinic's timezone.
- `QueryState` has a catalog entry (all four states). Tests: 381 web, initial JS 272.8 kB of 289 kB.

**WP8 (owner screens).**
- Two features: `features/clinic` (checklist, profile, contact, weekly hours, holidays) and `features/staff` (doctors, doctor detail, receptionists). Seven thin pages in `pages/setup/`, all lazy chunks, behind a new `OwnerOnly` layout route (a non-owner who types `/setup/...` is sent home; the API is still the authority).
- Setup-affecting mutations in both features invalidate the shared `setupKeys` family from `lib/query-keys.ts`, so the banner and checklist refresh without one feature importing the other. The clinic name change also refreshes `/v1/me` (the rail).
- Forms validate with the **shared request schema** through `lib/form.ts` `requestResolver` (the form's text is turned into the request, parsed, and each issue lands on the field of the same name). `changedFields` sends only edited fields (`null` clears, API-FIELD-1), phones as E.164. Messages: the shared refine codes map to `clinic:validation.*`, everything else reads "Check this value.".
- `WeekEditor` (in `components/`, used by hours and the doctor schedule): per day closed or up to three blocks; time selects step by 15 minutes, but a stored 5-minute value stays selectable. The rows are validated with the shared `WeeklyHours`/`WeeklyBlocks` before sending; the first issue is shown under its row. The doctor's "outside the clinic's hours" warning uses `isOutsideClinicHours` and never blocks saving.
- A create form (the holiday dialog) takes one UUIDv7 per opening. `stale_version` shows the "changed by someone else" warning with a Reload that refetches the record and resets the form.
- Deactivating a doctor reads the impact preview first (never cached across openings); reactivating a doctor or receptionist is a single confirm.
- The `mockApi` test helper tolerates body-less POSTs. Web tests: 401.
- `apps/web/package.json` now says `"sideEffects": ["*.css"]` so the barrels tree-shake: the shell imports only `SetupBanner` from `features/clinic`. Initial JS is 280.8 kB of 289 kB (the hours/holidays/doctor screens are separate chunks).

**WP9 (view-only settings, profile edit).**
- `/clinic-settings` is a lazy route in the shell (not under `OwnerOnly`). The tab is a search param (`?tab=profile|hours|contact|doctors|reception`, FE-STATE-1) rendered as links; an unknown value shows the profile. It reuses the WP8 holidays card, doctors table and receptionists table with `readOnly`, plus small read-only views (`ClinicProfileView`, `ContactView`, `WeeklyHoursView`). The page and nav item exist for doctors and receptionists only (an owner uses `/setup/*`).
- The Profile page's details card is now `ProfileDetailsForm`: name and email editable (`PATCH /v1/me`, validated with `UpdateMeRequest`), mobile read-only with a "contact support" hint. The answer of the save replaces the cached `/v1/me`, so the rail shows the new name at once. An email can be changed but not cleared: the contract has no `null` for it.
- Web tests: 408. Initial JS 282.2 kB of 289 kB.

**WP10 (docs and close-out).**
- Updated: ADR §2 (setup mode, `setupAccess`, activation guard), §4 (own name and email, who deactivates what), §8 (new codes, `cursor.ts`, `mapDbError`, clinic date); DATA_MODEL (settings, `doctor_profiles` id = membership id, no receptionist profile, ISO weekday, `retired_at`, doctor exceptions moved to P6); DESIGN_SYSTEM §8 and §9 (six deviations); the environments runbook (hand-over to the owner, the activation guard and `--force`); CLAUDE.md (module list, setup lock order); ROADMAP (P2 ✅, P6 gets the doctor exceptions, the wireframe note, the maintenance run).
- Not done here, by design: §6.3 (manual walk-through on the local stack) and §6.4 (visual side-by-side with the wireframe, Hindi spot-check) need the user. The local GoTrue still holds old demo accounts, so `db:seed` fails with "auth account already exists"; clear them before the walk-through (not done: it deletes accounts).

**Metrics (before: end of the UI foundation; after: end of WP10).**

| | Before | After |
|---|---|---|
| Unit and web tests (`pnpm test`) | 290 | 408 |
| Integration tests (`test:int`) | not recorded at WP0 (181 at the standards phase) | 606 |
| API operations in `openapi.json` | 4 | 23 |
| Migrations | 5 files (0000–0004) | 7 (adds 0005, 0006) |
| Web initial JS (gzip, budget 289 kB) | 269.7 kB | 282.2 kB |
| Lint | 5 warnings | 5 warnings |
| depcruise | 0 violations | 0 violations (333 modules) |
| `pnpm audit --prod` | clean | clean |


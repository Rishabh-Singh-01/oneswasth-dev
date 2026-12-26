# OneSwasth: P6 appointments plan

> **Phase:** P6 Appointments · **Status:** ✅ built 26 Dec 2026, not merged yet. Results and differences are in the implementation notes at the end
> **Branch:** `feat/p6-appointments`, cut from `main` after #17. **All P6 work, starting with this plan, goes on this one branch**: at least one commit per work package, one PR at the end (squash merge). Push and open the PR only after asking the user.
> **Saved as:** `docs/plans/P6_APPOINTMENTS.md` (the first commit on the branch).
> **Sources of truth:** `PROJECT_SUMMARY.md` §4 (1–5, 9, 10, 16, 17), §7 · IA §4.4, §5.3, §6.4, §6.7, §11.2, §12 · Workflow §4.1, §5, §6.3, §8, §12, §13 · ADR §2, §3, §5, §8, §9 · `DATA_MODEL.md` §2, §4, §5 · `CLAUDE.md` · `docs/standards/*` · `docs/design/DESIGN_SYSTEM.md` · v3 wireframes `receptionist_appointments`, `doctor_my_appointments`, plus the appointment parts of `receptionist_dashboard` (close-day dialog), `receptionist_queue`, `doctor_my_queue` and `clinic_owner_doctor_detail`.
> **Exit:** a mixed day of appointments and walk-ins works, with no automatic priority given to either.

## Context

After P5 a clinic can run a walk-in day and record what happened. Expected arrivals have no place yet: `/appointments` and `/my-appointments` say "Coming soon", and doctors' weekly schedules are stored but used for nothing. P6 adds booking against those schedules and Confirm Arrival, which feeds the queue from P4. It also flags appointments that a schedule change, holiday, leave or absence has affected. P8 later sends reminders for these appointments.

## 0. Ground rules

- All CLAUDE.md hard rules apply. Read the area's standards before writing code; cite rule IDs in commits and the PR.
- **The user is the sole commit author: no Claude trailer or attribution line** (GIT-AUTH-1).
- Every WP ends green on `typecheck`, `lint`, `depcruise`, `knip`, `test`, `check:drift`; from WP2 also `test:int`. Run `corepack pnpm gen` with every route change.
- Anything bigger than planned goes under *Implementation notes*: take the smallest safe option or ask.

## 1. Decisions

**Taken with the user (26 Dec 2026):**

| Topic | Decision |
|---|---|
| Completion | **The appointment completes with its visit**, in the same transaction. Correcting the visit moves it back. Arrived, Cancelled and No-show stay manual. (Replaces "all manual" in the roadmap.) |
| Booking times | **Free slots only**, inside the doctor's schedule and the clinic's opening hours. No free-typed times. Anyone extra is a walk-in. |
| Live availability | **Only Absent flags** today's remaining appointments. Delayed and Temporarily unavailable do not. |
| Extras | **Walk-in check:** adding a patient who has an appointment today asks whether they came for it, and links the two. |
| Not chosen | Appointments on the patient profile, and leave as a date range. Leave is entered **one day at a time**. |

**Technical and product defaults** (say so if any is wrong; recorded in the docs in WP9):

| Topic | Decision | Why |
|---|---|---|
| Slots | Computed, never stored. A slot starts every `slotMinutes` from the start of each open stretch (doctor's blocks ∩ clinic hours) and must fit in it whole. | Schedules change; stored slots would go stale. |
| Length | The appointment stores its own `slot_minutes`. Changing a doctor's slot length moves and flags nothing. | Old bookings keep their length. |
| Double-booking | The API checks for **overlap** under the doctor's row lock. A partial unique index on the start time is the backstop. | With mixed lengths, 10:10 and 10:15 can overlap without sharing a start time. An exclusion constraint would need another Postgres extension on every environment. |
| How far ahead | From now to 180 days. A slot that has started cannot be booked. | A late patient is a walk-in. |
| Booking for an absent doctor | Refused for today. Temporarily unavailable still allows a later slot today. | An appointment is an expected arrival, not a queue assignment. |
| Flag | Stored as `attention_reason`. The reason a receptionist chose to keep is stored as `kept_reason`, and that same reason does not flag again. A flag clears by itself when the appointment fits again. | Saving an unrelated schedule change must not bring back a flag someone has dealt with. |
| Confirm Arrival | Today's appointments only, before or after the time. Creates one Registered visit with the appointment's doctor and reason. Refused while the day is closed. | Invariants 3, 4 and 16. |
| No-show | From the appointment's start time on, also on later days. | Before that nobody can know; someone who calls is Cancelled. |
| Undo | Fixed list, §2. | Same approach as visits (P4). |
| Patient on a booking | Cannot be changed. Cancel and book again. | The history would otherwise belong to two people. |
| New patient | "Register new patient" opens the existing registration and comes back to the booking with that patient. | One registration form, with its duplicate check. |
| Leave kinds | `unavailable` and `modified_hours`. A `modified_hours` day without a weekly schedule **is** the "additional working day" (shown under that name). | The behaviour is the same, so DATA_MODEL's third kind adds nothing. |
| Who enters leave | The owner. Reception and doctors see it. | IA §6.7. |

## 2. State machine (`shared/src/domain/appointment.ts`, DOM-STATE-1)

| Action | From → to | Rules |
|---|---|---|
| Confirm arrival | scheduled → arrived | Creates the Registered visit, or happens through the walk-in check |
| Complete | arrived → completed | Only by the visit completing, automatic completion included |
| Cancel | scheduled, arrived → cancelled | Optional reason. From arrived: only while the visit is Registered (cancelled with it) or already cancelled. A patient in a queue: cancel the visit first |
| No-show | scheduled → no_show | |

**Corrections (reception only, `is_correction`, original event kept):**

| Correction | Rules |
|---|---|
| arrived → scheduled | Today, while the visit is still Registered; the visit is cancelled with it |
| no_show or cancelled → scheduled | Only if it was cancelled from scheduled, its day is today or later, and the slot is still free (otherwise `slot_unavailable`) |
| completed → arrived | Only by correcting the visit |

A **cancelled visit** leaves its appointment Arrived (IA §12.6); reception then cancels the appointment if needed. Correcting a cancelled visit back is refused when its appointment is no longer Arrived.

## 3. Data model

One generated migration, `0012_appointments.sql`, with RLS and grants appended as in `0009_queue.sql`. `bootstrap.sql` does not change (`live.signal` takes any entity).

- **`appointments`**: `id`, `clinic_id`, `patient_id`, `doctor_id`, `starts_at`, `slot_minutes`, `clinic_date`, `reason?` (up to 200; health data), `status`, `arrived_at?`, `completed_at?`, `cancelled_at?`, `cancelled_from?`, `cancel_reason?`, `no_show_at?`, `attention_reason?`, `kept_reason?`, `version`, `created_by`, `updated_by?`, timestamps.
  - Composite FKs to patients and doctor profiles; unique `(clinic_id, id)`.
  - Partial unique `(doctor_id, starts_at)` where scheduled or arrived.
  - Indexes: `(clinic_id, clinic_date, starts_at)`; `(clinic_id, doctor_id, starts_at, id)`; partial `(clinic_id, starts_at)` where scheduled, for the attention list and flag refresh.
  - Checks: status matches its timestamps; `attention_reason` only while scheduled; reason lengths.
- **`appointment_events`** (append-only; replaces DATA_MODEL's `appointment_status_events`): `kind` `status | rescheduled | kept`, `from_status?`, `to_status?`, `from_doctor_id?`, `to_doctor_id?`, `from_starts_at?`, `to_starts_at?`, `is_correction`, `cause_visit_id?`, `actor_id`, `at`. Workflow §8.3 wants every change in the appointment's history, moves included.
- **`doctor_date_exceptions`**: same columns as `clinic_date_exceptions` plus `doctor_id`, with `starts_at?` and `ends_at?`; partial unique `(clinic_id, doctor_id, date)` where not cancelled.
- **`visits.appointment_id?`**: composite FK; partial unique where the visit is not cancelled, so an undone arrival can be confirmed again. Check: `visit_type = 'appointment'` exactly when it is set.
- **`clinic_day_closures.unresolved_snapshot`** gains optional `appointments` (ids still Scheduled).

**Attention reasons**, first match wins: `doctor_inactive`, `clinic_closed`, `doctor_on_leave`, `doctor_absent` (today only), `outside_schedule`.

## 4. How it fits the API

**Two modules**, because the owner's changes (clinic, staff) and the queue must update appointments, while Confirm Arrival needs the queue. One module would create an import cycle.

| Module | Holds | May use |
|---|---|---|
| `calendar` (no routes) | Loading a doctor's day, slots and fit (pure functions in `calendar.slots.ts`), `refreshFlags`, `applyAppointmentStatus`, following a visit, counts | `audit` only; callers pass `today` |
| `appointments` | Routes, booking, reschedule, arrival, cancel, no-show, keep, correct, lists | `calendar`, `queue`, `clinic`, `audit` |

`clinic`, `staff` and `queue` use `calendar`, never `appointments`. `sendSignal` moves from the queue module to `db/live-signal.ts`, so all of them can call it.

**Where flags are refreshed** (same transaction as the change; one `appointment` signal):

| Change | Scope |
|---|---|
| Weekly hours, add or cancel a holiday | The clinic |
| Weekly schedule, add or cancel leave, deactivate, reactivate | That doctor |
| Availability to or from Absent | That doctor, today |

**Locks** (extends BE-TX-3; one order everywhere): clinic → `doctor_profiles` → `visit_counters` → queue days → visits → membership → appointments by id.

- Book, reschedule and "back to scheduled" take the clinic row `FOR SHARE` and the doctor's profile `FOR NO KEY UPDATE`. The first makes them take turns with owner changes (which lock the clinic `FOR UPDATE`), so no booking slips past a flag refresh. The second serialises one doctor's slots without blocking new visits.
- `setAvailability` takes the doctor's profile lock before the queue day.
- **Gap found while planning:** adding and cancelling a holiday do not lock the clinic today. They must start with `lockClinicForSetup`.

## 5. API (`/v1`, contracts in `shared/src/api/appointments.ts`)

| Route | Roles | Notes |
|---|---|---|
| `GET /appointments?date=` | receptionist | One clinic day, by time, not paged (a day is small). Item: patient with mobile, doctor, time, status, reason, flag, `visit?` (id, status). Also `clinicDate`, `serverTime`, `attentionCount` |
| `GET /appointments/attention?cursor=&limit=` | receptionist | Flagged from now on, and Scheduled ones left over from earlier days. Oldest first |
| `GET /appointments/mine?when=today\|upcoming\|past&cursor=&limit=` | doctor | Own only; past is newest first; with `flaggedCount` |
| `GET /doctors/{doctorId}/slots?date=` | receptionist | Free slots, or why there are none: `clinic_closed`, `doctor_off`, `doctor_absent`, `full` |
| `POST /appointments` | receptionist | `{ id, patientId, doctorId, startsAt, reason? }`; 201, replay 200 |
| `PATCH /appointments/{id}` | receptionist | Reschedule (doctor, time) and reason; scheduled only. Clears the flag and `kept_reason` |
| `POST /appointments/{id}/arrive` | receptionist | `{ expectedVersion, visitId, resolveEarlier? }`; returns the visit; replay 200 |
| `POST /appointments/{id}/cancel` · `/no-show` · `/keep` · `/correct` | receptionist | All with `expectedVersion` |
| `GET`, `POST /doctors/{doctorId}/date-exceptions` · `POST …/{exceptionId}/cancel` | read: any staff; write: owner | `setupAccess`, in the `staff` module; copies the clinic holiday routes |

**Changed contracts (all additive):**

- `POST /visits` takes `appointment?: { id, expectedVersion }`: the walk-in check. It must be the same patient, Scheduled and today; the visit may go to another doctor. `/arrive` uses the same code with `addToQueue: false`.
- `QueueVisit` gains `appointmentAt?`. `QueueBoard` gains `expected[]` (today's Scheduled: id, patient id, doctor, time, version), used by the walk-in check and the close-day dialog.
- `MyQueueResponse` gains `nextAppointment?` (time and patient name).
- `DeactivationImpact` gains `upcomingAppointments`.

**Also:**

- **New problem code:** `slot_unavailable` (409). `doctor_unavailable`, `clinic_day_closed`, `duplicate_active_visit` and `date_exception_exists` are reused.
- **Audit:** `appointment.booked`, `.rescheduled`, `.arrived`, `.completed`, `.cancelled`, `.no_show`, `.kept`, `.corrected`, `.flagged` (one row per refresh, with ids and reasons), `doctor.date_exception_added`, `.date_exception_cancelled`. Never the reason text.
- **Time:** slot times become instants in the clinic's timezone in SQL, and "now" is the database clock (ADR §8).

## 6. Screens

**Appointments** (`/appointments`, receptionist)
- Command bar as drawn: day navigation (previous, next, and the day itself, which opens the calendar), doctor filter, New appointment. Date, doctor and tab live in the URL.
- Tabs with counts: Scheduled, Arrived, Completed, Cancelled and no-show. Added: **Needs attention**, across all days, because a flagged appointment next week is otherwise invisible.
- Row actions: Confirm arrival (today only), Reschedule, and a menu with Mark no-show and Cancel appointment. A flagged row also offers **Keep**. Arrived: Add to queue, or where the patient is now ("In queue · #5", "Consulting", "Cancelled visit"). No-show and cancelled: Rebook.
- Confirm arrival, no-show and keep are one click; the first two have Undo in the toast. Cancel asks first. A visit still open from an earlier day asks how it ended, as in P4.

**New appointment and Reschedule** (dialogs)
- Patient (search, or register someone new), doctor, date, slot chips, reason. Without free slots the dialog says why.
- If the slot has just been taken, the message says so, the slots reload and everything else stays filled in.

**My appointments** (`/my-appointments`, doctor): Today, Upcoming, Past, as drawn; view only, with the flagged notice.

**Changes to existing screens**
- **Add to queue dialog:** "Has an appointment at 10:45 am with Dr. Kulkarni. Did they come for it?" Yes is preselected and also preselects the doctor. "No, something else" leaves the appointment Scheduled.
- **Queue and My queue:** "Appt · 10:30 am" as the visit type. My queue gets the Next appointment stat.
- **Close clinic day:** "N appointments not yet arrived". Nothing changes on them.
- **Doctor detail (owner):** a "Leave and special days" card under the weekly schedule, built like the holidays card, and the upcoming appointments in the deactivate dialog.
- **My availability:** the doctor's own upcoming leave, read-only.
- **Registration:** opened from the booking dialog, its success step offers "Book appointment" as the main action.

## 7. Work packages (in order)

### WP0: Plan and baseline
Save this plan. ROADMAP: P6 🟡, speed pass merged (#17); fix the speed plan's status line. Record the baseline (tests, bundle, depcruise). Commit `docs(p6): appointments plan`.

### WP1: Shared contracts and domain
`domain/appointment.ts` (statuses, transitions, corrections, attention reasons), `api/appointments.ts`, doctor exceptions in `api/staff.ts`, the queue additions, the problem code, limits, i18n namespace `appointments` (en + hi). Unit tests cover every status pair, including the refused ones.

### WP2: Schema and migration
§3. Extend `TENANT_TABLES` (children first: `appointment_events`, then `visits`, then `appointments`, because visits now point to appointments), the append-only test and the cross-clinic FK checks.

### WP3: Calendar module
- `calendar.slots.ts` (pure): opening windows, slots, fit. Unit tests: split shifts, blocks partly outside clinic hours, holiday, special hours, leave, extra day, mixed slot lengths, a block shorter than a slot.
- `calendar.flags.ts`, `calendar.status.ts` (the only way to change an appointment's status: row, event and audit together), `calendar.repo.ts`. Move `sendSignal`.

### WP4: Appointments module
Files by topic: `appointments.booking.ts`, `.arrival.ts`, `.progress.ts` (cancel, no-show, keep, correct), `.lists.ts`, each with its routes, plus `.repo.ts` and `.mapper.ts`. Role-matrix rows and cross-tenant fixtures land with each route, including foreign `patientId`, `doctorId` and `appointment.id` in bodies.

### WP5: Queue and owner changes
- Queue: `appointment` on `createVisit`; `applyStatus` calls the calendar when a linked visit completes or is corrected; the new board fields; the closure snapshot.
- Clinic and staff: the refresh points in §4, doctor date exceptions, the impact count, and the missing holiday lock.

### WP6: Concurrency and the mixed day
- `appointments-concurrency.int.test.ts`: two bookings for one slot, overlapping lengths, booking vs schedule change, holiday, deactivation and Absent, arrive twice, arrive vs cancel, arrive vs close day, complete vs correct. After each: no overlap, no unflagged misfit, at most one live visit per appointment, no deadlock.
- `mixed-day.int.test.ts`: 2 doctors, 20 appointments and 20 walk-ins; the order is only the order in which patients were added.
- Measure day list, slots, booking and a clinic-wide refresh with 20,000 appointments (2,000 upcoming) against PERF-API-1; record `EXPLAIN`.
- `db:seed`: today's and tomorrow's appointments for the demo clinic, one of them flagged.

### WP7: Web, appointments
- **Bundle first:** 239.24 of 241 kB is used and every English text is in the first load, so new texts may not fit. Measure after WP1; if needed, load page namespaces with their page. The budget is not raised.
- `features/appointments`: `api.ts`, `query-keys.ts`, day list, attention list, `BookingForm`, `SlotPicker`, reschedule and cancel dialogs, my appointments. Pages in `pages/appointments/`; lazy routes; `LiveUpdates` refreshes the new keys.
- Shared pieces, added to `/dev/components`: `DayNav`, `SlotPicker` chips, and a row menu on `@radix-ui/react-dropdown-menu` (same family as our dialog; loaded with the page only).
- Features stay isolated: pages pass the patient finder and Add to queue in as render props (FE-LAYOUT-1).

### WP8: Web, existing screens
The rest of §6. MSW tests for WP7 and WP8: both roles, slot taken while booking, each 409, offline, closed day, walk-in check yes and no, flagged and kept, empty states.

### WP9: E2E, docs, close-out
- **Playwright** `appointments.spec.ts`, with its own clinic in `serve-data.ts`: reception books for today, the doctor sees it live; confirm arrival, then add to the queue behind a walk-in; consult and complete; the appointment is Completed. The owner adds leave and reception sees the flag. Make it independent of the time of day.
- **Docs:** DATA_MODEL §2, §4, §5, §10; ADR §3, §5, §9 and module list; PROJECT_SUMMARY §4 (2: completion), §9; DESIGN_SYSTEM §6–9 (remove the deviations this closes, add the new ones); ROADMAP; CLAUDE.md (modules, lock order). Draw in v3 what was built without a drawing. Maintenance checklist, implementation notes, before/after metrics.

## 8. Verification

1. `corepack pnpm typecheck && corepack pnpm lint && corepack pnpm depcruise && corepack pnpm knip && corepack pnpm test && corepack pnpm check:drift`, then the web build and `check:bundle`.
2. `corepack pnpm db:migrate` (twice) and `corepack pnpm test:int`. `db:reset` wipes local data: ask first; CI covers the empty database.
3. `corepack pnpm e2e`, locally and in CI.
4. Browser walk-through (`db:seed`, `dev`), reception, doctor and owner side by side:
   - Book, reschedule, cancel, rebook. Two windows book the same slot: one wins, the other gets new slots.
   - Confirm an arrival: the patient is under "Arrived, not in a queue" and in no queue. Add them behind a walk-in.
   - Undo an arrival, confirm it again: one live visit.
   - Add a walk-in who has an appointment today, once with yes and once with no.
   - Change the schedule: the affected appointments are flagged, nothing is cancelled. Keep one, save the schedule again: it stays kept. Restore the schedule: the other flags clear.
   - Set Absent and back. Close the day with unarrived appointments.
5. The API log, realtime messages and `audit_events` hold no names or reasons.
6. Side-by-side with the wireframes and a Hindi read-through (the user's).

## 9. Risks

- **Every owner setup change now touches appointments.** A bug there could block saving hours. Mitigated by the pure fit function, the WP6 races and the existing setup tests.
- **Weekly schedules become real.** Until now nothing used them, so a clinic with a wrong schedule sees missing slots. The slot message says why; check schedules during pilot onboarding.
- **A patient already added as a plain walk-in** cannot be linked to their appointment afterwards. Confirm arrival is refused with a clear message, and reception cancels the appointment. The walk-in check prevents most cases.
- **A doctor's block outside clinic hours gives no slots there**, although the owner may save it. The existing warning on the schedule tab will say so.
- **A large PR**, as in P4. Commits are the review units.
- **The cloud deploy is still open** (before P8). P6 adds only a migration.

## 10. Out of scope

Reminders and consent → P8. Follow-ups that lead to an appointment → P7. Dashboards → P9. Appointments on the patient profile, leave as a range, booking outside the schedule, a week or calendar view, recurring appointments, booking by patients, a waiting list, automatic no-show → not planned.

## Implementation notes

**Differences from the plan**

- **Order:** WP5 was committed before WP4, and the `appointments` texts came with WP7, their first user.
- **`calendar` has more topics** than planned (arrival, expected, day, locks, status). `appointment_events` has a schema file of its own, because it points to visits, which point to appointments.
- **A lock the plan missed:** every insert takes `FOR KEY SHARE` on the clinic through its foreign keys. Taken late, it could deadlock with an owner's change, so queue commands now take it first.
- **The CLI refreshes flags too** when it deactivates or reactivates someone or adds a role.
- **`/arrive` returns the appointment** with its visit, not only the visit. A doctor's Upcoming lists only Scheduled ones.
- **One more audit action,** `appointment.updated`, for a changed reason. It says only that the reason changed.
- **English texts are split.** The first load was at 240.03 of 241 kB, so the texts of the signed-in screens now load with the shell. Twelve error texts that were still English in Hindi are translated.
- **New dependency:** `@radix-ui/react-dropdown-menu` for the row menu, from the same family as our dialog.
- **`PatientPicker`** is the patient search for a dialog; `PatientFinder` stays the one for a page.
- **Undo arrival and Put back to scheduled** are also in the row menu, because the toast is gone after 6 seconds.
- **Holidays and leave share** their table, list and form (`components/special-days`).
- **The registration of someone new** for an appointment suggests no visit today and ends with Book appointment.
- **E2E at any hour:** the test clinic gets a timezone in which it is noon.

**Found by the checks:** after the text split, reloading a signed-in page failed ("This page could not be opened"), because the router asked for the texts before i18n had started. The browser tests found it; it is fixed and has a unit test.

**Before and after**

| | Before | After |
|---|---|---|
| Unit tests | 733 | 857 |
| Integration tests | 1,134 | 1,374 |
| Browser tests | 4 | 5 |
| First load, JS (budget 241 kB) | 239.24 kB | 232.85 kB |
| All built files (budget 2,410 kB) | about 2,195 kB | 2,312 kB |

Local, with 20,000 appointments of which 2,000 upcoming (p95): day list 8 ms, attention 5 ms, mine 7 to 8 ms, slots 6 ms, queue board 8 ms, booking 18 ms, a clinic-wide refresh that changes 2,000 flags 72 ms, one that changes none 25 ms. Every query uses the index made for it.

**Checked in the browser** (reception on two computers, doctor and owner): all of §8.4. The API log, 154 realtime messages and 54 audit rows held no name and no reason.

**After the design review (26 Dec 2026).** The user compared the screens with v3. What differed without a reason now follows the drawing: the day control beside the title, one booking form with the patient as its first field, round slot chips without a scroll box, the solid Add to queue and "In queue · #5" on arrived rows, dates with their weekday, "Nothing was cancelled" in the notices (a single flagged appointment is named), the doctor's warning on Upcoming only, and the next 7 days' appointments on the doctor's page (`DoctorDetail.appointmentsNext7Days`). `flaggedCount` of My appointments therefore counts only what Upcoming lists. What had been added without a drawing is approved and drawn (DESIGN_SYSTEM §9).

**Left for the user:** the Hindi read-through (§8.6). CI runs with the PR.

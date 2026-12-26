# OneSwasth — Project Summary (reference for future sessions)

**MVP build order, phases and current status: see `ROADMAP.md`.**

**Tech stack and architecture decisions: see `ARCHITECTURE_DECISIONS.md`** (finalised 18 Dec 2026). **Schema draft: see `DATA_MODEL.md`.** In short: React SPA (Vite) on Cloudflare Pages, a Fastify API + worker on Railway (Singapore), and Supabase (Singapore; Free during build, Pro before the pilot). Notable scope changes:

- **All invitations (WhatsApp/email) are out of the MVP.** Accounts are created by the platform admin CLI, so the invitation parts of sections 5 and 6 below and the activation wireframe are not built in the MVP.
- **Login is the mobile number + password** (not email). The platform admin gives a one-time temporary password and the user must change it at first login. Forgot password = contact support. Email/SMS reset is post-MVP.

Condensed from `docs/` (PRD, IA, Workflow, MVP Platform Pre-Reqs) and `Designs/wireframe_mvp_v3_midnight/`. Read this first; open the source docs only for exact detail. Status: see `ROADMAP.md`.

**Naming:** "HealthOS" is the **legacy name**; **OneSwasth is the current name**. Use OneSwasth everywhere in code, UI and docs (source docs in `docs/` still say HealthOS).

## 1. What it is

Clinic operations platform for **independent Indian GP clinics** (solo high-volume doctors with a receptionist, or 2–5 doctor clinics). Philosophy: **"Digitise the friction, not the doctor."** It sits alongside paper prescriptions and never forces doctors to type clinical notes.
Core flow: **Arrival → Registration → Queue → Consultation → Completion → Follow-up.**
Buyer: clinic owner/doctor. Go-to-market: owner-led direct outreach, paid pilots, subscription.
Long-term (not MVP): specialty verticals (dental, derm, physio), then a cross-provider patient history (ABDM/ABHA).

## 2. Roles (3)

- **Receptionist** is the primary user and the only operator of the live queue. One receptionist account per clinic in the MVP.
- **Doctor** is the clinical user. They have read-only queue and appointments, write their own consultation notes, upload documents, manage follow-ups and set their own availability.
- **Owner/Admin** handles setup, staff and doctors, schedules and settings. They get **no automatic** operational or clinical permissions.
- **Role combinations:** one person can hold several roles in one clinic. The model allows any combination. The MVP allowlist (`ALLOWED_ROLE_SETS` in `packages/shared`) is the single roles plus **owner + doctor**. Other combinations are rejected at provisioning until the list is extended.
- **HealthOS platform admin** is internal. It has no UI in the MVP and works through the backend/DB: create clinics, set subscription Active/Inactive, suspend or reinstate.

## 3. MVP scope

Registration and search, appointments, walk-ins, doctor-wise queues, visits, follow-ups with WhatsApp reminders, document photo upload, a basic clinic-scoped patient profile, clinic settings and onboarding, the audit trail, English and Hindi UI.
**Excluded:** payments and billing, digital prescriptions or EMR, OCR and AI, cross-clinic records, multi-branch, analytics, offline-first, export tools, multiple receptionists, auto-merge of duplicates, MFA, SMS or email reminders, subscription UI, self-service onboarding, an owner-facing activity log (audit logging itself is still required).
Basic security, backups and data integrity are required from day one.

## 4. Frozen invariants (do not change without treating it as a requirement change)

1. **Patient, Appointment and Visit are three separate entities.** An appointment is an expected arrival, not a queue entry. A visit is the actual encounter.
2. Appointment statuses: `Scheduled, Arrived, Completed, Cancelled, No-show`. Visit statuses: `Registered, Waiting, Consulting, Completed, Cancelled`. Nothing is automatic, except that an appointment completes with its visit and that marking the next patient Consulting completes the previous visit (7). No-show applies to appointments only.
3. **Arrival confirmation and queue entry are separate events.** The receptionist decides when a patient enters the queue. QR check-in never bypasses this and is always optional.
4. A visit starts as **Registered** (record exists, not yet in the active queue) and becomes **Waiting** only when the receptionist adds the patient to the doctor's queue. A patient can have only one active (Waiting or Consulting) visit per clinic.
5. Queue: one queue per doctor, FCFS by default, manual up/down reorder (no drag-and-drop). Walk-ins and appointments share the queue with no automatic priority. Reorder and reassign are audited.
6. **The receptionist normally physically calls the patient and marks Consulting; the doctor can also do this, but it is the exception.** Doctors still cannot reorder, reassign or add patients to the queue. There is no "Called" status.
7. Marking a new patient Consulting (by either role) **auto-completes** that doctor's previous Consulting visit. The final patient is normally completed by the receptionist after the doctor says they're done. Wrong-status corrections are allowed, with the original transition preserved.
8. Reassigning Waiting patients is receptionist-only. Taking over an ongoing consultation is post-MVP (changed 25 Dec 2026; until then it is corrected to Waiting, then reassigned). Consulting visits can't be cancelled through the normal queue action.
9. Doctor availability: `Available, Delayed, Temporarily Unavailable, Absent`. The last two block new assignments. Delayed does not. Availability never auto-cancels, reassigns or completes anything. Both the doctor and the receptionist can update it.
10. Schedule or availability changes flag affected appointments. They are never silently cancelled or reassigned.
11. **Follow-up ≠ appointment.** It reserves no slot. It is active as soon as it is saved. Doctor and receptionist can both create, edit and cancel follow-ups. It is marked Completed when the resulting visit completes. Reminder scheduled ≠ delivered, and the UI must never imply delivery.
12. Duplicates: search first, show possible matches, never auto-merge or overwrite. Mobile is not a unique identifier. Patient IDs are clinic-scoped.
13. Documents (Prescription / Medical Report / Other): belong to a patient, optionally to a visit (never auto-linked to "today's" visit). They keep both **document date and upload date**, plus the original file. The receptionist and the doctor can both correct the visit association, with history kept. Nothing is hard-deleted. Document content is never edited: a replacement creates a new version, and the original is kept and audited.
14. Consultation notes are optional and written only by the visit's own doctor; every doctor can read them. Amendments are added below the original and preserve the original, actor and timestamp. The receptionist is view-only.
15. Doctors can view all of the clinic's historical visits.
16. **Close Clinic Day** is a receptionist action. It lists unresolved items but is never blocked by them. Nothing is auto-completed, cancelled or deleted. Previous-day unfinished visits stay visible for reconciliation. After closing, new patients are refused until the receptionist reopens the day; existing visits can still be finished.
17. Nothing is silently destroyed: deactivation, corrections and closures all preserve history. Failed actions must be shown clearly and never as saved.

## 5. Platform pre-reqs (from MVP_Platform_PreReq)

- **Subscription:** Active or Inactive, set manually in the DB. **A clinic is operationally active only when its subscription is Active** (set in the backend in the MVP). Inactive means the backend rejects protected requests, the user sees an "inactive clinic, contact support" screen, and no data is touched. It is separate from clinic suspension. Check order: authenticate → clinic membership → subscription/suspension → clinic-scoped resource → role.
- **Clinic provisioning (backend):** create clinic (subscription Inactive) → owner → profile → doctors and schedules → receptionist → hours and comms → activate. Clinic statuses: Setup Incomplete, Pending Activation, Active, Suspended. Users: Invitation Pending, Active, Deactivated.
- **Invitations:** WhatsApp is primary, email optional. They expire and the owner can resend. Users set their own password, and the owner never sees it. _(Superseded for the MVP: there are no invitations. The admin gives a temporary password and the user must change it at first login. See `ARCHITECTURE_DECISIONS.md` §14.)_
- **Auth:** secure sign-in (MVP: mobile number + password, see `ARCHITECTURE_DECISIONS.md` §4), sessions with expiry, logout. **Backend authorization is authoritative** and the frontend only hides things. Every clinic-owned record carries a clinic ID, and cross-clinic access must be impossible through ID tampering.
- **WhatsApp:** asynchronous (job queue plus worker), fire-and-forget. A failure must never fail or roll back the originating workflow. It uses approved templates, checks consent and opt-out, and logs failures server-side. There is no retry engine, dashboard or SMS. Used for appointment and follow-up reminders and for invitations. Timing and templates are still to be defined.
- **Documents storage:** private object storage, metadata in the DB, no public URLs, short-lived signed access through the backend, validation of file type and size, and no DB record if the upload fails.
- **i18n:** English and Hindi.

## 6. Information architecture

- **Receptionist nav:** Dashboard · Queue · Patients · Appointments · Follow-ups · Clinic Settings (view-only). Documents are reached via Patient Profile and Visit Detail.
- **Doctor nav:** Dashboard · My Queue · My Appointments · Patient Search · My Follow-ups · My Availability · Profile/Account.
- **Owner/Admin:** Setup & Configuration Summary · Clinic Profile · Operating Hours & Holidays · Contact & Communication · Manage Doctors · Manage Receptionists.
- **Shared Patient Profile:** Overview, Visit History, Documents, Follow-ups. A doctor can _suggest_ corrections to registration details, but only the receptionist edits them.
- **Shared Visit Detail:** Visit Info, Consultation Notes, Prescriptions, Medical Reports, Follow-up.
- **Registration:** a full-screen flow. Only the name is required. Mobile is preferred; age or date of birth is optional with a hint (decided 24 Dec 2026); gender is optional. Possible duplicates are shown while typing, and the API refuses a registration whose matches were not shown. It never blocks: a likely same person (same mobile, similar name) asks for one extra confirmation.
- **Search:** name or mobile, partial match, search-as-you-type with debounce, paginated. When nobody matches, similar names are suggested.
- **Follow-up reminder channels:** WhatsApp, SMS (preference only), Phone (manual), None.
- **Other entities:** Clinic, User, Doctor/Receptionist Profile, Consultation Note, Clinic Schedule, Doctor Schedule, Live Availability, Audit Event, Communication event.
- **Doctor deactivation:** show impact first. After it, preserve appointments and waiting patients and block new assignments.

## 7. Permissions at a glance

|                                                 | Owner | Receptionist | Doctor                  |
| ----------------------------------------------- | ----- | ------------ | ----------------------- |
| Clinic profile, hours, staff, doctor schedules  | ✔     | view         | view                    |
| Register/edit patients, appointments            | –     | ✔            | – (suggest corrections) |
| Queue, reorder, reassign                        | –     | ✔            | view own only           |
| Mark Consulting / visit status                  | –     | ✔ (primary)  | ✔ (secondary option)    |
| Live availability                               | view  | any doctor   | own                     |
| Consultation notes                              | –     | view         | create/edit             |
| Upload and view documents                       | –     | ✔            | ✔                       |
| Correct, replace or mark a document as an error | –     | ✔            | ✔                       |
| Follow-ups                                      | –     | ✔            | ✔                       |
| Close clinic day                                | –     | ✔            | –                       |

Document rules: the receptionist and the doctor upload and view. Any doctor in the clinic can view any patient's documents. Both roles can correct the visit association, with history kept. Content is never edited, and a replacement creates a new version.

## 8. Design (Designs/wireframe_mvp_v3_midnight)

- **Brand:** the logo is two interlocking links. It is in `Designs/logos/`.
- **Screens (static `index.html` files):** auth (login, invitation activation, inactive clinic), receptionist (dashboard, queue, patient list, registration, appointments, follow-ups), doctor (dashboard, my queue, my appointments, patient search, my follow-ups, my availability, profile), shared (patient profile, visit detail), and owner (clinic settings, doctor detail). Close Clinic Day is a dialog in the receptionist dashboard; there are no wireframes for onboarding.
- **Look:** a dark navy rail beside a bright, full-width workspace, light mode only. One indigo accent (`#4F46E5`), a blue-tint canvas (`#F1F4FB`), white panels with a hairline and a soft shadow. Status colours are semantic only.
- **Type:** Geist for everything (tabular figures for times and numbers), Noto Sans Devanagari for Hindi.
- **Layout:** desktop-first, 256px rail (a drawer on smaller screens), a sticky command bar with the page's save state and actions, a split brand panel for auth screens. 8px controls, 12px panels. Motion is 100–200ms and functional only.
- **Copy:** direct action labels ("Mark Consulting", "Confirm Arrival", "Close Clinic Day"), sentence case. Dates are `DD MMM YYYY`, 12-hour time, `+91` mobiles. Failures and stale data get a Retry or Reload action.
- The design system is specified in `docs/design/DESIGN_SYSTEM.md`; the live catalog is the dev-only `/dev/components` page. The `Designs/*_legacy/` folders are history only.

## 9. Resolved decisions (confirmed by the user)

Precedence: the frozen Unified Workflow v1.0 and IA v1.0 outrank PRD wording and the earlier draft workflows.

1. Name is OneSwasth (HealthOS is legacy).
2. **Calling / Consulting:** the receptionist is the normal actor, the doctor may also do it. No Called status. Doctor still can't reorder or reassign.
3. **Visit status `Registered` exists** (per frozen Workflow). Registered → Waiting when added to the queue. This overrides the IA's "created as Waiting" wording.
4. **Clinic activation:** active only when subscription = Active (backend-set in the MVP). The owner's setup checklist still gates readiness, but subscription is what grants access.
5. **Doctor registration/appointment permissions and owner permissions:** follow the IA (doctor can't register patients or manage appointments; owner has no automatic operational or clinical rights).
6. Missing artefacts (component sticker sheets, extra wireframes, tech stack, schema, API design) are fine and will be created later. This kit is only a fast starting point.
7. **Role combinations (19 Dec 2026):** any combination is supported by the model. The MVP allowlist is single roles plus owner + doctor. Adding a combination is a change to the shared list, not to the schema or the access check.
8. **Doctor queue changes (19 Dec 2026):** doctors cannot reorder, reassign or add patients to the queue. Doctor-requested priority changes are post-MVP.
9. **QR check-in (19 Dec 2026):** out of the MVP. Patients cannot self check in.
10. **Unassigned follow-ups (19 Dec 2026):** the receptionist's list until someone claims them.
11. **Documents (19 Dec 2026):** the receptionist and the doctor upload and view. Any doctor in the clinic can view any patient's documents, view only. Both roles can correct the visit association, with history kept. Nothing is hard-deleted, and a replacement creates a new version.
12. **Reminders (19 Dec 2026):** a clinic-level setting that the owner sets. Timing and templates are still open.
13. **Sessions (19 Dec 2026):** a 2-hour idle timeout that counts only user activity. No absolute cap in the MVP, so a session runs as long as it stays active.
14. **Queue and visits (25 Dec 2026):**
    - A patient's open visit from an earlier day is marked Completed or Cancelled in the same step that adds today's.
    - Wrong statuses are corrected from a fixed list (`DATA_MODEL.md` §5), by reception only.
    - A doctor's availability starts as Available each clinic day.
    - A walk-in is added to the queue in one step, or recorded as arrived with "Not yet".
    - The cloud deploy waits until near the end of the MVP, before P8 at the latest.
15. **Visit detail and notes (25 Dec 2026):**
    - An amendment is a new signed and dated entry below the original. Nothing is edited.
    - Only the visit's doctor writes, during the consultation or any time after it.
    - Reception reads notes only in an opened visit. The visit history tells reception only that notes exist, and the API leaves the reason and the preview out.
    - "Last visit" is the newest visit in which a doctor saw the patient (consulting or completed).
16. **Appointments (26 Dec 2026):**
    - An appointment completes with its visit, and goes back with it if the visit is corrected. Arrived, Cancelled and No-show stay manual.
    - Only free slots can be booked: inside the doctor's schedule and the clinic's hours, up to 180 days ahead. Anyone extra is a walk-in.
    - Of the live availabilities only Absent flags appointments, those of today. A flagged one is rescheduled, kept or cancelled by reception.
    - Adding a patient who has an appointment today asks whether they came for it.
    - The owner enters a doctor's leave, one day at a time. Reception and the doctor see its effect.
17. **Follow-ups and documents (26 Dec 2026):**
    - When a patient with an active follow-up is added to the queue, reception is asked whether they came for it. It is preselected when due or overdue. Only a linked visit completes a follow-up.
    - Reception can book an appointment from a follow-up and note the outcome of a phone call. A doctor can take a follow-up that nobody has.
    - The document date is optional. Type, name, document date and visit can be corrected, by reception and every doctor, with history kept.
    - A wrong upload is **replaced** (the earlier file is kept) or marked as **entered in error** (hidden from the normal list, with a reason; can be restored).
    - Several files can be uploaded at once; each becomes its own document.

## 10. Still open

WhatsApp provider and sender model, and reminder timing and templates. (The concurrent-update strategy is now decided in `ARCHITECTURE_DECISIONS.md` §3.)

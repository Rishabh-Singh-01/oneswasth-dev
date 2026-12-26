# OneSwasth design system (v3, Midnight)

> **Source of truth for the look:** `Designs/wireframe_mvp_v3_midnight/` (values: `_theme/midnight.css`, `_theme/shell.js`, `_theme/timeline.js`). `wireframe_mvp_v1_legacy/` and `wireframe_mvp_v2_legacy/` are history and never a reference.
> **Source of truth for the code:** `apps/web/src/styles/tokens.css` (tokens), `apps/web/src/components/ui/` (primitives), `apps/web/src/components/layout/` (frames), `apps/web/src/components/` (shared pieces).
> **Live catalog:** `/dev/components` (dev-only route; `corepack pnpm dev`). Rules: `FE-DS-1`, `FE-DS-2`, `FE-STYLE-1` in `docs/standards/frontend.md`.
> **Built by:** `docs/plans/V3_MIDNIGHT_UI.md`.

A **dark navy rail** beside a **bright, calm, full-width workspace**. Every page opens with a **sticky command bar**: who or what this is, its save state and its actions on one line, and underline tabs under it. Content sits in white panels with a hairline and a soft shadow on a faintly blue canvas. One indigo accent, Geist, 8px corners, 40px controls.

## 1. Principles

1. **Two planes.** The dark plane (rail, drawer, mobile bar, auth brand side) says where you are; the light workspace says what you are doing. Nothing else is dark, overlays aside.
2. **One accent.** Indigo marks the primary action, the selected tab, links, focus and progress. Status colours appear only in badges, alerts, warnings and the schedule's out-of-hours marks.
3. **Command bar first.** Identity, save state, Save and the page's main actions live in one sticky bar. Nothing important hides at the bottom of a long page.
4. **One section at a time.** Detail pages use tabs instead of a long scroll. A dot on a tab marks unsaved edits, a count marks problems.
5. **Settings rows.** A form panel puts its title and help on the left and the fields on the right.
6. **Facts at a glance.** Key numbers sit in a stat strip under the bar.
7. **Quiet until needed.** With nothing to save, Discard hides and Save is secondary and off.
8. **Meaning never rides on colour alone.** A status pill has text; an icon-only control has an accessible name.
9. **Words are keys.** Every string is an i18n key, `en` and `hi` together (`FE-I18N-1`). Primitives and layouts take translated strings as props.

## 2. Tokens (`tokens.css`)

| Group | Tokens |
|---|---|
| Canvas and panels | `surface` `#F1F4FB` · `surface-container-lowest` `#FFF` · `-low` `#F0F2F7` · `surface-container` `#E8EBF2` · `-high` `#DFE3EC` · `-highest` `#CFD5E1` · `input-fill` `#F9FAFC` |
| Ink and lines | `on-surface` `#0F172A` · `on-surface-variant` `#4B5565` · `outline` `#646D82` · `outline-variant` `#E3E7EF` · `panel-border` `#EBEEF4` |
| Accent | `primary` `#4F46E5` (`-hover` `#4338CA`), wash `#EEF0FF` with ink `#3730A3`; `primary-bright` `#818CF8` (end of the spotlight strip), `primary-line` `#C7CCFF` (line beside amendments), `primary-border` `#DCE0FF` (edge of a highlighted panel); `secondary` and `info` are the same indigo |
| Status | `success` `#047857`, `warning` `#B45309` (`-container-strong` for hatching), `error` `#DC2626` (`-hover`), each with `-container` and `on-` |
| Brand marks | `monogram`, `on-monogram`, `logo-back`, `logo-front` |
| Radius | `rounded-sm` 4 · `rounded-md` 6 · `rounded-lg` 8 (controls) · `rounded-xl` 12 (panels) · `rounded-2xl` 16 (dialog) · `rounded-full` |
| Elevation | `shadow-panel` · `shadow-primary` · `shadow-float` (dialog, drawer) |
| Spacing and layout | `gutter-xs…xl` 4/8/12/16/24 · `section` 32 · `panel` 28 · `rail` 256 · `srow` 280 · `tl-day` 120 · `tl-total` 88 · `max-w-auth` 440 |
| Font | Geist Sans 400–700 for everything (numbers use `tabular`); Hindi falls back to Noto Sans Devanagari |
| Icon size | `text-icon-sm` 16 · `-md` 18 · `-lg` 20 (default) · `-xl` 22 · `-2xl` 32 |
| Motion | `duration-state-change` 100ms · `duration-surface-enter` 200ms · `duration-surface-exit` 150ms |

**Type roles.** `display` 34 (brand headline) · `headline-lg` 22 (auth `h1`) · `cmd-name` 17 (command-bar `h1`) · `stat` 17 · `headline-md` 15/700 (panel titles) · `title-md` 15 · `body-lg` 15/400 (search box) · `title-sm` 14/600 (names, row titles) · `body-md` 14 · `body-sm` 13 · `label-lg` 13/500 (labels, tabs, buttons) · `label-sm` 12/500 (badges, table heads) · `mono-sm` 13 · `eyebrow` 11 caps (rail sections) · `wordmark`. `cn()` knows these names.

**The dark plane.** `plane-dark` re-points the same colour tokens, so components inside it need no dark variant. Utilities in `globals.css`: `brand-plane` (auth glow and grid), `tl-grid`, `hatch-closed`, `hatch-warning`.

**Contrast.** Ink, muted text, indigo and the status inks on their washes are all at least 4.5:1 (ink on panel 17.9, muted 7.5, indigo 6.3, `outline` placeholder 4.96).

## 3. Primitives (`components/ui/`)

| Component | Variants and notes |
|---|---|
| `Button` | `primary`, `secondary`, `tonal`, `ghost` (muted), `link`, `danger` (outline red), `danger-ghost`, `destructive`; sizes `xs` 28 · `sm` 34 · `md` 40 · `lg` 44; `leadingIcon`, `trailingIcon`, `loading`, `asChild` |
| `IconButton` | `ghost` or `secondary`; `label` required |
| `Input`, `Select`, `Textarea` | One 40px control look: faint fill at rest, white with indigo border and ring on focus, red when `aria-invalid`. `Input`: `leading`, `trailing`, `addon` (joined text, `+91`), `size="lg"` (44px, white, for the search box) |
| `Field`, `FieldShell` | Label, control, helper or error, `required` or `optionalLabel`, `labelAction` |
| `Switch` | Native checkbox with the switch role |
| `Badge` | `neutral`, `info`, `success`, `warning`, `error`, `secondary`, `outline`; `dot` or `icon` |
| `CountBadge` | A number, or a number with its word ("1 due"); `label` or `decorative` |
| `IdChip` | A record's number (`PAT-1042`) beside a name |
| `Alert` | `info`, `success`, `warning`, `error`; `title`, `icon`, `action` |
| `Card` family | Hairline plus soft shadow; `CardHeader` (+`actions`), `CardTitle`, `CardDescription`, `CardBody`, `CardFooter`, `CardRow` |
| `Table` family | Sentence-case muted heads on a subtle fill, hairline rows |
| `Tabs`, `TabItem` | Underline tabs; `count`, `countTone="warning"`, `dirtyLabel` (amber dot, read out) |
| `Dialog` family | `shadow-float`, 16px corners, round tone icon (`info`, `success`, `warning`, `error`); `actions` puts quiet buttons beside Close |
| `Avatar` | Initials (honorifics stripped); `sm`/`md`/`lg`, `solid`/`soft` |
| `ToastBar` | `inverse-surface` bar, bottom centre, one optional text action such as Undo; 6 s; `role=status` (`alert` for errors) |
| `Menu`, `MenuItem` | More actions of a row, behind a `more_horiz` button (Radix dropdown menu) |
| `RadioCardGroup`, `RadioCard`, `CheckboxCard`, `SegmentedControl`, `EmptyState`, `Spinner`, `Skeleton`, `Icon` | As named. `EmptyState` without a title is for a small card |

**Shared pieces** (`components/`): `FileDrop` (drop or choose files), `DueStateBadge` (overdue, due today, upcoming), `ChosenPatient`, `SaveActions`, `SavedState` (what was just saved, in the command bar for 2.5 s), `StatStrip`, `schedule/ScheduleTimeline`, `FormProblem`, `QueryState`, `TimeSelect`, `SupportDialog`, `EditFormLayout` (a page that edits one record; its state comes from `useRequestForm`), `ConfirmDialog` (ask, run, show the reason if it fails), `DialogForm` (the fields and buttons of a dialog that sends one command), `LoadMore` (the footer of a paged table), `SearchField` (focus with `/`, clear with Escape), `DayNav` (one day at a time beside the page's title; the day itself opens the calendar, and Today appears on other days), `SlotPicker` (every free time as a round chip; native radios), `special-days/` (table, list and form of days off or with other hours: the clinic's holidays and a doctor's leave), `BackLink` (the bordered arrow in a command bar), `SpotlightCard` (the patient being consulted: name, facts, primary action), `Toaster` (shows `showToast(...)` from `lib/toast.ts`).

## 4. Layout

- **Shell.** `SideNav` on the dark plane (256px from `lg`; an off-canvas drawer below, opened from a dark top bar), with `SideNavHeader` (logo, workspace chip, clinic), sections of `SideNavItem`s (with an optional count: the people waiting on Queue and My queue), and `SideNavFooter` (`UserBlock` linking to Profile, Sign out).
- **Workspaces.** The URL picks the rail: `/setup*` is the owner's (Setup, Staff), everything else the person's own (doctor: Today, Patients, Me; receptionist: Front desk, Clinic). An owner who is also a doctor in an active clinic gets a Switch link in each. In setup mode the owner rail shows everywhere.
- **Command bar** (`layout/CommandBar`). Sticky; `leading` (back link), `monogram`, the page's one `h1`, `status` badge, `meta`, `actions`, `tabs`. Owner pages show the clinic status badge.
- **Work area** (`layout/PageBody`). Full width, 32px sides, 16px between blocks. No page-width caps.
- **Settings rows** (`layout/SettingsPanel`, `SettingsRow`). Title and help in a 280px column from `xl`, a two-column field grid beside it.
- **Stat strip** (`StatStrip`). One panel split by hairlines; the last cell is progress. Two columns below `lg`.
- **Auth** (`AuthSplitLayout`, `BrandPanel`). Navy brand side, one panel on the canvas. Sign-in shows a decorative, `aria-hidden` queue preview.

**Save model.** One Save per page, in the command bar (`SaveActions`): "Up to date", "Unsaved changes" with Discard, "Saving…", "All changes saved" for 2.5 s. It submits the form by `id`, so Enter works. Where one page has two endpoints (doctor detail), both drafts are validated first, then sent in order with the version the first returned; a failed second call leaves its draft unsaved and never claims everything saved. A 409 shows an alert with Reload.

## 5. Schedule timeline

The weekly schedule is drawn as a time grid, so "outside the clinic's hours" is seen. Maths in `lib/timeline.ts`; UI in `components/schedule/`. Without `onChange` it is read-only.

- One row per day: short day name, a 44px track, the day's total or "Off".
- Axis every 2 hours, 7 am to 10 pm, widened to fit. The clinic's opening is a dashed indigo band, the doctor's blocks indigo bars (label hidden when narrow), outside-hours blocks amber hatching with a dot by the day, invalid blocks a red sliver, a closed day hatched "Clinic closed".
- Each row is a button named with the day's schedule; it opens the day editor: start and end per block (15-minute steps), "Add block (n remaining)" up to 6, quick fill (Morning 9–1, Evening 5–9, Match clinic hours), Copy to Mon–Fri, Clear day, Done. A day with a validation problem opens by itself.
- Footer: legend and week total.

## 6. Status to tone map

| Tone | Statuses |
|---|---|
| `warning` | Waiting, Due today, Follow-up due, Delayed, a flagged appointment (with its reason) |
| `info` | Consulting, Scheduled, Upcoming |
| `success` | Completed, Complete, Active, Available, Arrived (appointment checked in) |
| `error` | Overdue, Cancelled, No-show |
| `neutral` | Walk-in, Arrived (not in a queue yet), Temporarily unavailable, Absent, View-only, Deactivated |
| `secondary` | Role and source chips |

Add new statuses here first.

## 7. Patterns: specified now, built when a phase first uses them

| Pattern | Spec | Built in |
|---|---|---|
| `FilterBar` | One row: search, result count, selects; state in the URL (`FE-STATE-1`). P3 needed only `SearchField`, P4 nothing, P6 only `DayNav` and one select, P7 one select | When a screen needs it |
| `QuickActionTile` | Card-like link: icon square, title, body, chevron | P9 |

## 8. Screen to component map

| v3 screen | Built from | Phase |
|---|---|---|
| `auth_login` | `AuthSplitLayout`, `BrandPanel`, `Field`, `PasswordField`, `Alert`, `Button` | ✅ |
| `auth_inactive_clinic_access` | `AuthSplitLayout`, `BrandPanel`, `Avatar`, `Badge`, `Button` | ✅ |
| `auth_invitation_account_activation` | Not built (deviation) | – |
| `clinic_owner_clinic_settings` | `CommandBar`, `StatStrip`, `SettingsPanel`, `Table`, `Switch`, `SaveActions` as `/setup/*`; view-only `/clinic-settings` tabs | ✅ |
| `clinic_owner_doctor_detail` | `CommandBar` with tabs, `StatStrip`, `SettingsPanel`, `ScheduleTimeline`, `Dialog` | ✅ |
| `doctor_profile_account` | `CommandBar` with tabs, `SettingsPanel`, `SegmentedControl` | ✅ |
| `receptionist_dashboard`, `doctor_dashboard` | `CommandBar`, `StatStrip`, `QuickActionTile`, `Table`, `Alert` | P9 |
| `receptionist_add_walk_in` | `CommandBar`, `SearchField`, `Table`, `Dialog` (`features/patients` finder, `features/queue` dialog). Drawn after it was built in P4 | ✅ |
| `receptionist_queue`, `doctor_my_queue` | `CommandBar` with doctor tabs, `StatStrip`, `SpotlightCard`, `Table`, `Badge`, `ToastBar`, `Dialog` (`features/queue`) | ✅ |
| `receptionist_patient_list`, `doctor_patient_search` | `CommandBar` (tabs for reception: All patients, Corrections), `SearchField`, `Table`, `EmptyState` | ✅ |
| `receptionist_edit_registration` | `CommandBar`, `SaveActions`, `SettingsPanel`, `Alert`. Drawn after it was built in P3 | ✅ |
| `receptionist_patient_registration` | `CommandBar`, `SettingsPanel`, `DuplicatePanel` (`features/patients`: one row per match with the reason and Open profile in a new tab. The header is `warning` with a "different person" button for a likely same person, neutral for a weaker match) | ✅ |
| `receptionist_appointments`, `doctor_my_appointments` | `CommandBar` with tabs, `DayNav`, `Table`, `Menu`, `SlotPicker`, `DialogForm`, `Alert`, `ToastBar` (`features/appointments`) | ✅ |
| `receptionist_follow_ups`, `doctor_my_follow_ups` | `CommandBar` with tabs and counts, `StatStrip`, `Table`, `Menu`, `DueStateBadge`, `DialogForm` (`features/follow-ups`) | ✅ |
| `doctor_my_availability` | `CommandBar`, `SettingsPanel`, `RadioCard`, `ScheduleTimeline` (read-only) | ✅ |
| `shared_patient_profile` | `CommandBar` with monogram and tabs, `SettingsPanel`, `Alert`, `Dialog`; `Table` for the visit history (`features/visits`); `StatStrip`; documents with `FileDrop`, `Menu` and a preview (`features/documents`); follow-ups (`features/follow-ups`) | ✅ |
| `shared_visit_detail` | `CommandBar`, `StatStrip` (facts, without progress), `Card`, `Badge`, `Textarea`, `ConfirmDialog` (`features/visits`); the cards of `features/documents` and `features/follow-ups` | ✅ |

## 9. Deviations from the wireframes (deliberate)

| Deviation | Why |
|---|---|
| Last sign-in, sign-in email and the doctor's mobile are left out | The API does not return them. |
| Doctor stats show the room instead of the last sign-in | Same. |
| The doctors list says "Schedule set" / "No schedule yet", not weekly hours or an outside-hours count | The list endpoint returns only the block count. |
| The doctor's name is read-only in the command bar | `UpdateDoctorRequest` has no name. |
| The doctor profile keeps an appointment-length field | The API has it. |
| `/profile` shows no specialty or consultation room | `/v1/me` does not return them. |
| No "Summary" tab on the receptionist's clinic settings | The setup endpoint is owner-only. |
| The doctor rail has a Switch link for owner-doctors, and a Clinic settings link for other doctors | The wireframe shows only one of these cases. |
| Out-of-hours blocks only badge the Weekly schedule tab; it does not open by itself | The owner chooses where to look; saving is allowed. |
| Toasts confirm what makes a row leave its list (queue, appointments, follow-ups, documents); elsewhere the updated page is the feedback | The row is gone, so the page cannot show what happened. |
| Doctors get no Undo in the queue, but do for follow-ups and documents | Queue corrections are the receptionist's. A doctor may reopen a follow-up and restore a document, so may undo it too. |
| Visit numbers are `VIS-1001` everywhere | The wireframes mix `V-` and `VIS-`. |
| Closing the clinic day is on the Queue screen | Dashboards are P9. |
| Login takes a mobile number only, with no activation link or activation screen | Accounts are provisioned by OneSwasth and sign in by mobile. |
| No state-preview controls; no reference code on the inactive screen; "Check again" added | Mockup scaffolding; the code is internal; it lets a reactivated user in. |
| The forced change-password screen has no wireframe | Built in the sign-in frame. |
| Add Doctor and Add Receptionist open "contact OneSwasth support"; the dialog has no support-hours line | Staff are created by the CLI; no config for hours. |
| The receptionists page keeps "Previous receptionists" with Reactivate | Needed to reactivate. |
| On a narrow timeline only every other hour is labelled | The labels overlap on a phone. |
| The owner's clinic settings are separate `/setup/*` pages | Each saves on its own version; the rail doubles as the checklist's navigation. |
| The checklist counts the API's five items; contact is an optional row | The domain requires a receptionist and has no contact step. Open product decision. |
| Hours allow 3 blocks a day, doctor schedules 6; time pickers step by 15 minutes | API limits; 288 options per select is unusable. |
| Language applies at once, not on Save | It is an instant, account-wide action. |
| No logo upload, doctor photo or dark mode | Out of scope. |
| Patients: "Load more" instead of page numbers | Lists are cursor-paged (API-LIST-1). |
| Every dialog has a close button, also where the wireframe has none | One `DialogHeader` for all of them. |
| The profile's status badge uses the queue's words ("Consulting", not "In consultation"), and is there only while the visit is open | One `VisitStatusBadge` everywhere. |
| With a visit today, Add to queue is a secondary button | Open today's visit is the page's main action. |
| After registering, the fields are disabled | The wireframe leaves them editable, but nothing would be saved. |
| Patients: the search count is only what is shown, never a total; the search hint has no example, and is the same for doctors | The API returns no search total. One text for both roles. |
| Registration: the gender control is as wide as its options | `SegmentedControl` looks the same everywhere. |
| Undo after a reassignment puts the patient at the end of the first doctor's queue, and says so | Their old place is not kept. |
| The live state reads "Live · 10:42 am" everywhere, not "Synced" | One `LiveIndicator` for reception and doctors. |
| The notice about unfinished visits says "from an earlier day" and gives the date, not "yesterday" | The clinic may have been closed yesterday. |
| My appointments: the warning counts the affected appointments, without naming the change or its day | One warning can have several causes. |
| Queue, My queue and the follow-ups have a count in the rail; appointments show theirs on the tabs | A count in the rail is work that waits. |
| Patients: a Follow-up column in place of Today, on the Patients list only (not in Patient search or Add walk-in); All / Follow-up due is a `SegmentedControl`, not chips | A patient in a queue shows their status in place of Add to queue. Two exclusive choices are what the control is for. |
| Visit history: the tab has no count | The API returns no total of visits. The profile's strip says `25+` when there are more. |
| The profile's strip has no "since", "not linked" or Registered | Registered is in the details below; the others are not in the API. |
| Follow-ups: no "Reminders not confirmed" and no "Completed this week" (Calls to make instead), and a reminder shows only its channel | Nothing is sent before P8, and the UI never implies delivery (invariant 11). Weekly numbers belong on the P9 dashboard. |
| A document's visit is changed in Correct details, not with a link button | One form corrects type, name, date and visit. |
| An "Other" document of a visit is listed under Medical reports, with its type | Nobody would see it there otherwise. |
| A PDF opens in a new tab | The CSP allows no embedded viewer. |
| An upload shows a state per file, not a percentage | Photos are about 0.5 MB after resizing. |
| Hindi copy is a draft | Native review is part of P9. |

**Added to the wireframes after P3 (24 Dec 2026).** These were built first and are now drawn in v3, so they are the reference and not deviations: the `receptionist_edit_registration` screen; the Corrections tab and "Did you mean…" in `receptionist_patient_list` (the latter also in `doctor_patient_search`); the open correction in `shared_patient_profile`; and the two levels of match in `receptionist_patient_registration` (grey for a weaker match, so that amber keeps its meaning for a likely same person, with a badge for each reason).

**Added to the wireframes after P4 (25 Dec 2026).** Built first, then drawn in v3 and approved, so they are the reference and not deviations: the `receptionist_add_walk_in` screen with the earlier-visit question and the closed day; in `receptionist_queue` Correct status, Close clinic day and Reopen day, the two one-line notices (unfinished visits, arrived patients), Arrived below the doctors, and Finished today closed at first; Mark consulting and Mark completed in `doctor_my_queue`, without a Status column; the three choices under Today's visit in `receptionist_patient_registration`; Not yet in the Add to queue dialog; today's availability in the owner's doctors list; a grey Absent badge. Two rules come with them: a wait is marked from **30 minutes**, and the visit reason is shown on the doctor's screen only.

**Added to the wireframes after P5 (25 Dec 2026).** Built first, then drawn in v3, so they are the reference and not deviations: in `shared_visit_detail` the open box for the first note (6 rows, as for an amendment), the visit that stopped taking notes, the waiting and the cancelled visit, "Leave without saving?", Mark completed for the visit's doctor with its own text, and Patients or Patient search marked in the rail; in `shared_patient_profile` reception's Notes column ("Has notes"), no reason for reception, "+1 amendment" and the empty history; in `doctor_my_queue` "+1 amendment" and a patient without an earlier visit; in `doctor_patient_search` the doctor under the date, "Not seen yet" and "Nobody seen yet"; in `receptionist_add_walk_in` Last visit instead of Registered.

**Added to the wireframes after P6 (26 Dec 2026).** Built first, then drawn in v3 and approved by the user on 26 Dec 2026, so they are the reference and not deviations:
- `receptionist_appointments`: the Needs attention tab with appointments of any day, and Keep; Reschedule with its Reason and a day that has no slots; Cancel appointment; the earlier-visit question on arrival; the arrival toast with Undo; Undo arrival and Put back to scheduled in the row menu; Today beside another day; the closed clinic day; the notice that names a single flagged appointment.
- `receptionist_add_walk_in`: the question for someone who has an appointment, or several.
- `receptionist_patient_registration`: opened from New appointment.
- `clinic_owner_doctor_detail`: the Leave and special days card with its dialog, and the question before a day is cancelled. `doctor_my_availability`: the same days as a simple list, view only.
- `doctor_my_appointments`: age, gender and patient ID under the name.
- Scheduled is indigo (`info`, section 6) in both appointment screens.

**Added to the wireframes after P7 (26 Dec 2026), awaiting the user's approval.** Built first, then drawn in v3. Until they are approved they are a proposal, not the reference:
- `receptionist_follow_ups`: the row menu (Edit, Mark completed, Open profile, Cancel follow-up, Make active again), also on upcoming rows; the outcomes of Log call; the Book appointment dialog; Cancel follow-up with its reason; the Doctor field and the Unassigned filter; completed and cancelled rows with how they ended; Calls to make.
- `doctor_my_follow_ups`: the Cancelled tab, the same row menu, and the reminder channel in each row.
- `shared_patient_profile`: Assign to me (doctors); closed follow-ups in the list; Correct details, Replace file, Entered in error, Restore and "Show entries made in error"; earlier files and history in the preview; the upload of several files with a state per file, the partly failed upload, "Stop uploading?" and Name for a single file.
- `shared_visit_detail`: Add on the Follow-up card, the "Other" document under Medical reports, "Preview" instead of "View", and no Upload or Add on a cancelled visit.
- `receptionist_add_walk_in`: "Did they come for a follow-up?" in Add to queue.
- One note under every list: "A follow-up completes on its own when the visit it leads to completes."

## 10. How to build a new screen

1. Open the v3 file and its row in section 8. Read `docs/standards/frontend.md`.
2. Create the page under `pages/<area>/` (thin) and the logic under `features/<name>/`. Start with `CommandBar` + `PageBody`.
3. Compose the primitives. If a pattern is needed twice and nothing covers it, add it to `components/` and the catalog first (`FE-DS-1`).
4. Strings go through i18n keys (`en` + `hi`); numbers, mobiles and times use the shared formatters.
5. Cover loading, empty and error states (`FE-ASYNC-1`), keyboard use (tab order, visible focus on both planes, `Esc`) and the Hindi layout.
6. Add any new deviation to section 9.

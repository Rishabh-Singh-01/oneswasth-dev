# OneSwasth design system (v2)

> **Source of truth for the look:** `Designs/wireframe_mvp_v2/*/code.html` (19 screens). `Designs/wireframe_mvp_v1_legacy/` is history and is never a reference.
> **Source of truth for the code:** `apps/web/src/styles/tokens.css` (tokens), `apps/web/src/components/ui/` (primitives), `apps/web/src/components/layout/` (frames).
> **Live catalog:** `/dev/components` (dev-only route; `corepack pnpm dev`). Rules: `FE-DS-1`, `FE-DS-2`, `FE-STYLE-1` in `docs/standards/frontend.md`.
> **Built by:** `docs/plans/UI_FOUNDATION.md`.

## 1. Principles

- **Calm clinical utility.** Light only. White cards on a `#F9F9FF` canvas, hairline `outline-variant` borders instead of shadows (shadow only on a primary button, the dialog and the off-canvas rail).
- **Semantic-only status colour.** Success, warning, error and info appear only in `Badge`, `CountBadge` and `Alert`. Everything else is primary, neutral or secondary.
- **Meaning never rides on colour alone.** A status pill has text (and a dot or icon). An icon-only control has an accessible name.
- **Words are keys.** Every string is an i18n key, `en` and `hi` together (`FE-I18N-1`). Primitives and layouts take already-translated strings as props.
- **Port, then swap.** A new screen starts from the v2 markup and is rewritten with these components. No raw classes for something a primitive covers.

## 2. Tokens (`tokens.css`)

Values are identical to the Tailwind config in every v2 file; the *names* are kept so wireframe markup ports almost verbatim.

| Group | Tokens |
|---|---|
| Colour | Material-style roles: `primary`, `secondary`, `surface*`, `on-*`, `outline`, `outline-variant`, and `success`, `warning`, `error`, `info`, each with `-container`/`on-` |
| Radius | `rounded-sm` 4 · `rounded` **8** · `rounded-md` 10 · `rounded-lg` 12 (cards, buttons, inputs) · `rounded-full` (pills, avatars) |
| Spacing | `gutter-xs` 4 · `gutter-sm` 8 · `gutter-md` 12 · `gutter-lg` 16 · `gutter-xl` 24 · `section` 32 · `page-margin` 24 |
| Layout | `w-rail` 256 · `max-w-page` 1200 · `max-w-settings` 1040 · `max-w-narrow` 960 |
| Font family | `font-headline` (Red Hat Display) · `font-title`/`font-body`/`font-label` (Commissioner) · `font-mono` (Source Code Pro); all fall back to Noto Sans Devanagari |
| Icon size | `text-icon-sm` 16 · `-md` 18 · `-lg` 20 (default) · `-xl` 22 · `-2xl` 32 |
| Motion | `duration-state-change` 100ms · `duration-surface-enter` 200ms · `duration-surface-exit` 150ms; easing `ease-state-change`, `ease-surface-enter`, `ease-surface-exit` |

**Type roles.** Root font size is 16px; `body` is `body-md`.

| Token | Size / line | Use |
|---|---|---|
| `display` | 30/38 | Brand-panel headline only |
| `headline-lg` | 24/32 | Page title (`h1`) |
| `headline-md` | 18/26 | Card, dialog and section titles |
| `title-md` | 15/22 | Names, list item titles, empty-state title |
| `body-md` | 14/20 | Default text |
| `body-sm` | 13/18 | Help text, descriptions, table meta |
| `label-lg` | 14/20, 500 | Buttons, nav, tabs, large field labels |
| `label-sm` | 12/16, 500 | Pills, field labels in the app, column headers |
| `mono-sm` | 12/16 | IDs, token numbers, times and **mobile numbers** (with `tabular`) |

`cn()` (`lib/utils.ts`) knows these names, so `text-label-lg text-primary` keeps both.

## 3. Primitives (`components/ui/`)

| Component | Variants and notes | v2 source |
|---|---|---|
| `Button` | `primary` (+`shadow-sm`), `secondary` (white, border), `tonal`, `ghost` (primary text), `danger` (outline, red text), `destructive` (solid red); sizes `sm` 32 · `md` 40 · `lg` 44; `leadingIcon`, `trailingIcon`, `asChild` | `receptionist_dashboard` |
| `IconButton` | `ghost` or `secondary`, `sm`/`md`; `label` is required | shell, dialogs |
| `Icon` | Material Symbols; `size` sm–2xl; hidden from AT unless `label` | everywhere |
| `Input` | `size` md 40 / lg 48, `mono`, `leading` and `trailing` slots (icon, `+91`, show/hide); filled `low/40`, white on focus, `ring-2 ring-primary/20`, red when `aria-invalid` | `patient_registration`, `auth_login` |
| `Select`, `Textarea` | Same control look; the select is native with a chevron | `patient_registration` |
| `Field`, `FieldShell` | Label (always `label-lg`), control, helper or error, `required` marker or `optionalLabel` ("(optional)"); `Field size` md/lg sets the input height | all forms |
| `Badge` | Status pill: `neutral`, `info`, `success`, `warning`, `error`, `secondary`; `dot` or `icon` | queue, follow-ups |
| `CountBadge` | Number only (`min-w-6 h-6`, mono): `primary`, `warning`, `neutral`; give it `label` or mark it `decorative` | rail, tabs |
| `Alert` | `info`, `success`, `warning`, `error`, `progress` (setup banner, blue wash); optional `title`, `icon` and `action`; `role=alert` for warning and error | `receptionist_dashboard` |
| `Card` family | `Card`, banded `CardHeader` (+`actions`), `CardTitle`, `CardDescription`, `CardBody`, `CardFooter`, `CardRow` | `doctor_profile_account` |
| `Table` family | banded head, divided rows, hover `low/60`, `TablePagination`, `TableEmpty` | `patient_list` |
| `Tabs`, `TabItem` | Underline tabs; `asChild` around a `NavLink`; optional count | `shared_patient_profile`, `follow_ups` |
| `Dialog` family | overlay `inverse-surface/60`; `DialogHeader` (title, description, labelled close, optional round `icon` tile with `tone` info/warning/error), `DialogBody`, `DialogFooter` | `shared_patient_profile` |
| `Avatar` | Initials; sizes sm 32 · md 36 · lg 40 · xl 44; tones `info`, `secondary`, `neutral` | rail, profile |
| `EmptyState` | 32px icon, title, body, CTA | `patient_list` |
| `SegmentedControl` | 2–3 exclusive choices (language); toggle buttons with `aria-pressed` | new (language) |
| `Spinner` | Indeterminate, decorative | loading |
| `Skeleton` | Pulsing placeholder block; `QueryState` uses it while loading | setup screens |
| `RadioCardGroup`, `RadioCard` | Fieldset with legend and a 2-column grid of native radios styled as cards (checked: primary border) | `setup_contact_communication` |

App-level pieces built from these: `SaveFooter` (grey form footer: "Saved" / "No unsaved changes" and Save), `TimeSelect`, `WeekEditor` (collapsed days with "Edit blocks"), `SupportDialog`.

## 4. Layout (`components/layout/`)

- **Shell:** `SideNav` (header, items, footer; 256px from `lg`), `SideNavHeader` (logo, clinic, role badge), `SideNavItem` (icon, `count`; `asChild` for `NavLink`; the active item is `info-container/70` + primary text), `SideNavFooter`, `UserBlock` (avatar, name, role; links to Profile). Role badge: Reception and Owner `secondary`, Doctor `info`.
- **Page frame:** `PageHeader` (white bar: `h1`, description, a status pill and actions on the right) then `PageBody` (`p-page-margin pb-24 gap-gutter-xl`) with `width="page" | "settings" | "narrow" | "content" | "form" | "profile"` (1200, 1040, 960, 896, 768, 672; the last three are centred and used by the P2 setup screens). `PageHeader` takes `leading` (back button) and shows `status` beside the title.
- **Auth:** `AuthSplitLayout` (brand panel, top bar, centred `max-w-md` column with the `h1`, optional `aboveTitle`, footer) and `BrandPanel` (lockup on a white tile, chip, eyebrow, headline, body, pillars, security footer). The app wires the copy in `components/AuthBrandPanel.tsx` (`auth:brand.*`).

## 5. Normalisation decisions (where the v2 files disagree)

| Topic | v2 varies | The system does |
|---|---|---|
| Field label | `label-lg` on auth, `label-sm` in the app (older screens); the P2 premium screens use `label-lg` | `label-lg` everywhere |
| Input fill | `low/40`, `low/50`, `lowest` | `low/40`, white on focus |
| Focus ring | `ring-1` or `ring-2`, `/20` | `ring-2 ring-primary/20` (buttons and links keep the 2px primary outline) |
| Modal overlay | `/40` or `/60` | `/60` |
| Rail width | 240 in the old docs, `w-64` in v2 | 256 (`w-rail`) |
| Brand headline | arbitrary `text-[30px]` | `text-display` token |

## 6. Status to tone map

Use `Badge` with these tones; the label comes from i18n.

| Tone | Statuses |
|---|---|
| `warning` | Waiting, Arrived (queue), Due today, Follow-up due, Delayed |
| `info` | Consulting, Scheduled, Upcoming |
| `success` | Completed, Complete, Active, Available, Arrived (appointment checked in) |
| `error` | Overdue, Cancelled, No-show |
| `neutral` | Walk-in, Absent, View-only |
| `secondary` | Role and source chips (Reception, Owner, "Appointment · 11:00 AM") |

"Arrived" is `warning` in the live queue (still waiting for the doctor) and `success` on an appointment row. Add new statuses here first.

## 7. Patterns: specified now, built when a phase first uses them

| Pattern | Spec | Built in |
|---|---|---|
| `StatTile` / `StatStrip` | Card with a `label-sm` caption, a `headline-lg` number (`mono` for counts) and an optional delta pill; a responsive grid of 3–4 | P9 dashboards |
| `QuickActionTile` | Card-like link: icon in an `info-container` square, title, body, chevron | P9 dashboards |
| Toast / undo snackbar | `inverse-surface` bar, bottom-centre, `inverse-on-surface` text, one text action (Undo); 6s; `role=status` | P4 queue |
| `SpotlightCard` | Card with an `info-container/40` band: the patient currently being consulted, primary action Complete | P4 doctor queue |
| `FilterBar` | One row: search `Input` (leading `search`), `CountBadge` of results, `Select`s; state in the URL (`FE-STATE-1`) | P3 patient list |
| `DuplicatePanel` | `warning` `Alert` listing matches with an Open action | P3 registration |
| `<QueryState>` | Loading spinner, `EmptyState`, error `Alert` with Retry (`FE-ASYNC-1`) | P2 ✅ |
| Status map | Section 6 | P4 |

## 8. Screen to component map (all 19 v2 screens)

| v2 screen | Built from | Phase |
|---|---|---|
| `auth_login` | `AuthSplitLayout`, `BrandPanel`, `Field lg`, `PasswordField`, `Alert`, `Button lg` | P1 ✅ |
| `auth_inactive_clinic_access` | `AuthSplitLayout`, `BrandPanel`, `Avatar`, `Badge`, `Alert`, `Button` | P1 ✅ |
| `auth_invitation_account_activation` | Not built (**deviation**, see section 9) | – |
| `doctor_profile_account` | `PageHeader`, `PageBody narrow`, `Card`/`CardHeader`/`CardRow`, `Avatar`, `Dialog`, `SegmentedControl`, `Button danger` | P1 ✅ |
| `clinic_owner_clinic_settings` | `PageHeader`, `PageBody settings`, `Tabs`, `Card` family, `Field`/`Select`/`Textarea`, `Table`, `Dialog`, `Badge` | P2 ✅ (owner: separate `/setup/*` pages; doctor and receptionist: view-only `/clinic-settings` tabs) |
| `receptionist_dashboard` | `PageHeader`, `PageBody`, StatStrip, `QuickActionTile`, `Table`, `Alert`, `Button` | P9 |
| `receptionist_queue` | `PageHeader`, `Table` + `Badge` (status map), `CountBadge`, `Dialog` (reassign), Toast, `Button` | P4 |
| `receptionist_patient_list` | `PageHeader`, FilterBar, `Table`, `TablePagination`, `TableEmpty`, `Avatar`, `Button` | P3 |
| `receptionist_patient_registration` | `PageHeader`, `PageBody narrow`, `Card`, `Field`/`Select`, DuplicatePanel, `Alert` | P3 |
| `receptionist_appointments` | `PageHeader`, `Tabs`, `Table`, `Badge`, `Dialog` (book, reschedule), `Field`/`Select` | P6 |
| `receptionist_follow_ups` | `PageHeader`, `Tabs` with `CountBadge`, `Table`, `Badge` (due, overdue), `Dialog` | P7 |
| `doctor_dashboard` | `PageHeader`, StatStrip, SpotlightCard, `Table`/list, `Badge` | P9 (spotlight from P4) |
| `doctor_my_queue` | `PageHeader`, SpotlightCard, `Card` rows, `Badge`, `Button`, Toast | P4 |
| `doctor_my_appointments` | `PageHeader`, `Table`, `Badge`, `Tabs` | P6 |
| `doctor_patient_search` | `PageHeader`, FilterBar, `Table`, `Avatar`, `EmptyState` | P3 |
| `doctor_my_follow_ups` | `PageHeader`, `Tabs`, `Table`, `Badge`, `Dialog` | P7 |
| `doctor_my_availability` | `PageHeader`, `Card`, `Field`/`Select`, `Table` (weekly hours), `Alert`, `Dialog` | P4 |
| `shared_patient_profile` | `PageHeader` with `Avatar`, `Tabs` (overview, visits, documents) with `CountBadge`, `Card` family, `Table`, `Dialog` (upload, preview) | P3 |
| `shared_visit_detail` | `PageHeader` (visit id in mono), `Card` family, `Badge`, `Tabs`/sections, `Dialog` (note correction) | P5 |

## 9. Deviations from v2 (deliberate)

| Deviation | Why |
|---|---|
| Login takes a **mobile number only** (with a `+91` prefix), not "email or mobile" | Product decision: accounts sign in by mobile (`loginEmailFor`). |
| **No activation link** on login and no `auth_invitation_account_activation` screen | Accounts are provisioned by the platform admin; the first login forces a password change. |
| No state-preview tabs on login | Mockup scaffolding. The banners come from real states (`?reason=`, sign-in errors). |
| "Check again" on the inactive screen | Functional extra: lets a user in once the subscription is reactivated. |
| The inactive footer shows "Signed in as … · clinic" without a reference code | The reference code is internal. |
| Below `lg`, the rail is an off-canvas drawer opened from a top bar (v2 stacks the rail above the page) | Gets the rail out of the way on small screens; the full tablet pass is P9. |
| Change password lives on Profile in a dialog (v2 has no such control); language and sign-out moved to Profile | v2's rail has no room for them. |
| `change-password` (forced) has no v2 wireframe | Built in the same split layout as login. |
| Brand-panel version string ("v1.0 MVP") omitted | No build-time version exists. `BrandPanel` has a `footerMeta` slot for later. |
| Hindi brand and profile copy is a draft | Native review is part of P9. |
| The owner's clinic settings are **separate pages** under `/setup/*` (summary, profile, hours and holidays, contact, doctors, receptionists), not one scrolling page with tabs | Each screen saves on its own with its own version, and the rail doubles as the setup checklist's navigation. The tabbed layout is kept for the view-only `/clinic-settings` that doctors and receptionists see. |
| The **setup summary** (a five-item checklist with a status badge and the permission-boundary note) has no v2 wireframe | The owner setup checklist is on the missing-wireframes list (ROADMAP); built from `Card`, `Badge` and `Alert`. |
| **Add Doctor / Add Receptionist** open a "contact OneSwasth support" dialog instead of a form | Staff accounts are created by the CLI in the MVP. |
| No logo upload, doctor photo or room-assignment logic | Out of P2's scope (storage is P7). |
| Time pickers step by 15 minutes (a stored 5-minute value stays selectable) | 288 options per select is unusable; the API accepts 5-minute steps. |
| The profile card on `/profile` edits name and email, with the mobile number read-only | The mobile number is the login ID (CLI only). |
| The setup rail is reduced (Setup label, six links, user block with chevron, Sign Out); "My Profile" in setup mode shows "Back to Setup" | Matches the `*_premium` P2 designs. |
| The setup checklist counts the API's five items (profile, hours, doctor, receptionist, owner account); "Contact & communication" is shown as an optional row, not counted | The domain requires a receptionist and has no contact step; the design shows 5 steps with the receptionist optional. Open product decision. |
| Hours allow 3 blocks a day, doctor schedules 6 | API limits (`MAX_BLOCKS_PER_DAY`); the design shows "N remaining". |
| Doctor profile and weekly schedule keep **separate Save footers** | Two endpoints with separate versions; the design has one Save. |
| Change password and Sign out stay on Profile (Sign out moves to the rail in setup mode) | v2's profile has no such controls. |
| Language radio cards apply **immediately** instead of on Save | The language switch is an instant, account-wide action. |
| Button labels are sentence case ("Save changes") | App-wide copy convention; the designs use Title Case. |
| The support dialog has no support-hours row; the view-only page subtitle has no owner name | No config or data for them. |
| The receptionists screen keeps a "Previous receptionists" card with Reactivate | Needed to reactivate; not in the design. |
| The `/clinic-settings` rail label is "Clinic Info" | Matches the design's page. |

Visual differences found in the side-by-side pass are appended here (WP7).

## 10. How to build a new screen

1. Open the v2 file and the row in section 8. Read the standards for the area (`frontend.md`).
2. Create the page under `pages/<area>/` (thin) and the logic under `features/<name>/`. Start with `PageHeader` + `PageBody`.
3. Port the markup, replacing raw class soup with the primitives. If a pattern appears twice and no primitive covers it, add the primitive to `components/ui/` (or `layout/`) and to the catalog **first** (`FE-DS-1`).
4. Strings go through i18n keys (`en` + `hi`); numbers, mobiles and times use the shared formatters; mobiles and IDs are `font-mono`.
5. Cover loading, empty and error states (`FE-ASYNC-1`), keyboard use (tab order, visible focus, `Esc` on dialogs) and the Hindi layout.
6. Add any new deviation to section 9.

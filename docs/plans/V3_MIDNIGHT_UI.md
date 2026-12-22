# Move the UI to the v3 Midnight design system

> **Status:** 🟡 built 23 Dec 2026; waiting for the user's visual check. Initial JS 274.56 kB gzip (budget lowered to 278).
> **Baseline:** initial JS 288.52 kB gzip (budget 289).
> **Branch:** `design/v3-midnight-wireframes` (current) · **Delivery:** one PR, one commit per work package
> **Look:** `Designs/wireframe_mvp_v3_midnight/` (values: `_theme/midnight.css`) · **Rules:** `docs/design/DESIGN_SYSTEM.md`

## Context

Every built screen (auth, shell, profile, owner setup, view-only clinic settings) follows the v2 wireframes. Midnight was adopted on 21 Dec 2026 as the base design for the whole MVP, and all screens have been redrawn in it, but the code is still v2. Moving now means P3 onwards is built once, on the right system.

**Outcome:** every existing screen matches v3, the shared components P3–P9 need are in place, and the docs name v3 as the only reference.

**Decisions (user, 23 Dec 2026)**
1. **UI only.** No API, contract or DB change. Wireframe facts the API does not return are left out and recorded as deviations.
2. **Owner + doctor switches workspaces:** two rails with a switch link, as in the wireframe.
3. **One PR**, including the uncommitted v3 wireframe folder.

**Not in scope:** screens that are not built yet (dashboards, queue, patients, appointments, follow-ups, visit detail, availability), toasts (P4), dark mode, a "leave with unsaved changes?" prompt, and the P9 tablet pass.

## Screen map

| Route | v3 wireframe | Main change |
|---|---|---|
| `/login`, `/change-password` | `auth_login` | Navy brand plane, form in a panel on the canvas |
| `/inactive` | `auth_inactive_clinic_access` | Same frame, support details card |
| Shell, coming-soon pages | `_theme/shell.js` | Navy rail, workspace switch, dark drawer |
| `/setup`, `/setup/{profile,hours,contact,doctors,receptionists}` | `clinic_owner_clinic_settings` | Command bar, stat strip, settings rows, tables |
| `/setup/doctors/:doctorId` | `clinic_owner_doctor_detail` | Tabs, one Save, stat strip, timeline |
| `/profile` | `doctor_profile_account` | Tabs: Profile, Password, Clinic access |
| `/clinic-settings` | `clinic_owner_clinic_settings?role=reception` | View-only tabs in the command bar |

Owner sections stay **separate routes**. The wireframe's `#hash` sections are only a mock-up device.

## Work packages

### WP0 · Baseline
- Commit the wireframe folder and this plan. No Claude trailers on commits or the PR (`GIT-AUTH-1`).
- Record the current `check:bundle` number and take "before" screenshots.
- Add `@fontsource/geist-sans` (5.3.1, OFL). An earlier note says local Node 22 could not install packages, but `corepack pnpm exec node -v` now reports 24.24.0, so try it first. If it still fails, stop and ask the user. Do not install anything globally.

### WP1 · Tokens and fonts
Files: `apps/web/src/styles/{tokens,globals}.css`, `src/lib/utils.ts`, `src/components/LogoMark.tsx`

- Set the colours, type, radii and spacing from spec §3. Use `outline` `#646D82`, the AA-safe value the wireframes use.
- New tokens: `primary-hover`, `panel-border`, `input-fill`, monogram and logo colours, `radius-xl` / `2xl`, shadows `panel` / `primary` / `float`, type `cmd-name` / `stat`, spacing `panel` (28px) and timeline columns.
- Add a `plane-dark` utility that re-points the tokens (spec §3.3). It must also set its own `background`, `color` and `--ring`: `--ring` is resolved at `:root`, so it does not follow the scope by itself.
- Fonts: Geist 400–700, plus Noto Sans Devanagari 700. Remove Red Hat Display, Commissioner and Source Code Pro. Replace `font-mono` with `tabular` and rename the `mono` prop to `tabular`.
- Teach `cn()` the new type and shadow names, with cases in `test/lib/cn.test.ts`. Otherwise tailwind-merge drops them.

**Traps**
- `primary-container` changes from a dark blue to a pale wash. Fix every use as a hover, ring or dark fill (`Button`, `BrandPanel`, `--ring`) in this same commit.
- `rounded-lg` drops from 12px to 8px, so panels need `rounded-xl` and dialogs `rounded-2xl`.

### WP2 · Primitives (`components/ui/`)
| Component | Change |
|---|---|
| `Button`, `IconButton` | md 40 / sm 34 / lg 44, add `xs` 28; `primary-hover`; muted ghost |
| `control`, `Input`, `Select` | 40px only (drop `lg`), `input-fill` at rest |
| `Card` | Panel look: `panel-border`, `shadow-panel`, `rounded-xl`, header without the band |
| `Tabs` | Ink text with an indigo underline, `dirty` dot, warning count |
| `Avatar` | Solid indigo monogram; `initialsOf` strips honorifics (Dr, Dr., डॉ.) so "Dr. Ananya Rao" gives "AR" |
| `Badge`, `Alert`, `Table`, `Dialog`, `RadioCard`, `SegmentedControl`, `EmptyState`, `Skeleton` | Restyle to `midnight.css`; keep the labelled ✕ on dialogs |

### WP3 · New shared components
- **`layout/CommandBar`** replaces `PageHeader`: sticky, with back link, monogram, `h1`, status, meta, actions and a tabs slot.
- **`layout/PageBody`**: full width, 32px sides, 16px gaps. Remove the `width` variants and unused container tokens.
- **`StatStrip`** (label, value, sub-text, progress cell; two columns below `lg`) and **`SettingsPanel` / `SettingsRow`** (280px title and help on the left, field grid on the right).
- **`SaveActions`** replaces `SaveFooter`: "Up to date", "Unsaved changes" + Discard, "Saving…", "All changes saved" for 2.5 s. Save is secondary and disabled when idle, primary when dirty. It submits through the button's `form="<id>"`, so Enter still works.
- **`ScheduleTimeline`** (spec §5), split into timeline, day row and day editor. It lives in `components/`, not `features/staff`, because My Availability (P4) reuses it read-only.
  - Pure maths goes in `lib/timeline.ts`: axis span, positions, totals, copy and quick fill. Unit-test it.
  - Reuse `TimeSelect`, `validationKey`, `isOutsideClinicHours`, `minutesOf` and `MAX_BLOCKS_PER_DAY`.
  - Percent positions may use inline `style` (`FE-STYLE-1` exception). Hatching is a CSS utility.

### WP4 · Shell and workspaces (`app/shell/`)
- `nav.ts`: keep `navFor` as the full set of allowed paths and the home page, because `ShellRoute` and `OwnerOnly` depend on it. Add `railFor(roles, pathname, { setupOnly })` for what the rail shows.
- **The workspace comes from the URL**, with no stored state: `/setup*` is the owner rail, everything else the doctor rail. `/profile` shows the doctor rail, as in the wireframe.
- Owner rail: Setup, Staff, and Switch → "My doctor workspace" (`/dashboard`). Doctor rail: Today, Patients, Me, and Switch → "Clinic settings" (`/setup`).
- Switch links show only for owner + doctor in an active clinic. In setup mode the owner rail always shows, including on `/profile`, so `setupAccountNav` ("Back to Setup") is removed.
- The role chip shows the current workspace. Sign out is always at the foot of the rail. The drawer and mobile top bar carry `plane-dark` themselves, since the drawer renders in a portal.

### WP5 · Auth screens
- Restyle `BrandPanel` and `AuthSplitLayout`. Add the decorative queue preview from the wireframe on login only, `aria-hidden`, with sample names from i18n.
- Keep mobile-only sign-in, no activation link, the language toggle, "Check again", and no reference code.
- Lazy-load `ChangePasswordPage`, `InactiveClinicPage` and `ProfilePage` (`PERF-WEB-2`), which also offsets the new components.

### WP6 · Owner setup and view-only settings
- **All owner pages:** `CommandBar` with a clinic status badge. The badge replaces `SetupBanner` and its notes, as in the wireframe.
- **Summary:** alert, stat strip, checklist panel. Keep an info alert with "Continue setup" while steps remain (the wireframe only draws the finished state). The page gathers the stats, because `features/clinic` may not import `features/staff`: active doctors, receptionist, weekly open hours, next holiday, required steps.
- **Profile, contact:** `SettingsRow` forms with Save in the bar.
- **Hours:** inline rows (day, open switch, selects, "Add block"). `WeekEditor` becomes hours-only and moves to `features/clinic`. Holidays still save at once.
- **Doctors, receptionists:** tables. The doctor's name is the link; do not make the row click-only. Keep "Previous receptionists" with Reactivate.
- **`/clinic-settings`:** four tabs in the command bar, still in the URL.

### WP7 · Doctor detail
- Tabs through `?tab=profile|schedule`. **Keep both panels mounted** and hide the inactive one, so drafts survive a tab switch.
- Stat strip from existing data: weekly hours, days available, appointment length, room, profile completeness (specialization, registration number, room, schedule).
- **One Save over two endpoints that share one `version`:**
  1. Validate both sections. On a problem, send nothing, open that tab and that day.
  2. `PATCH` the profile if dirty, then `PATCH` the schedule using **the version returned by the first call**. Sending the original version would always give a 409.
  3. If the second call fails, the profile stays saved, the schedule stays dirty and the error shows at the top. Never show "All changes saved".
- A 409 shows the error strip with Reload. Outside-hours blocks show the count badge and amber bars, and saving stays allowed.
- An inactive doctor gets an info strip and a primary Reactivate button. The impact dialog keeps only what the API returns.

### WP8 · Profile
- Tabs through `?tab=`: Profile (name, email, read-only mobile, language), Password (`ChangePasswordForm` inline, no dialog), Clinic access (roles, link to setup for owners, Sign out).
- Language still applies at once and is not part of Save. Use `LanguageSwitcher` and delete `LanguageChoice`.

### WP9 · Copy, catalog, docs
- `en` and `hi` together. Follow the wireframe copy in sentence case ("Setup summary", "Clinic settings"). Remove unused keys. New Hindi is a draft until the P9 review.
- Update `/dev/components` with the new tokens and components.
- Fold the v3 spec into `docs/design/DESIGN_SYSTEM.md` (tokens, primitives, layout, screen map, deviations) and delete `DESIGN_SYSTEM_V3_MIDNIGHT.md`.
- `git mv` v2 to `Designs/wireframe_mvp_v2_legacy/`. Drop "experiment" from the v3 folder and fix its spec path.
- Update `CLAUDE.md`, `PROJECT_SUMMARY.md` §8, `ROADMAP.md` and `docs/standards/frontend.md` (`FE-STYLE-1`, `FE-DS-1`, `FE-DS-2`).

## Deviations to record in `DESIGN_SYSTEM.md`

| Wireframe shows | We do | Why |
|---|---|---|
| Upcoming appointments, last sign-in, sign-in email, doctor mobile | Left out | Not in the API |
| Weekly hours and outside-hours count in the doctors list | "Schedule set" / "No schedule yet" | The list returns only a block count |
| Editable doctor name | Read-only in the bar | Not in `UpdateDoctorRequest` |
| No appointment-length field | Kept | Existing setting, still needed |
| "Summary" tab for receptionists | Left out | The setup endpoint is owner-only |
| Counts in the rail | Left out until P4 | No live data yet |
| No switch or clinic info link in the doctor rail | Switch for owner + doctor, clinic settings link for other doctors | Otherwise neither is reachable from the rail |
| Schedule tab opens itself on a warning (spec §6) | Badge only | Matches the wireframe and respects the URL |
| Toasts after some actions | The updated page is the feedback | Toast arrives in P4 |

Carry over the v2 deviations that still apply. Drop those v3 resolves: separate Save footers, setup rail and "Back to Setup", and the password dialog.

## Tests

Behaviour assertions stay; update only names and structure that really changed.
- **New:** `lib/timeline`, `initialsOf` honorifics, `SaveActions` states, `CommandBar`, `ScheduleTimeline` (edit, copy, quick fill, 6-block limit, outside and invalid blocks), `railFor` for each role set and setup mode.
- **Doctor detail:** both sections dirty sends the second call with the first response's version; second call failing; drafts survive a tab switch; a validation error opens the right tab.
- **Update:** `test/shell/*`, `test/features/setup/*`, `test/features/auth/auth-flow.test.tsx`, `test/components/*`.

## Verification

1. `corepack pnpm typecheck`, `lint`, `depcruise`, `knip`, `test`, `check:drift` (must show no change).
2. `corepack pnpm --filter @oneswasth/web build`, then `check:bundle`: within 289 kB gzip. Lower the budget if there is room, never raise it.
3. These searches of `apps/web/src` return nothing: `font-mono`, `PageHeader`, `SaveFooter`, `SetupBanner`, old font names, raw hex outside `tokens.css`.
4. Run `db:start`, `db:bootstrap`, `db:migrate`, `db:seed`, `dev`, and compare each route with its wireframe at 1440, 1366×768, 1024 and 390px, in English and Hindi.
5. Walk through as owner in setup, owner + doctor (switch both ways), doctor and receptionist. On doctor detail check: dirty, saving, saved, invalid, 409 from a second browser, outside hours, inactive, loading.
6. Keyboard: visible focus on both planes, tab order through the bar, drawer and dialogs close on Esc, each timeline row announces its schedule.

**Done when** all of the above pass, the docs name v3 as the only reference, and the ROADMAP has a "v3 Midnight UI" block. The user does the final visual check and pushes the branch. PR title: `feat(web): move the UI to the v3 Midnight design system`.

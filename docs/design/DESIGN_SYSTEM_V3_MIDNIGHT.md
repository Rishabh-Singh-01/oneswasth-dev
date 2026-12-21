# Design system v3: Midnight (adopted direction)

> **Status:** adopted on 21 Dec 2026 as the base design for OneSwasth. **Not yet implemented.** `DESIGN_SYSTEM.md` stays the spec for the code as it is today. A later branch redraws the wireframes and moves the UI to this system, then folds this file into `DESIGN_SYSTEM.md`.
> **Origin:** three rounds of a dev-only UI lab on the owner's doctor detail page (ten complete systems, then six Midnight layouts, then eight command-header variations). The lab code and its notes have been removed; this file keeps everything that was decided. The chosen state was round 3, layout C4: navy rail, indigo accent, Geist, comfortable density, 8px corners, shadow + hairline panels, blue-tint canvas, timeline schedule.

## 1. The idea in one line

A **dark navy rail** beside a **bright, calm, full-width workspace**. Every page opens with a **sticky command bar**: who or what this is, its save state and its actions on one line, and underline tabs under it, so you see one section at a time. Content sits in white panels with a hairline and a soft shadow on a faintly blue canvas. One indigo accent, Geist, 8px corners, 40px controls. The register of a professional tool (Linear, Stripe dashboard), not a consumer app.

## 2. Principles

1. **Two planes.** The dark rail says "where am I"; the light workspace says "what am I doing". Nothing else on the page is dark (overlays and toasts aside).
2. **One accent.** Indigo marks the primary action, the selected tab, links, focus and progress. Status colours appear only in badges, alerts, warnings and the schedule's out-of-hours marks.
3. **Command bar first.** Identity, save state, Save and the page's main actions live in one sticky bar at the top of the workspace. Nothing important hides at the bottom of a long page.
4. **One section at a time.** Detail pages use underline tabs instead of a long scroll. A dot on a tab marks unsaved edits there, and a count marks problems.
5. **Settings rows.** A form panel puts its title and help on the left and the fields on the right, which uses wide screens well and reads like a settings page.
6. **Facts at a glance.** Key numbers sit in a stat strip under the bar, not in a side column.
7. **Quiet until needed.** With nothing to save, Discard hides and Save is a grey secondary button; it turns indigo the moment something is dirty.
8. **Comfortable, not loose.** 40px controls and 28px panel padding. It still fits a 1366×768 clinic PC.

## 3. Tokens

These map onto the existing token names in `apps/web/src/styles/tokens.css` (Material-style roles), so primitives keep their class names and only the values change.

### 3.1 Colour: workspace

| Role | Token | Value | Today |
|---|---|---|---|
| Canvas | `surface` | `#F1F4FB` (blue tint) | `#F9F9FF` |
| Panel, card, command bar | `surface-container-lowest` | `#FFFFFF` | same |
| Subtle fill (input rest fill at 40%, table heads, tab pills) | `surface-container-low` | `#F0F2F7` | `#F3F3FB` |
| Fill, progress track | `surface-container` | `#E8EBF2` | `#EDEDF6` |
| Fill strong | `surface-container-high` / `-highest` | `#DFE3EC` / `#CFD5E1` | |
| Ink | `on-surface` | `#0F172A` | `#191B21` |
| Muted text | `on-surface-variant` | `#4B5565` | `#424752` |
| Placeholder, strong border | `outline` | `#6B7488` (see §3.6: use `#646D82` if inputs keep a tinted fill) | `#737783` |
| Hairline, dividers | `outline-variant` | `#E3E7EF` | `#C3C6D4` |
| Panel edge | new `panel-border` | `#EBEEF4` | |
| Inverse (overlay, toast) | `inverse-surface` | `#0B1020` | `#2E3037` |

### 3.2 Colour: accent and status

| Role | Value | Hover | Wash (container) | On wash |
|---|---|---|---|---|
| Primary / info (indigo) | `#4F46E5` | `#4338CA` | `#EEF0FF` | `#3730A3` |
| Success | `#047857` | | `#E8F8F1` | `#065F46` |
| Warning | `#B45309` | | `#FFF6E5` | `#92400E` |
| Error | `#DC2626` | | `#FEF1F1` | `#991B1B` |

`secondary-container` / `on-secondary-container` take the indigo wash and ink (`#EEF0FF` / `#3730A3`). `on-primary` stays white. Focus ring: 2px `#4F46E5` (inputs: border indigo plus a 2px `primary/20` ring).

### 3.3 Colour: the rail (dark plane)

The rail re-points the same tokens inside itself, so the rail components (`SideNav`, `SideNavItem`, `UserBlock`, `Badge`) need no dark fork.

| Role | Token inside the rail | Value |
|---|---|---|
| Background | `surface-container-lowest` | `#0B1020` |
| Hover / pressed / strong fills | `surface-container-low` / `-container` / `-high` | `#141A2E` / `#1B2238` / `#232B45` |
| Text / muted text | `on-surface` / `on-surface-variant` | `#E7EAF3` / `#9AA3B8` |
| Dividers / strong border | `outline-variant` / `outline` | `#1C2440` / `#3A4466` |
| Accent (logo, links) | `primary` | `#A5B4FC` |
| Active item fill / text | `secondary-container`, `info-container` / their `on-` | `#242A43` (indigo-300 at 16% over the rail) / `#C7D2FE` |

### 3.4 Type

**Geist** for everything (headlines, titles, body, labels, numbers via tabular figures). Geist has no Devanagari, so Hindi falls back to **Noto Sans Devanagari** (already installed). A true monospace is kept only for IDs if needed; times, counts and registration numbers use Geist tabular figures.

| Token | Value |
|---|---|
| `headline-lg` (page title) | 22/28, 700, −0.4px |
| Command-bar name | 17/24, 700 |
| Stat value | 17/24, 700, tabular |
| `headline-md` (panel title) | 15/22, 700 |
| `title-md` | 15/22, 600 |
| `body-md` / `body-sm` | 14/20 / 13/18, 400 |
| `label-lg` (field labels, tabs, buttons) | 13/20, 500 |
| `label-sm` (badges, table heads) | 12/16, 500 |
| `mono-sm` (times, counts) | 13px Geist tabular |

The logo wordmark gets its own tokens, so changing panel-title tokens never resizes it.

### 3.5 Shape, density, elevation

| Token | Value |
|---|---|
| Radius | `radius-md` 6 (small), `radius-lg` 8 (controls, buttons, menus), `radius-xl` 12 (panels), `radius-2xl` 16 (dialog, floating bars) |
| Control height (input, select) | 40px |
| Buttons | md 40, sm 34, lg 44 |
| Icon buttons | md 40, sm 32 |
| Panel padding | 28px |
| Page side padding | 32px (`section`) |
| Gaps | 16 between panels, 24 between work area and bar, 16 inside field grids |
| Panel elevation | 1px `#EBEEF4` border **and** `0 1px 2px rgb(15 23 42 / .04), 0 2px 8px -2px rgb(15 23 42 / .05)` |
| Primary button | `0 1px 2px rgb(15 23 42 / .12)` + 1px inner highlight `rgb(255 255 255 / .15)` |
| Floating (menus, dialog, toasts) | `0 20px 40px -12px rgb(15 23 42 / .25)` |
| Dividers inside panels | 1px `outline-variant` `#E3E7EF` |

### 3.6 Contrast (WCAG 2.x, computed)

| Pair | Ratio |
|---|---|
| Ink on panel / on canvas | 17.85 / 16.21 |
| Muted text on panel / on canvas | 7.54 / 6.84 |
| Placeholder `#6B7488` on white / on the input rest fill `#F9FAFC` | 4.69 / **4.49** (just under AA: use `#646D82`, 4.96, or a white input fill) |
| Indigo on panel / on canvas; white on indigo button | 6.29 / 5.71; 6.29 |
| Indigo ink on indigo wash | 8.77 |
| Success / warning / error text on their washes | 7.00 / 6.61 / 7.54 |
| Error red on white (Deactivate label) | 4.83 |
| Rail text / muted / accent / active item text | 15.74 / 7.49 / 9.50 / 9.47 |

## 4. Layout

### 4.1 App frame

- **Rail**, 256px from `lg`, navy: logo and the role chip, the clinic name, section label ("SETUP"), items with outline icons, then the user block (avatar, name, "My Profile · role", chevron) and Sign out at the bottom. The active item is the indigo-tinted fill with light indigo text.
- **Workspace**: the canvas, full width. No 1200px cap on detail and settings pages; panels stretch with the window.
- **Below `lg`** the rail becomes the off-canvas drawer; it keeps the dark plane (still to be designed in detail).

### 4.2 Command bar (every detail page)

Sticky at the top of the workspace, white, 1px hairline below, side padding 32, top padding 12.

- **Row 1, left:** 32px round indigo monogram with white initials (honorifics stripped: "Dr. Ananya Rao" → "AR"), the name (17/700), the status badge with a dot, then the meta line in muted 13px on the same line ("General Physician · MMC-2014-08812 · Room 2").
- **Row 1, right:** the save state text ("Up to date", amber dot + "Unsaved changes", green check + "All changes saved"), Discard (ghost, only while dirty), Save (`sm`; grey secondary when idle, indigo primary when dirty, spinner and "Saving…" while saving), a 20px vertical divider, then the destructive or main secondary action (Deactivate: outline button, red label and icon).
- **Row 2:** underline tabs, 24px apart, 13/500; the active tab is ink with a 2px indigo underline, others muted. A 6px amber dot marks a tab with unsaved edits; a warning count badge marks problems (for example out-of-hours blocks on Weekly schedule).
- A failed save (409 `stale_version`) shows as an error alert strip at the top of the work area with **Reload**.

### 4.3 Work area

- Padding 32 at the sides, 24 at the top; 16px between blocks.
- **Stat strip** (first block): one panel split into five equal cells by hairlines. Four facts (label muted 13px, value 17/700 tabular), then a progress cell (label, "3 / 5" right-aligned, a 6px indigo bar on a grey track). Two columns on small screens.
- **Settings-row panels** for forms: from `lg`, a 280px left column (panel title 15/700, one-line muted help under it) and the fields on the right in a two-column grid. Labels 13/500 in ink, a red `*` for required, "(optional)" muted after optional labels. Inputs 40px with a faint fill at rest, white with an indigo border and ring on focus.
- **Flush panels** for editors and tables: a header (title and help) above a divider, then content edge to edge.

### 4.4 Save model

- **One save per page**, in the command bar; it saves every dirty section (profile, then schedule).
- Switching tabs keeps the drafts; the tab dot shows where the edits are.
- Validation blocks Save and opens the tab with the problem; the message sits under the field or block.
- After a save the bar shows "All changes saved" briefly, then "Up to date".

### 4.5 Status and destructive actions

- Status is a badge with a dot: success "Active", neutral "Deactivated".
- Deactivate is the outline-red button at the right of the command bar. It opens a confirm dialog with the impact list (signed out of the doctor screens; schedule kept). When the doctor is inactive the button becomes **Reactivate** (primary).

### 4.6 Dialogs

Overlay `#0B1020` at 60%, white dialog with 16px corners and the floating shadow, a round icon tile tinted by tone (info indigo, error red), title, body, and a footer with Cancel (secondary) and the confirm (destructive or primary).

## 5. Schedule editor: the timeline

The weekly schedule is drawn as a time grid, so "outside the clinic's hours" is seen, not read. It replaces the row-and-"Edit blocks" `WeekEditor` for doctor schedules (clinic hours can adopt it later).

- **Grid:** one row per day (Mon–Sun), columns `120px | track | 88px` (day short name, the track, the day's total "6 h 30 min" or "Off").
- **Axis:** labels every 2 hours ("9 am", "11 am"), from 7 am to 10 pm, widened to fit any block or opening outside that span.
- **Track:** 44px tall, 8px corners, hairline, faint hour lines.
  - The **clinic's opening** is a band inset 4px: indigo wash with a dashed indigo/30 border.
  - The **doctor's blocks** are indigo bars inset 8px with white 11.5px tabular text "9:30 am – 1 pm" when wide enough (the row's accessible name still carries the times).
  - A block **outside the clinic's hours** is amber wash with an amber border and fine diagonal hatching; the day name gets a 6px amber dot.
  - An **invalid** block (end before start) shows as a thin red sliver.
  - A day the clinic is **closed** is hatched with "Clinic closed" in the middle.
- **Editing:** each row is a button named with the day's schedule; it opens the day editor below the row (faint fill, 24px padding):
  - one line per block: start and end selects (15-minute steps, 12-hour labels), "to" between them, a delete icon button, and an "Outside the clinic's opening hours" warning badge when it applies; the validation message sits under its block;
  - "Add block (n remaining)", up to 6 a day;
  - **Quick fill:** Morning 9–1, Evening 5–9, Match clinic hours; **Copy to Mon–Fri**; **Clear day**; and **Done**.
  - A day with a validation problem opens by itself.
- **Footer:** legend (clinic open, doctor available, outside clinic hours) and the week total.

## 6. States (all must exist on every detail page)

| State | How it shows |
|---|---|
| Normal | Profile tab open, save state "Up to date", Save grey |
| Dirty | Amber dot on the tab and in the bar ("Unsaved changes"), Discard appears, Save indigo |
| Outside-hours warning | Schedule tab opens itself, a count badge on the tab, amber hatched bars, amber dot on the day; saving is still allowed |
| Validation error | Schedule tab opens itself with the day editor open; the message under the block; Save blocked |
| Stale (409) | Error strip at the top of the work area, "Someone else updated this", Reload |
| Saving | Save shows a spinner and "Saving…"; Discard disabled |
| Saved | Green check and "All changes saved" in the bar, then "Up to date" |
| Inactive | Neutral "Deactivated" badge; Reactivate (primary) in the bar |
| Loading | Skeleton of the bar, the stat strip and one panel |
| Hindi | Labels in Noto Sans Devanagari; the layout must not truncate the longer Hindi strings |

## 7. Carrying it to the other screens (for the redesign branch)

- **Every detail or settings page:** command bar (identity or page title, save state, actions) → stat strip where there are numbers → settings-row panels or flush panels.
- **List pages** (doctors, receptionists, later patients): command bar with the page title and the primary action ("Add doctor"); a flush panel with the table (head on `surface-container-low`, 12/500 muted labels, hairline rows, a monogram per person, a status badge).
- **Setup summary / dashboard:** the stat strip pattern for counts and progress, panels for the checklist.
- **Clinic profile, contact, hours:** settings-row panels; the single save lives in the command bar.
- **Queue and front-desk screens** (later phases): same tokens and bar; density may need its own decision once those screens are designed.

## 8. Implementation notes for the redesign branch

- **Tokens:** change the values in `styles/tokens.css` (§3). Add `panel-border`, the panel shadow, `radius-xl`/`2xl` and a rail scope that re-points the tokens (as in §3.3).
- **Fonts:** add `@fontsource/geist-sans` (400, 500, 600, 700) and drop Red Hat Display, Commissioner and Source Code Pro once nothing uses them. Installing needs Node 24 (the repo's engine); local Node 22.14 could not install packages.
- **Primitives:** `Button` md 40 / sm 34; controls 40; `Card` without the banded header (border + shadow); `Tabs` as underline tabs with dot and count; `Badge` with a dot.
- **New components:** `CommandBar` (identity, save state, actions, tabs), `StatStrip`, `SettingsPanel` (left title and help, right fields), `Monogram` (strips honorifics), `ScheduleTimeline` (§5), and the quiet Save behaviour.
- **Wireframes:** redraw `Designs/wireframe_mvp_v2` screens in this system before the code (the repo rule is that the wireframes are the reference).
- **Bundle:** watch PERF-WEB-1; the P2 work was already near the 289 kB gzip budget, and a new font family adds weight.
- **Docs:** fold this file into `DESIGN_SYSTEM.md` (§1–§3 tokens, primitives, layout, screen map) and update `/dev/components`.

## 9. What was tried and not chosen

| Tried | Why not |
|---|---|
| Today's look (A), refined clinical (B), editorial warm serif (C), split master-detail (D), soft pastel (G), Swiss black-and-white (H), aurora glass (I), dense 30px operations (J) | Midnight (F) read as the most trustworthy and premium; G and I felt consumer, H too stark, C costly to roll out, J too dense for receptionists. J's command bar and checks list, and E's timeline, were kept as ideas and reappear here. |
| Midnight layouts: summary side column, ⋯ overflow menu for status, identity card without a header band, settings side-nav, Overview-first tab | The command header (status and save in a sticky bar, stats in a strip) scanned fastest. |
| Command-header variations: stats inside the bar, dark command bar, checks column, pill tabs, collapsing hero header, profile and schedule side by side | The wide settings rows (C4) used the screen best and kept the bar calm. |
| Look options: near-black, deep-indigo, slate, graphite, midnight-blue and light rails; blue, teal, violet, emerald, iris, periwinkle and deeper-indigo accents; DM Sans, Inter, IBM Plex Sans, Manrope; 32/36/38px density; 6/10/12px corners; flat, soft-only, lifted and tinted surfaces; cool-grey, neutral and white canvases | The chosen set in §3 was preferred. Note for later: teal and emerald need their 700 step for AA white text, and emerald clashes with the success badge. |

## 10. Findings to keep

- Monospace for times reads technical; tabular figures in the body face read calmer.
- The old `initialsOf("Dr. Ananya Rao")` gives "DR"; monograms must strip honorifics.
- The logo wordmark was tied to the panel-title tokens; give it its own.
- At 1024px, two-column detail layouts crush; switch layouts at `xl`, and let narrow timeline bars drop their label.
- The disabled indigo Save looked washed out; hence the quiet grey Save when idle (§2.7).

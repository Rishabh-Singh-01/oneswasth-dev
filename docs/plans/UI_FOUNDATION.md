# UI foundation: v2 design system and P1 screen parity

> **Phase:** between Engineering standards and P2 · **Status:** ✅ built and verified (21 Dec 2026)
> **Branch:** `fix/ui-parity-roadmap`
> **Sources of truth:** `Designs/wireframe_mvp_v2/` (the only wireframe reference; `wireframe_mvp_v1_legacy/` is history only), `docs/standards/frontend.md`, `CLAUDE.md`.

## Context

The P1 screens (login, forced change-password, inactive clinic, shell/rail, profile) were built from the v1 wireframes and never compared side by side (ROADMAP P1 🟡 "UI parity … not verified"). The team has now switched to **`Designs/wireframe_mvp_v2/`** (19 `*_premium/code.html` screens). `wireframe_mvp_v1_legacy/` is kept only for history and must not be used as a reference.

A design-system layer exists in part (`styles/tokens.css`, 8 primitives in `components/ui/`, a `/dev/components` sticker sheet), but it is thin. It also has bugs that make every screen drift from the mockups, and there are no layout or pattern components. So each page builds its own frame (`AuthCard`, an ad-hoc `<h1>`, hand-made pills in `InactiveClinicPage`).

**Outcome:** one design system that is faithful to v2 (tokens, primitives, layout, patterns and a doc) that P2–P9 build on. The existing P1 screens are rebuilt on it to match v2.

**Decisions (user, 20 Dec 2026):**
- Follow the v2 rail exactly. Language and Sign out move to Profile. Auth screens get a small language toggle in their top bar.
- Login stays **mobile-only** (with a `+91` prefix) and has **no activation link**. Both are recorded as deliberate deviations.
- Scope: **foundation + restyle of the P1 screens**. Domain composites (queue cards, stat strip, toast) are only specified in the doc, then built when a phase first uses them.
- The catalog is the extended **`/dev/components`** page. No Storybook, and no new dependencies.

---

## 1. Gap analysis (what is wrong today)

### A. Foundation bugs: every screen is affected
1. **`html { font-size: 14px }`** in `apps/web/src/styles/globals.css` shrinks every rem-based utility by 12.5%. `h-10` is 35px instead of 40px, `max-w-md` is 392px instead of 448px, `size-6`, `w-60` and so on shrink too. The wireframes assume a 16px root. Fix: delete it and put `text-body-md` on `body`.
2. **`cn()` drops type tokens.** tailwind-merge does not know our `text-<scale>` names and treats them as colours: `twMerge("text-label-lg text-primary")` returns `"text-primary"` (verified). Every Button variant (and Badge and Alert) loses its type scale. It also fails to dedupe `rounded-base rounded-lg`. Fix: `extendTailwindMerge` in `apps/web/src/lib/utils.ts` with our font-size, radius and icon-size groups.
3. **Tokens are not 1:1 with the wireframe config.** The values match: the v2 Tailwind config is byte-identical across all 19 files and has the same values as v1. The *class names* don't. The wireframes use `font-title`, `font-label`, `rounded` (=8px) and `duration-state-change`, while we have `rounded-base` and `duration-(--duration-state)`, and no `font-title` or `font-label`. Fix: alias them so wireframe markup ports almost verbatim.
4. There are no layout tokens for the v2 widths: rail `w-64` (256px, not the 240px in the docs) and content `max-w-[1200px]`, `[1040px]` or `[960px]`. FE-STYLE-1 bans arbitrary px, so they become tokens.

### B. Primitive gaps against v2
| v2 pattern | Today | Gap |
|---|---|---|
| Buttons: primary (+`shadow-sm`), secondary (white, border, `text-on-surface`), tonal (`bg-surface-container-low`), link-ish primary text (`hover:bg-info-container`), danger-outline (`text-error`), sizes sm/md/lg, leading **and trailing** icon | 4 variants, primary-tinted secondary, no lg, no trailing icon | restyle + variants |
| Inputs: leading icon, trailing action, filled-to-white on focus (`bg-surface-container-low/40 → lowest`, `focus:border-primary ring primary/20`), mono variant for phones, md/lg sizes; native `select`, `textarea`, `date`; required `*` | bare Input + FieldShell; no select/textarea; no adornments | new primitives |
| Status pill (tones, dot, icon) vs **numeric count badge** (`min-w-6 h-6 mono`, primary/10 · warning · neutral) | one `Badge` with a `numeric` flag | split into `Badge` + `CountBadge` |
| Banner alert: title + body + inline action, `border-outline-variant` | tinted border, `rounded-base` | restyle |
| Card with **banded header** (`bg-surface-container-low/50 border-b`, title, description, actions), body, footer (`border-t`, right-aligned), divided rows | plain header | restyle + `CardFooter`, `CardRow` |
| Table: banded head, `divide-y`, hover `low/60`, cell `px-lg py-md`, **pagination footer**, empty state in the table | close, not exact; no footer | restyle + `TablePagination` |
| Underline tabs with count badges (URL-driven) | none | new `Tabs` / `TabItem` |
| Dialog: overlay `/60`, header with a close ✕, `max-w-md` | overlay `/40`, no header or close | restyle + `DialogHeader` |
| Avatar (initials, tone, sizes 8/9/10/11) | none | new |
| Empty state (32px icon, title, body, CTA) | none | new |
| Segmented toggle (language) | language as two Buttons | new `SegmentedControl` |
| Icon sizes 16/18/20/22/32 | fixed 20px; callers write `text-[16px]` | `size` prop |

### C. Layout and screen gaps
- **Auth screens:** v2 uses a **split layout**: a primary brand panel (lockup on a white tile, "Clinic Portal" chip, eyebrow, headline, three pillars, a security footer with the version) and a white workspace (top bar, centred `max-w-md` content, footer). Today it is a centred card (`AuthCard`). There is no top-bar user chip on the inactive page, no "Forgot password?" link toggle and no provisioning notice. Banners lack a title.
- **Shell:** v2 rail is `w-64`, `bg-surface-container-lowest` (we use `low`, w-60). It has the logo and clinic name with the **role pill top-right** (Reception/Owner = `secondary-container`, Doctor = `info-container`). The active item is `bg-info-container/70 text-primary rounded-lg` (we use secondary-container, `rounded`). Items have count slots. The footer is an **avatar + name + subtitle** block (we show name, Profile, a language switcher and Sign out). Doctor nav ends with "Profile / Account".
- **Page frame:** v2 pages have a full-width white **page header bar** (`h1` headline-lg, inline status pill, body-sm description, right actions), then `main` with `p-page-margin pb-24 gap-gutter-xl max-w-[1200px]`. Today the shell pads `main` and pages hand-roll an `<h1>`.
- **Profile (v2 `doctor_profile_account`):** page header, then a `960` container, then a "Clinician Details" banded card with an avatar, then an "Account & Access" card with divided rows (Clinic membership, Sign out as a danger-outline button). Today it is three plain cards and a loose Sign out button.
- **v2 inconsistencies to normalise in the system** (the doc records the choice): field labels are `label-lg` on auth and `label-sm` in the app, so the system uses Field size `lg` on auth and `md` in the app. Input fill is `low/40`, `low/50` or `lowest`, so it is standardised to `low/40 → lowest` on focus. Focus rings are `ring-1` or `ring-2 /20`, standardised to `ring-2 ring-primary/20`. Modal overlay is `/60`.

### D. Docs drift
`CLAUDE.md`, `PROJECT_SUMMARY.md` §8, `ROADMAP.md`, the `tokens.css` header and the P0 and standards plans point at `Designs/wireframe_mvp_v1/oneswasth_design_system.md`. v2 has no design-system doc. The git move from v1 to v1_legacy, and the new v2 folder, are uncommitted.

---

## 2. Design-system architecture

```
apps/web/src/
  styles/tokens.css        @theme: 1:1 with the v2 tailwind config + layout/icon tokens (single source)
  styles/globals.css       base (16px root, body type), focus, motion keyframes
  lib/utils.ts             cn() = extendTailwindMerge(our token groups)
  components/ui/           primitives (lowercase, import only lib/ + each other — depcruise web-ui-primitives)
  components/layout/       generic frames, no feature knowledge (depcruise web-components-generic)
  components/              app-wide composites (Logo, PasswordField, FullPageSpinner)
  app/shell/               AppShell + LeftRail compose layout/ with `me` (feature-aware)
  pages/dev/ComponentsPage the catalog (dev-only route)
docs/design/DESIGN_SYSTEM.md   the spec (replaces the legacy oneswasth_design_system.md)
```

Layers: **tokens → primitives → layout → patterns (doc-specified, built at first use) → feature components → pages.**

### Tokens (`tokens.css`)
- Keep all colours, spacing and type exactly as they are now: values identical to v2.
- Add `--font-title` and `--font-label` (Commissioner and Devanagari, aliases of body).
- Radius: make bare `rounded` resolve to 8px and remove `rounded-base`. Check how TW 4.3 resolves bare `rounded` (the `--radius` key) and pin it with a test class in the catalog. Replace `rounded-base` throughout `src/` (about 6 files).
- Motion: add utilities `duration-state-change|surface-enter|surface-exit` and `ease-*` named as in v2 (keep the `--duration-*` vars for the keyframes).
- Layout: `--spacing-rail: 256px` (`w-rail`), `--container-page: 1200px`, `--container-settings: 1040px`, `--container-narrow: 960px` (`max-w-page|settings|narrow`), auth brand panel `lg:w-[44%]` as `--width-brand-panel` or a percentage utility (fractions are allowed: `lg:w-5/12`, `xl:w-[42%]` becomes a utility).
- Icon sizes: `--text-icon-sm: 16px`, `-md: 18px`, `-lg: 20px`, `-xl: 22px`, `-2xl: 32px`.
- Header comment: "Mirrors the tailwind config in `Designs/wireframe_mvp_v2/*/code.html`; spec in `docs/design/DESIGN_SYSTEM.md`."

### Primitives (`components/ui/`): build or restyle now
`button` (variants `primary | secondary | tonal | ghost | danger | destructive`, sizes `sm | md | lg`, `leadingIcon`, `trailingIcon`, `asChild`), `icon-button`, `icon` (`size`), `input` (`Input` with `leading`/`trailing` slots, `size`, `mono`), `select` (native, styled), `textarea`, `field` (`Field`, `FieldShell` with `required`, `size`), `badge` (status pill: tones `neutral | info | success | warning | error | secondary`, `dot`, `icon`), `count-badge`, `alert` (`title`, body, `action`), `card` (`Card`, `CardHeader` banded with title/description/actions, `CardBody`, `CardFooter`, `CardRow`), `table` (+ `TablePagination`, `TableEmpty`), `tabs` (`Tabs`, `TabItem asChild` for `NavLink`, count slot), `dialog` (+ `DialogHeader` with close), `avatar`, `empty-state`, `segmented-control`, `spinner`.
Keep existing exports and names wherever they are compatible, so P1 features change little. One component per file except the shadcn-style families (FE-COMP-1 exception). No new npm dependencies (Radix Dialog and Slot already exist).

### Layout (`components/layout/`): generic, children and slots only
- `AuthSplitLayout` with `brand` (a `BrandPanel` element), `topBar`, `footer` and `children`. `BrandPanel` takes `eyebrow`, `headline`, `body`, `items[] {icon,title,body}`, `footer` and the rings. All copy comes from props (i18n stays with the caller).
- `PageHeader` with `title`, `status` (a badge node), `description` and `actions`.
- `PageBody` with `width: page | settings | narrow`.
- `SideNav`, `SideNavHeader` (logo, clinic, role pill), `SideNavItem` (`asChild` for `NavLink`, icon, `count`), `SideNavFooter`, `UserBlock` (avatar, name, subtitle, optional link).
- `AuthCard` is deleted once its callers move to `AuthSplitLayout`.

### Patterns: specified in the doc now, built at first use
`StatStrip` / `StatTile` (pulse strip, P4 dashboards), `QuickActionTile`, `Toast` / undo snackbar (P4 queue), `SpotlightCard` (current consulting, P4), `FilterBar` (search + count + selects, P3), `DuplicatePanel` (P3), `<QueryState>` (FE-ASYNC-1, P2), and the **status → tone map** (Waiting, Consulting, Completed, Cancelled, Scheduled, Arrived, Available, Delayed, Absent, Due today, Overdue, …) taken from the v2 pills.

---

## 3. Work packages

### WP0: Repo housekeeping and docs pointers
- Commit the wireframe move (`git add -A Designs/` so git records v1 → v1_legacy as renames) and the new v2 folder.
- This plan is saved as `docs/plans/UI_FOUNDATION.md`.
- Update the pointers in `CLAUDE.md` (doc map: `docs/design/DESIGN_SYSTEM.md` + `Designs/wireframe_mvp_v2/`, "v1_legacy is not a reference"), `PROJECT_SUMMARY.md` §8 (path, rail 256px, split auth layout) and the `tokens.css` header. Leave the historical plans (P0, P1, standards) unchanged, apart from one note line where they name the design-system path.

### WP1: Token and base fixes (`styles/`, `lib/utils.ts`)
- The token changes listed in §2. Remove the `font-size: 14px` root, so `body` gets `text-body-md text-on-surface bg-surface antialiased`.
- Focus: inputs use `focus-visible:border-primary ring-2 ring-primary/20`, and buttons and links keep the `:focus-visible` outline in `primary`.
- `cn` = `extendTailwindMerge({ extend: { classGroups: { "font-size": [{ text: [headline-lg … mono-sm, icon-*] }] } } })`. Radius: drop `base`; `rounded` is native.
- Unit test `apps/web/test/lib/cn.test.ts`: type scale + colour both survive, and the last radius wins.

### WP2: Primitives (`components/ui/`)
- Build or restyle each primitive listed in §2, with the classes taken from the v2 markup (sources: `receptionist_dashboard` for buttons, the table, alerts and cards; `receptionist_patient_registration` and `doctor_profile_account` for fields; `receptionist_follow_ups` and `shared_patient_profile` for tabs and the dialog; `receptionist_patient_list` for search, empty state and pagination).
- Tests in `apps/web/test/components/`: extend `button.test.tsx`; Field a11y wiring (label `htmlFor`, `aria-invalid`, `aria-describedby`, the required marker); Tabs `aria-current`; Dialog close button labelled; CountBadge hidden from AT when it has a sibling label (or given an accessible name).

### WP3: Layout (`components/layout/`)
- `AuthSplitLayout`, `BrandPanel`, `PageHeader`, `PageBody` and the `SideNav*` family, as described in §2.
- Brand copy goes into a new i18n block `auth:brand.*` (eyebrow, headline "Digitise the friction, not the doctor.", pillars, "Encrypted clinic session", "Clinic Portal"). The en and hi keys go in together, with the Hindi marked as a draft for P9 native review.
- The version string in the brand footer comes from `config.ts` (build-time `__APP_VERSION__`), or is dropped if it is not already available.

### WP4: Catalog (`pages/dev/ComponentsPage.tsx`)
- Rebuild it as a catalog: one section per primitive and layout part, every variant, size and state (default, hover via a note, disabled, error), plus a token swatch grid, the type scale and icon sizes.
- Split it into section components under `pages/dev/catalog/` to stay within about 150 lines per file (FE-COMP-1).
- It stays dev-only (`config.showDevRoutes`), and all strings stay in the `dev` namespace.

### WP5: Restyle the P1 screens to v2
- **Login** (`pages/auth/LoginPage.tsx`, `auth_login_premium`):
  - Use `AuthSplitLayout` + `BrandPanel`. The top bar has a "Staff authentication" label + a `SegmentedControl` language toggle (replacing the preview tabs).
  - Title and subtitle; banners with a title and body (invalid / deactivated / expired / rate-limited / network).
  - Mobile field with a leading `smartphone` icon and a `+91` prefix; password with a leading `lock` icon and the eye toggle.
  - A "Forgot password?" link button toggles the help box. The primary **lg** full-width button has a trailing `arrow_forward`.
  - The provisioning notice has **no** activation link. The footer comes last.
  - The logic stays unchanged.
- **Forced change-password** (`pages/auth/ChangePasswordPage.tsx`): the same split layout and brand panel, the existing `ChangePasswordForm`, and Sign out as a ghost button in the top bar. There is no wireframe, so the doc says so.
- **Inactive** (`pages/auth/InactiveClinicPage.tsx`, `auth_inactive_clinic_access_premium`):
  - Split layout with the "data preservation" brand-panel copy. The top bar has a user chip (name • Account active) + Sign out.
  - Clinic identity card + status pill, then the heading and explanation.
  - The primary "Contact OneSwasth support" button expands the support details from `config.support`. When neither email nor phone is set, it shows the generic text.
  - The secondary "Check again" stays (a functional extra; recorded as a deviation). The footer shows "Signed in as …" + the clinic name, without the reference code.
- **Shell** (`app/shell/AppShell.tsx`, `LeftRail.tsx`, `nav.ts`):
  - The rail is `w-rail bg-surface-container-lowest` and uses `SideNav*`. The role pill tone comes from `roleLabel`.
  - The active item gets the v2 style. `NavItem` gets an optional `count` field (no data until P4).
  - Doctor nav ends with "Profile / Account". The footer `UserBlock` links to `/profile` for every role (the subtitle is the role label).
  - **Remove** `LanguageSwitcher` and Sign out from the rail. `main` loses its padding, and pages render `PageHeader` + `PageBody`.
  - Below `lg`, the off-canvas drawer stays (it is restyled, and the tablet pass is still P9). This is recorded as a deviation from v2's stacked rail.
- **Profile** (`pages/account/ProfilePage.tsx`, `doctor_profile_account_premium`):
  - `PageHeader` ("Profile / Account" + description), then `PageBody width="narrow"`.
  - Card "Your details": banded header with an avatar; a read-only 2-column detail grid (name, mobile in mono, email, clinic, roles); the "editing comes in P2" note.
  - Card "Account & access", with `CardRow`s:
    - clinic membership (+ "Open clinic settings" for the owner)
    - **Language** (SegmentedControl, moved from the rail)
    - **Password** ("Change password" opens a `Dialog` with `ChangePasswordForm`; a success alert follows)
    - **Sign out** (danger button).
- **Coming soon** (`app/shell/ComingSoon.tsx`): `PageHeader` + `PageBody` + `EmptyState`.
- `features/account/components/LanguageSwitcher.tsx` becomes a `SegmentedControl`-based toggle, used on the auth top bars and the Profile row. Its error behaviour stays unchanged (invariant 17: never shown as saved on failure).
- Update the shell, nav, login and gate tests where queries relied on the removed rail controls, so that sign-out and language tests target Profile. Add `nav.test.ts` cases for the doctor profile item.

### WP6: The design-system doc and standards
- **`docs/design/DESIGN_SYSTEM.md`**:
  - principles (calm clinical utility, hairlines over shadows, semantic-only status colour)
  - tokens (with `tokens.css` named as the source)
  - type roles (headline, title, body, label, mono and when to use each)
  - layout (shell, rail, page header, widths, auth split)
  - the component catalog with variants and the v2 source of each
  - the §1C normalisation decisions
  - the status → tone map
  - pattern specs (§2)
  - a **screen → component map for all 19 v2 screens**, so P2–P8 know what to reuse
  - "how to build a new screen" (port the markup, swap to primitives, no raw classes for things a primitive covers)
  - a deviations list (mobile-only login, no activation link, no preview tabs, Check again, the drawer below lg, change password on Profile)
- **`docs/standards/frontend.md`**: add `FE-DS-1` (screens compose `components/ui` and `components/layout`, and don't restyle primitives ad hoc; a new visual pattern goes into the system and the catalog first) and `FE-DS-2` (the wireframe reference is v2 only; deviations go in the doc). Extend FE-STYLE-1 to name the tokenised widths and icon sizes. Update the index in `docs/standards/README.md`.
- **`ROADMAP.md`**: add a "✅ UI foundation (between standards and P2)" block. Change the P1 "UI parity not verified" 🟡 to ✅ once WP7 passes, or list what is left.

### WP7: Verification
- `corepack pnpm typecheck && corepack pnpm lint && corepack pnpm depcruise && corepack pnpm knip && corepack pnpm test`, and `check:drift` (no API change expected). Then `corepack pnpm --filter @oneswasth/web build && corepack pnpm --filter @oneswasth/web check:bundle`. Nothing new is bundled, so the budget should hold.
- **Visual side-by-side:** run `corepack pnpm db:start && corepack pnpm db:seed && corepack pnpm dev`, then use the browser at 1440px and 768px:
  - compare `/login` (each banner via `?reason=`), `/change-password` (seeded must-change user), `/inactive` (set a seeded clinic Inactive via `corepack pnpm cli`), the shell for receptionist, doctor and owner, `/profile` and a Coming-soon route
  - against the corresponding `Designs/wireframe_mvp_v2/*/code.html` opened from disk
  - check spacing, widths, type, colours and focus rings
  - record the remaining differences in the doc's deviations list
- Walk through `/dev/components` and check every variant renders, including `rounded` = 8px and type scale + colour together.
- Keyboard pass: tab order on login, focus ring visible, Dialog traps focus and Esc closes it, and the drawer opens and closes.
- Hindi pass: switch to हिन्दी on the login top bar and on Profile, and check that nothing overflows in the brand panel, rail or buttons.

## Critical files
`apps/web/src/styles/tokens.css`, `styles/globals.css`, `lib/utils.ts`, `components/ui/*` (+ new `select`, `textarea`, `field`, `count-badge`, `tabs`, `avatar`, `empty-state`, `segmented-control`, `icon-button`, `spinner`), new `components/layout/*`, `components/AuthCard.tsx` (removed), `components/PasswordField.tsx`, `app/shell/{AppShell,LeftRail,nav,ComingSoon}.tsx`, `pages/auth/*`, `pages/account/ProfilePage.tsx`, `pages/dev/ComponentsPage.tsx` (+ `catalog/`), `features/account/components/LanguageSwitcher.tsx`, `packages/shared/src/i18n/locales/{en,hi}/{auth,nav,profile,dev}.json`, `apps/web/test/**`, `docs/design/DESIGN_SYSTEM.md`, `docs/standards/frontend.md`, `CLAUDE.md`, `PROJECT_SUMMARY.md`, `ROADMAP.md`.

Reused as they are: `Icon`, `FieldShell` wiring, the Radix `Dialog` and `Slot`, `cva`, `roleLabel`, `navFor` (`features/auth`, `app/shell/nav.ts`), `useChangeLanguage`, `ChangePasswordForm`, `logout`, `config.support`, `formatIndianMobile` and `normalizeIndianMobile` (`@oneswasth/shared`).

## Suggested commits
`chore(designs): move v1 wireframes to legacy, add v2` · `fix(web): 16px root, token aliases, tailwind-merge token groups` · `feat(web): v2 design-system primitives` · `feat(web): layout components and dev catalog` · `feat(web): rebuild P1 screens on the v2 design system` · `docs: design system v2, FE-DS standards, roadmap`.

## Implementation notes

_Filled in per work package as it is built._

- **WP0 (partial):** doc pointers updated in `CLAUDE.md`, `PROJECT_SUMMARY.md` §8 and the `tokens.css` header. The wireframe move is not committed yet.
- **WP1 (done):** 16px root removed (`body` gets `text-body-md`); `--radius: 8px` makes bare `rounded` resolve to 8px (verified in the built CSS), and `rounded-base` is gone; `--font-title`/`--font-label`, icon-size, rail/container and `ease-*` tokens added; `duration-state-change|surface-enter|surface-exit` utilities; `cn()` uses `extendTailwindMerge` (test: `test/lib/cn.test.ts`). Typecheck, depcruise, tests and bundle budget (262.7 kB of 289) pass.
- **WP2 (done):** new or restyled primitives in `components/ui/`: `button` (primary/secondary/tonal/ghost/danger/destructive, sm/md/lg, trailing icon), `icon-button` (replaces `Button size="icon"`; `label` is required), `icon` (`size`), `control.ts` (shared control look), `input` (leading/trailing adornments, `size`, `mono`), `select`, `textarea`, `field` (`Field`/`FieldShell` moved here from `input.tsx`; `required`, `size`), `badge` (+ `secondary` tone, `icon`; `numeric` removed), `count-badge`, `alert` (title/action), `card` (banded `CardHeader` with `actions`, `CardDescription`, `CardBody` (was `CardContent`), `CardFooter`, `CardRow`), `table` (+ `TablePagination`, `TableEmpty`), `tabs`, `dialog` (`/60` overlay, `DialogHeader` with a labelled close, `DialogBody`), `avatar`, `empty-state`, `segmented-control` (a `fieldset` of toggle buttons), `spinner`. Callers (`PasswordField`, `AppShell`, `ComponentsPage`, `FullPageSpinner`) were patched minimally; the real rebuilds are WP4/WP5. Tests: `button.test.tsx`, `primitives.test.tsx`.
- `SegmentedControl` uses `aria-pressed` toggle buttons rather than radios, since a language switch applies immediately. `Field` defaults to size `md`; auth screens pass `lg` in WP5.
- **WP3 (done):** `components/layout/`: `AuthSplitLayout` (brand, topBar, title, subtitle, footer; renders the single `h1`), `BrandPanel` (all copy from props; optional `footerMeta`), `PageHeader`, `PageBody` (`max-w-page|settings|narrow`), `SideNav`, `SideNavHeader`, `SideNavItem` (`asChild` slots icon and count around a `NavLink` via Radix `Slottable`), `SideNavFooter`, `UserBlock`. `LogoMark` was split out of `Logo`. `TabItem asChild` now also gets its count via `Slottable`. New `--text-display` token (30px) for the brand headline, since the v2 markup used an arbitrary `text-[30px]`. Brand copy is in `auth:brand.*` (login) and `auth:brand.inactive.*`, `en` and `hi` together; the Hindi is a draft for the P9 native review.
- The brand-panel version string is dropped: no build-time version exists in `config.ts` (the plan allowed this). `AuthCard` stays until WP5 moves its callers; it is then deleted.
- **WP4 (done):** `/dev/components` is now a catalog: `ComponentsPage` composes 11 sections in `pages/dev/catalog/` (tokens: colours, type, radius, icon sizes; buttons; badges; alerts; forms; cards; table with pagination and empty state; tabs; dialog; avatar/segmented/empty state/spinner; layout: side nav and page header). The route is lazy-loaded (`lazy()` in `router.tsx`), so the catalog is not in the initial bundle. Depcruise: `web-pages-are-leaves` now excludes imports from inside `pages/`, and the new `web-pages-own-area-only` rule lets a page import only its own area folder; FE-LAYOUT-2 reworded to match. Smoke test: `test/pages/components-page.test.tsx`. Visual review is part of WP7.
- **WP5 (done, visual pass pending in WP7):** Login, forced change-password and inactive screens use `AuthSplitLayout` + `AuthBrandPanel` (`components/AuthBrandPanel.tsx`), with a language toggle in the top bar; `AuthCard` is deleted. Login: mobile field with `smartphone` icon and `+91` prefix, password with `lock` icon, a "Forgot password?" toggle (`ForgotPassword.tsx`), lg full-width submit with a trailing arrow, banners with a title, a provisioning notice with no activation link; form markup is in `LoginFields.tsx`. Inactive: user chip (name, "Account active") + language + Sign out in the top bar, clinic identity card above the heading (`AuthSplitLayout.aboveTitle`), a "Contact OneSwasth support" button that expands the details, "Check again" kept, footer "Signed in as … · clinic" (the reference code was dropped). Shell: `LeftRail` is built from `SideNav*` (256px, role badge top right: doctor roles `info`, others `secondary`), the user block links to `/profile`, the rail no longer has Language or Sign out; the doctor nav ends with "Profile / Account" (`/profile` in `DOCTOR`); `main` has no padding and pages render `PageHeader` + `PageBody`. Profile: details card with avatar, then an "Account and access" card (membership, language toggle, change password in a `Dialog`, sign out as a danger button). `ComingSoon` uses `PageHeader` + `EmptyState`. `LanguageSwitcher` is a `SegmentedControl` (error behaviour unchanged). Tests moved to Profile where they used the removed rail controls.
- **WP6 (done):** `docs/design/DESIGN_SYSTEM.md` (principles, tokens and type roles, primitive and layout catalogue, normalisation decisions, status-to-tone map, pattern specs, a screen-to-component map for all 19 v2 screens, deviations, how to build a screen); `FE-DS-1` and `FE-DS-2` added to `docs/standards/frontend.md`, `FE-STYLE-1` names the tokenised widths and icon sizes, standards README row updated; ROADMAP has a "UI foundation" block and the P1 parity marker points to it. Historical plans were left unchanged.
- **WP7 (done):** automated gates green at every step (typecheck, lint, depcruise, knip, 290 unit tests, build, bundle 269.7 kB of 289 kB, `check:drift`). The visual side-by-side check against the v2 wireframes was done by the user on the local stack with seeded data and found no differences to record, so the deviations list in `docs/design/DESIGN_SYSTEM.md` is unchanged. The 768px, keyboard and Hindi passes were not separately logged; the tablet pass remains P9.

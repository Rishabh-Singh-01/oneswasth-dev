# Frontend (`FE-`)

`apps/web`: Vite + React SPA, TanStack Query, react-hook-form, Tailwind, i18next. Existing code follows this layout (`features/auth`, `features/account`).

## Folder layout

### FE-LAYOUT-1 · Features own their code  `[depcruise: web-feature-public-api, web-features-isolated, web-features-layering]`
**Rule.**
```
src/app/         router, providers, shell (composition root)
src/pages/<area>/<Name>Page.tsx   thin route shells: read params, compose features
src/features/<name>/
  index.ts       the public API (components, hooks, types other code may use)
  api.ts         TanStack Query hooks: use<Entity>(), useCreate<Entity>() …
  query-keys.ts  key factory: <entity>Keys.all / .list(filters) / .detail(id)
  components/    PascalCase.tsx, feature-private unless exported from index.ts
  use-*.ts       feature hooks
src/components/  app-wide composites with no feature knowledge (FullPageSpinner, Logo)
src/components/ui/   design-system primitives (shadcn, lowercase)
src/lib/         framework plumbing (api client, query client, utils)
```
Code outside `features/<x>/` imports only `features/<x>/index.ts` (tests under `apps/web/test` may unit-test internals). A feature imports another feature only through its `index.ts`, and only `auth` (cross-cutting) is allowed as a dependency for now.
**Why.** A feature can change inside without breaking others, and pages stay thin.
**Do / Don't.** `import { useMe } from "../features/auth"` / `from "../features/auth/use-me"`.
**Exceptions.** none.

### FE-LAYOUT-2 · Layering  `[depcruise: web-lib-is-leaf, web-ui-primitives, web-pages-are-leaves, web-components-generic]`
**Rule.** `lib/` imports only `lib/` and `shared`. `components/ui/` imports only `lib/`. `components/` (non-ui) never imports `features/`. Only `app/router.tsx` imports `pages/`, and a page never imports another area's page (it may split itself into files inside its own `pages/<area>/` folder, e.g. `pages/dev/catalog/`). Features never import `pages/` or `app/`. Read `import.meta.env` only in `src/config.ts`.
**Why.** Dependencies point inward, so there are no cycles and primitives stay reusable.
**Do / Don't.** Shared pieces go to a feature or `components/`, never a page.
**Exceptions.** none.

### FE-FILE-1 · File names  `[biome: style/useFilenamingConvention]`
**Rule.** PascalCase for component `.tsx` files, kebab-case for all others (`use-me.ts`, `query-keys.ts`). `components/ui/*` stays lowercase.
**Why.** See GEN-MOD-4.
**Do / Don't.** `PatientList.tsx`, `use-patients.ts`.
**Exceptions.** none.

## Components

### FE-COMP-1 · Small named function components  `[biome: style/noDefaultExport]`
**Rule.** Function components with named exports, one exported component per file, props type named `<Name>Props`. Guidance: ≤ 150 lines; extract subcomponents, not render helpers. Prefer composition (children, slots) over boolean prop switches.
**Why.** Small components are testable and reviewable.
**Do / Don't.** `<Card><CardHeader/></Card>` / `<Card showHeader isCompact withFooter />`.
**Exceptions.** shadcn primitives export several related parts from one file.

### FE-COMP-2 · No logic or fetching in JSX  `[review]`
**Rule.** No business logic or data fetching inline in JSX. Compute values above the return or in a hook.
**Why.** Markup is read far more than it is changed.
**Do / Don't.** `const isOverdue = …;` then `{isOverdue && …}` / a 6-line expression inside the attribute.
**Exceptions.** none.

## State and effects

### FE-STATE-1 · Where state lives  `[review]`
**Rule.** Server state lives only in TanStack Query. Filters, tabs and pagination go in the URL (search params). Everything else is local `useState`. React context only for cross-cutting concerns (auth, i18n). No global store library. Derived values are computed during render, never mirrored into state.
**Why.** One source of truth per kind of state.
**Do / Don't.** `const isEmpty = items.length === 0` / `useEffect(() => setIsEmpty(…))`.
**Exceptions.** Search text that can hold a patient's name or mobile stays in `useState`, never in the URL (SEC-PHI-1).

### FE-EFFECT-1 · Effects sync with the outside world  `[biome: correctness/useExhaustiveDependencies]`
**Rule.** `useEffect` only to sync with something outside React (timers, subscriptions, the DOM). Never use it to fetch data, derive state or respond to an event.
**Why.** Effect chains cause loops, flicker and stale data.
**Do / Don't.** Fetch with a query hook; handle a click in the click handler.
**Exceptions.** The idle-timeout timer and route-change drawer close are the existing examples.

## Data access

### FE-DATA-1 · Hooks wrap the API client  `[review]`
**Rule.** Components never call `api` directly. A feature's `api.ts` hooks call `unwrap` / `expectNoContent` from `lib/api/client.ts`. Query keys come only from the feature's key factory. Mutations invalidate or update the cache inside the hook, not in the component. Optimistic updates only where a plan asks for them (the queue, P4).
**Why.** One place knows the URL, the key and the invalidation.
**Do / Don't.** `const { data } = usePatients(filters)` / `api.GET("/v1/patients")` in a component.
**Exceptions.** none.

## Forms

### FE-FORM-1 · One source of validation  `[review]`
**Rule.** react-hook-form with a Zod resolver built from the **shared request schema**. A form that edits one record uses `useRequestForm` (`lib/form.ts`), which validates, sends the **parsed** request and feeds `SaveActions`; `EditFormLayout` lays it out. A form in a dialog that sends one command uses `DialogForm`. Text limits (`maxLength`) come from `limits.ts` in `packages/shared`. A create form generates its UUIDv7 once per form instance, so a retry is idempotent. `validation_failed` maps to field errors, other problems to the form alert. The submit button is disabled while the request is pending.
**Why.** The client and the server cannot disagree about what is valid, and double submits do not create duplicates.
**Do / Don't.** `zodResolver(CreatePatientRequest)` / a second hand-written schema.
**Exceptions.** none.

## Errors and async UI

### FE-ASYNC-1 · Every query view has three states  `[review]`
**Rule.** Handle loading, empty and error explicitly. `<QueryState>` does it; `keepData` keeps what is loaded on screen when reading it again fails. Pipeline problems (401, 403, 503) are routed globally by `routeProblem`; a feature handles only its own codes. Each route has an error boundary.
**Why.** Blank screens in a clinic hide failures.
**Do / Don't.** `<QueryState query={q}>{rows => …}</QueryState>` / `data?.map(…)` with nothing else.
**Exceptions.** none.

## Styling

### FE-STYLE-1 · Tokens, `cva`, `cn`  `[review]`
**Rule.** Tailwind with the tokens from `src/styles/tokens.css`. No raw hex values, no pixel arbitrary values (`[13px]`), no inline `style`. Widths and icon sizes are tokens too: `w-rail`, `max-w-auth`, `text-icon-sm…2xl`, `text-display`. Dark areas use `plane-dark`, never a dark copy of a component. Variants through `cva`; class merging through `cn()` (`lib/utils.ts`). Primitives come from `components/ui/`.
**Why.** The design system changes in one place.
**Do / Don't.** `className="bg-primary text-sm"` / `className="bg-[#1a73e8] text-[13px]"`.
**Exceptions.** Values computed at runtime (a progress width, a position on the schedule timeline) may use inline `style`.

### FE-DS-1 · Screens compose the design system  `[review]`
**Rule.** Pages and feature components build from `components/ui/` and `components/layout/` (`CommandBar` + `PageBody`, `SettingsPanel`, `Card`, `Field`, `Badge` …) and do not restyle a primitive with ad-hoc classes. A visual pattern needed twice is added to the system and to the `/dev/components` catalog first, then used. Spec: `docs/design/DESIGN_SYSTEM.md`.
**Why.** One visual language, changed in one place, and every screen matches the wireframes by construction.
**Do / Don't.** `<Badge variant="warning" dot>` / a hand-written pill `<span className="rounded-full bg-warning-container …">`.
**Exceptions.** One-off layout classes (grid, gap, width) on a wrapper are fine; a status, a button or a card look is not a layout class.

### FE-DS-2 · The wireframe reference is v3 Midnight  `[review]`
**Rule.** `Designs/wireframe_mvp_v3_midnight/` is the only wireframe reference; the `*_legacy/` folders are history. A deliberate difference from v3 is recorded in the deviations list of `docs/design/DESIGN_SYSTEM.md` in the same PR.
**Why.** An undocumented difference looks like a bug at the next review.
**Do / Don't.** Add a row to the deviations table / quietly ship a different layout.
**Exceptions.** none.

### FE-DS-3 · Icons come from `ICONS`  `[tsc]` `[test: icons.test.ts]`
**Rule.** An icon is an `IconName`. To add or remove one, change `components/ui/icon-names.ts`, run `corepack pnpm --filter @oneswasth/web icons:update` (needs the internet) and commit the new font with it. Type icon props `IconName`, never `string`.
**Why.** The font holds only these icons; any other name would show as text.
**Do / Don't.** `icon: IconName` / `icon: string`.
**Exceptions.** none.

## i18n

### FE-I18N-1 · No hard-coded strings  `[biome: style/noJsxLiterals]`
**Rule.** Every user-facing string is an i18n key. Both `en` and `hi` change together. One namespace per feature (`patients:list.empty`); keys are camelCase nested by screen or section. Interpolation and plurals use i18next, never string concatenation.
**Why.** The UI ships in two languages.
**Do / Don't.** `t("patients:list.empty")` / `"No patients"`.
**Exceptions.** none.

### FE-I18N-2 · Languages stay in step  `[test: packages/shared/test/shared.test.ts]`
**Rule.** Translation resources live in `packages/shared/src/i18n/locales`; the test "en and hi have identical key sets per namespace" fails when they differ.
**Why.** A missing Hindi key shows a raw key to a clinic.
**Do / Don't.** Add both in the same commit. (The "one namespace per feature" layout is applied when the first feature namespace is added; check the existing `locales` structure first.)
**Exceptions.** none.

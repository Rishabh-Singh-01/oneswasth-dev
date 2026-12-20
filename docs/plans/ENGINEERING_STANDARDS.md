# OneSwasth — engineering standards plan (coding, clean code, semantics)

> **Phase:** between P1 hardening and P2 · **Estimate:** 5–6 dev-days · **Status:** ⬜ planned (20 Dec 2026)
> **Branch:** `chore/engineering-standards`, cut from `main`. This plan is its first commit, saved as `docs/plans/ENGINEERING_STANDARDS.md`.
> **Sources of truth:** `CLAUDE.md` (hard rules), `ARCHITECTURE_DECISIONS.md` (ADR), `PROJECT_SUMMARY.md` §4 (frozen invariants), `Designs/wireframe_mvp_v1/oneswasth_design_system.md`.

## Context

P0 and P1 built the platform: tenancy, auth, audit and the guardrails. Product work (P2 clinic setup → P9) starts next, and from here most of the code will be feature code written over many sessions, often by Claude. Today the rules are spread across CLAUDE.md, the ADR and lint config, or exist only as habits in the code. Some are inconsistent: web file names are mixed, commit style changed partway through, and pagination is offset in the ADR and `shared/pagination.ts` but cursor by the new decision. Nothing yet says what *good* code looks like here: naming, function shape, layer responsibilities, error flow, test style.

**Outcome:** one versioned set of standards (`docs/standards/`). It covers coding conventions, clean-code and maintainability rules, and API, FE and BE semantics. Each rule has an ID, a rationale, a good and a bad example, and an enforcement tag. Every rule a tool can check is checked (Biome, depcruise, unit tests, CI). The existing code is brought into line, including the move to `features/` on the web, so P2 starts from a real example of each pattern.

## 0. Ground rules

- **Branch `chore/engineering-standards`** from `main`. One commit per work package (WP), each with a Conventional Commit title (`docs(standards): …`, `chore(lint): …`, `refactor(web): …`). The user is the sole author: no Claude co-author trailers (user preference, which overrides the default). Ask before pushing or opening the PR.
- **No global installs.** Everything runs through `corepack pnpm`. A new dev dependency (MSW) is declared in the package that imports it; a version used by more than one package goes in the `catalog:`.
- **Behaviour-preserving.** The only contract change is pagination (WP4: the shared schemas and ADR §8). No route uses them yet, so `openapi.json` and `schema.d.ts` must be **byte-identical** at the end of every WP. Any diff means an accidental change: stop and explain it.
- **No schema change:** `corepack pnpm db:generate` produces no migration at any point.
- **No speculative helpers.** knip fails on unused exports, so a domain helper (money, phone display, clinic-date formatting, cursor encoding in the API) is *specified* in the standards now and *built* in the phase that first uses it. The standards name the file it will live in.
- Every WP ends green on `lint`, `typecheck`, `depcruise`, `knip`, `test` and `check:drift`. Run `test:int` after WP2 and WP3.
- If an item turns out larger than described, write it under *Implementation notes*, skip it and move on.

## 1. Decisions taken (20 Dec 2026, with the user)

| Topic | Decision |
|---|---|
| Enforcement | Tooling wherever possible; every other rule is tagged `[review]` |
| Where the docs live | `docs/standards/` folder: an index plus one file per area |
| Web file names | PascalCase for component `.tsx`; kebab-case for all other files (hooks: `use-me.ts`); `components/ui/*` (shadcn primitives) stays lowercase |
| Git | Conventional Commits for PR titles + squash merge; branches `feat/ fix/ chore/ docs/ refactor/ test/` |
| List endpoints | Cursor (keyset) pagination: `?cursor=&limit=` → `{ items, nextCursor? }` |
| Web layout | `src/features/<name>/`; pages are thin route shells; features use each other only through their `index.ts`. **Existing code migrates now** (WP3) |
| Absent fields | Omitted in responses. In PATCH bodies an omitted field means unchanged and `null` means clear |
| FE tests | MSW with typed handlers. Playwright E2E stays deferred (ADR §11: start of P4) |
| Extra scope | Performance budgets, security coding rules, domain formatting. Accessibility: not now (parked in the README's "future" list) |

## 2. Baseline (WP0: record before touching anything)

Record in *Implementation notes*:
- Results of `lint | typecheck | depcruise | knip | test | check:drift`: test count per project, depcruise module count.
- `test:int` count.
- `corepack pnpm --filter @oneswasth/web build`: JS and CSS sizes, raw and gzip, per chunk. This seeds the bundle budget in WP6.
- `shasum -a 256 apps/api/openapi.json apps/web/src/lib/api/schema.d.ts`.
- The count of findings Biome reports with the WP2 rules switched on, by rule. This sizes WP2.

---

## WP1 — The standards documents (`docs/standards/`)

**Rule format** (every file uses it):

```md
### BE-SVC-3 · One service function per use case  `[review]`
**Rule.** …one or two sentences, imperative.
**Why.** …the maintenance cost it prevents.
**Do / Don't.** short TS snippets from this codebase's style.
**Exceptions.** …or "none".
```

The ID is `<AREA>-<TOPIC>-<n>`. An ID is never reused; a retired rule is struck through, not deleted. The enforcement tags are `[biome]`, `[tsc]`, `[depcruise]`, `[test]`, `[ci]` and `[review]`. Where a tool enforces the rule, the tag names the exact rule or test.

### Files and contents

**`README.md` — index and process**
- What the standards are for; precedence (frozen invariants > ADR > standards > local style); how to cite a rule (`BE-API-4`) in reviews and in commits.
- **Exception process:** an inline `// standards-exception: <ID> — <reason>`, or a Biome `// biome-ignore lint/<rule>: <ID> — <reason>`. An exception without a reason fails review.
- **Changing a rule:** a PR to `docs/standards/` with its rationale, plus the tooling change in the same PR.
- **Future list:** accessibility baseline, Sentry, Playwright conventions (P4).

**`general.md` — clean code and maintainability (GEN-\*), for both FE and BE.** This is the core of the "good code" ask:
- **Naming:**
  - Names say what a thing is for, in the domain vocabulary of PROJECT_SUMMARY (patient, visit, queue day, clinic date). Don't invent synonyms.
  - No abbreviations except `id`, `url`, `ctx`, `tx`, `db`, `i18n`.
  - Booleans start with `is`, `has`, `can` or `should`.
  - Units go in the name: `timeoutMs`, `amountPaise`, `durationMin`.
  - Collections are plural; `byId` for maps.
  - Functions are verbs, values are nouns.
- **Functions:**
  - A function does one thing at one level of abstraction.
  - Guidance: ≤ 40 lines, at most 3 positional parameters (otherwise one object parameter), no boolean flag parameters (split the function or use an options object with a named field).
  - Use early returns and guard clauses, with nesting of 3 levels or less.
  - Keep commands and queries separate: a function either changes state or returns data. Exception: a create that returns the created row.
  - Prefer pure functions; push I/O to the edges (route → service → repo).
- **Types:**
  - Make illegal states unrepresentable: discriminated unions over optional-field soups.
  - Use `readonly` on inputs.
  - Exhaustive `switch` on unions, checked with `x satisfies never` in the default branch.
  - No `as` casts and no `!` non-null assertions outside boundary code (parsing, tests), and each one needs a comment saying why.
  - Infer types from Zod; never hand-write a type twice.
- **Errors:**
  - Fail fast and never swallow. `catch` only to translate (into an `AppError` or `ApiError`), retry, or clean up.
  - Never use `catch {}` without a comment.
  - No errors as control flow for expected outcomes: return `undefined` or a result union instead.
- **Constants:**
  - No magic numbers or strings. Name them in a constant beside their owner, or in shared `domain/` when both apps use them.
  - Enums come from shared `domain/` as `as const` arrays plus a Zod enum (the existing pattern in `packages/shared/src/domain/status.ts`).
- **Duplication and abstraction:**
  - Extract on the third repetition, not the second.
  - Prefer a little duplication to the wrong abstraction.
  - YAGNI: build no options, hooks or extension points without a current caller (knip backs this up).
- **Modules:**
  - High cohesion, a small public surface (`index.ts` exports only what other modules use), and dependencies pointing inward. Guidance: ≤ 300 lines per file; split by responsibility, not by line count.
  - Named exports only, no default exports.
  - Imports through the module `index`, never deep.
- **Comments:**
  - Explain why, never what.
  - JSDoc on every exported function or type whose name doesn't say it all; keep the existing one-line JSDoc style.
  - No commented-out code.
  - Every `TODO(#issue)` links an issue.
- **State and mutation:**
  - Prefer `const`; don't mutate arguments; return new objects.
  - Mutation is fine inside a function on locals it owns.
- **Consistency:**
  - Follow the existing pattern even if you would write it differently; changing a pattern is a standards PR.
  - Boy-scout rule only inside files the change already touches.
  - Refactors go in their own commit, separate from behaviour changes.
- **Dead code:** delete it; git keeps the history. knip enforces this.

**`backend.md` (BE-\*)**
- **Layer responsibilities** (the module template in CLAUDE.md, made precise):
  - **routes:** HTTP only. They declare `config.access`, `guardedSchema`, call one service function and return its result. No DB access, no business rules, no `try/catch`.
  - **service:** one exported function per use case, named with a domain verb (`registerPatient`, `markConsulting`; not `updateVisit2`). It owns the transaction (`withClinicTx`), the domain rules, the `recordAudit` call and the mapping to the response (`to<Entity>Response`). The signature is `(ctx, input, deps?)`; external clients are injected through the plugin factory, as `accountRoutes(deps)` does in `apps/api/src/modules/account/account.routes.ts`.
  - **repo:** Drizzle queries only. Each takes `tx` first and filters `clinic_id` explicitly. It returns rows or `undefined` and never throws `AppError`. No cross-module repo imports.
- **Function verbs:**
  - `get*` throws `not_found`, and only in the service.
  - `find*` returns `T | undefined`; `list*` returns a page.
  - `create*`, `update*`, then domain verbs for transitions.
  - Repo functions mirror SQL: `insert*`, `select*`, `update*`.
- **Transactions:**
  - One `withClinicTx` per use case, kept short.
  - **No network calls inside a transaction** (GoTrue, WhatsApp, storage). Do them before or after, or through the worker or outbox (ADR §6).
  - The `FOR UPDATE` order is documented per aggregate (the queue: `doctor_queue_days` first).
- **Database conventions:**
  - Tables are plural snake_case with `id uuid` (UUIDv7, client-sent on creates), `clinic_id`, `created_at`, `updated_at` and `version int` where they are edited concurrently.
  - Constraint names: `<table>_<cols>_idx`, `_key` (unique), `_fkey`, `_check`.
  - Composite FKs on `(clinic_id, id)`.
  - Follow the existing tables in `apps/api/src/db/schema/platform.ts`.
- **Migrations** (`apps/api/db/migrations/`):
  - Generated by `db:generate` with a descriptive name (`0005_clinic_settings.sql`), one concern each, forward-only.
  - Never edit a migration once it is merged.
  - A data backfill goes in its own migration.
  - RLS and grants live with the table that needs them.
- **Queries:**
  - Select explicit columns for responses, so a new column never leaks.
  - Every list has a `limit`; no N+1 (batch with `inArray`).
  - Every filter column on a list endpoint has an index, named in the PR.
- **Errors:**
  - Only `new AppError(code, { detail })`.
  - Postgres unique and foreign-key violations are mapped to problem codes in one helper, `apps/api/src/lib/db-errors.ts`, created with its first use (P2/P3), never ad hoc.
  - `detail` is English, for developers, with no PHI.
- **Logging:**
  - Use `req.log` or the module logger only (`apps/api/src/lib/logger.ts`); structured `{ event: "visit.marked_consulting", visitId }`.
  - Levels: `error` needs action, `warn` means degraded or retried, `info` marks lifecycle events, `debug` is local only.
  - No bodies and no PHI (ADR §12).
- **Audit:** action names are `entity.past_tense_verb` (`patient.created`, `visit.marked_consulting`). `before` and `after` hold the changed fields only (`audit.diff.ts`).
- **Config:** env vars are read only through `apps/api/src/config/`. Never read `process.env` elsewhere; enforced in WP2 if Biome's `noProcessEnv` or `noRestrictedGlobals` can express it.
- **Worker jobs:** idempotent handlers keyed by a job id; retries are safe; no PHI in job payloads beyond IDs.

**`api-design.md` (API-\*), the HTTP contract semantics** (extends ADR §8):
- **Resources:**
  - Plural kebab-case nouns: `/v1/patients/{patientId}`, `/v1/queue-days/{queueDayId}/entries`.
  - Nest at most one level, and only for ownership.
  - Path parameters are `<entity>Id`.
- **Methods:**
  - `GET` reads.
  - `POST` creates, with a client-sent UUIDv7 `id` in the body. It returns 201, and a replay returns 200 with the existing row (`ON CONFLICT DO NOTHING`, then re-select).
  - `PATCH` makes a partial update with `expectedVersion`.
  - **State transitions are command sub-resources:** `POST /v1/visits/{visitId}/start-consulting`, with an `invalid_transition` or `stale_version` 409.
  - No `PUT`; no `DELETE` (soft state changes through commands: `…/archive`).
- **Status codes table:** 200, 201, 204 (no body), 400 `validation_failed`, 401, 403, 404 (a foreign clinic's ID is a 404 too), 409, 422 `weak_password`-style semantic failures, 429, 503. Every code comes from the `PROBLEMS` catalog.
- **Lists:**
  - `?cursor=&limit=` (default 50, max 100) → `{ items, nextCursor? }` (omitted on the last page).
  - The cursor is an opaque base64url encoding of the sort key plus `id` (UUIDv7 sorts by time).
  - Each endpoint has one fixed, documented sort; no client-chosen sort in the MVP.
  - Filters are explicit named query parameters, validated by Zod.
  - No `total` unless a screen needs it; then a separate `…/count` endpoint.
- **Contract naming** (`packages/shared/src/api/<module>.ts`): `<Entity>`, `Create<Entity>Request`, `Update<Entity>Request`, `<Entity>ListQuery`, `<Entity>ListResponse`, `<Command>Request`. One name for a schema and its type (CLAUDE.md).
- **Field rules:**
  - Absent fields are omitted (`.optional()`); never `""` for absent.
  - In PATCH, `.nullable().optional()` where a field can be cleared.
  - Strings are trimmed in the schema; enums come from shared `domain/`.
  - Request bodies are `z.strictObject` so typos fail as `validation_failed`.
  - Timestamps are ISO 8601 UTC, plus `clinicDate` (ADR §8).
- **Evolution:** inside `/v1` changes are additive only. Removing or renaming a field needs an ADR entry. `check:drift` is the tripwire.
- **PHI:** never in a path or a query string. Search by name or mobile uses `POST …/search` with a body (see SEC).

**`frontend.md` (FE-\*)**
- **Folder layout** (built in WP3):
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
- **Components:**
  - Function components with named exports, one exported component per file, and a props type named `<Name>Props`.
  - Guidance: ≤ 150 lines; extract subcomponents, not render helpers.
  - Composition (children, slots) over boolean prop switches.
  - No business logic or data fetching inline in JSX.
- **State:**
  - Server state lives only in TanStack Query.
  - Filters, tabs and pagination go in the URL (search params).
  - Everything else is local `useState`.
  - React context only for cross-cutting concerns (auth, i18n).
  - No global store library.
  - Derived values are computed during render, never mirrored into state.
- **Effects:** `useEffect` only to sync with something outside React (timers, subscriptions, the DOM). Never use it to fetch data, derive state or respond to events.
- **Data access:**
  - Components never call `api` directly. Feature `api.ts` hooks call `unwrap` / `expectNoContent` from `apps/web/src/lib/api/client.ts`.
  - Query keys only come from the feature's key factory.
  - Mutations invalidate or update the cache in the hook, not in the component.
  - Optimistic updates only where a plan asks for them (the queue in P4).
- **Forms:**
  - react-hook-form plus a Zod resolver built from the **shared request schema** (one source of validation).
  - A create form generates its UUIDv7 once per form instance, so a retry is idempotent.
  - `validation_failed` maps to field errors, other problems to the form alert.
  - The submit button is disabled while the request is pending.
- **Errors and async UI:**
  - Every query view handles loading, empty and error states explicitly; a shared `<QueryState>` is built with its first use in P2.
  - Pipeline problems are routed globally by `routeProblem` (`apps/web/src/features/auth/handle-problem.ts` after WP3). Features handle only their own codes.
  - An error boundary per route.
- **Styling:**
  - Tailwind with the design tokens from `apps/web/src/styles/tokens.css` only. No raw hex or pixel arbitrary values (`[13px]`), no inline `style`.
  - Variants through `cva`; class merging through `cn()` (`apps/web/src/lib/utils.ts`).
  - Primitives come from `components/ui/`.
- **i18n:**
  - One namespace per feature (`patients:list.empty`). Keys are camelCase nested by screen or section.
  - Interpolation and plurals use i18next, never string concatenation.
  - `en` and `hi` change together (`apps/web/test/i18n.test.tsx` keeps them in step).
  - `noJsxLiterals` already enforces no hard-coded strings.
- **Config:** `import.meta.env` is read only in `src/config.ts` (existing rule).

**`testing.md` (TEST-\*)**
- **What goes where:**
  - **Unit:** pure logic, such as state machines, cursor encode and decode, formatters, `routeProblem`.
  - **Integration:** every route against real Postgres with RLS, including a cross-tenant fixture and a role-matrix row (existing harnesses).
  - **Web:** behaviour through the DOM.
  - **E2E:** deferred to P4.
- **Required with a change:**
  - Every new route: an integration happy path plus its problem paths.
  - Every domain rule: a unit or integration test.
  - Every bug fix: a regression test that fails before the fix.
- **Style:**
  - `describe("<unit>")`, then `it("<does X> when <Y>")`.
  - Arrange, act, assert; one behaviour per test.
  - No shared mutable state between tests.
  - Deterministic time (`vi.useFakeTimers` or an injected clock) and deterministic IDs.
  - Snapshots only for generated contracts.
- **Fixtures:**
  - API: `useApiSuite` / `useDb` and `helpers/fixtures.ts` (existing). Build data with factory functions, not copy-pasted literals.
  - Web: `apps/web/test/render.tsx`.
- **Web tests:**
  - Testing Library queries by role, label or text (no `data-testid` unless nothing else works); `user-event` for interaction.
  - The **API is mocked with MSW** using typed handlers (WP5). `onUnhandledRequest: "error"`.
  - Don't mock modules you own except `lib/supabase` (the auth SDK boundary).
- **Flakiness:** a flaky test is a bug. Fix it or quarantine it with an issue within the same PR; never retry it in CI.

**`security.md` (SEC-\*)**, beyond the CLAUDE.md tenancy rules:
- Parse every external input with Zod at the edge: route schemas, worker payloads, webhook bodies, `localStorage` reads.
- No PHI in URLs, query strings, logs, realtime payloads, analytics, error `detail` or i18n interpolation that is logged.
- No `dangerouslySetInnerHTML` [biome]; no `eval` or `new Function`; links to user-provided URLs get `rel="noopener noreferrer"`.
- Authorization is decided only in the backend pipeline. Role checks in the UI are for display only and are never trusted.
- Secrets are read only through the config modules. Never log the config object. The Supabase secret key stays CLI-only.
- Browser storage holds no PHI. Logout clears the query cache and storage (existing). The service worker never caches the API (existing).
- New dependency policy: a reason in the PR description, actively maintained, licence MIT/Apache/BSD/ISC, no install scripts unless reviewed. `pnpm audit` in CI (existing); third-party GitHub Actions pinned by SHA (existing).
- File uploads (P7): type and size checked on the server, never served from the API origin (ADR §7).
- Rate limit every unauthenticated or expensive route (the existing `@fastify/rate-limit` pattern on `/me/password`).

**`performance.md` (PERF-\*)**
- **Web:**
  - Initial JS gzip budget = the WP0 baseline + 10% headroom, capped at 200 KB, **checked in CI** (WP6).
  - Every page except login and the shell is a lazy route chunk.
  - Lists over 100 rows are virtualized or paginated.
  - `memo`, `useMemo` and `useCallback` only with a measured reason.
  - Images are sized and lazy-loaded.
  - Target device: a low-end Android tablet on 4G.
- **API targets:** p95 ≤ 300 ms on reads and ≤ 500 ms on writes on staging data volume. `[review]` until monitoring lands.
- **API rules:**
  - No N+1; lists are bounded by `limit`.
  - An index for each list filter or sort, with `EXPLAIN` output in the PR for every new list query.
  - Avoid `SELECT *` into responses.
  - Use the keyset pagination predicate `(sort_key, id) < ($1, $2)`, not `OFFSET`.
- **Realtime (P4):** payloads carry IDs and versions only; the client refetches.

**`domain.md` (DOM-\*), formatting and domain values.** Each helper is built with its first use, in the file named here:
- **Money:**
  - Integer **paise** (`amountPaise`, `int`/`bigint` in the DB); no floats anywhere.
  - Display through `formatMoney` in `packages/shared/src/domain/money.ts` (`Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })`).
- **Phone:**
  - Stored and sent as E.164 (`mobileE164`). Input is normalized with the existing `packages/shared/src/auth/mobile.ts` (to move to `domain/phone.ts` when a second use appears).
  - Displayed as `+91 98765 43210`.
- **Names:**
  - One `fullName` field; trimmed, whitespace collapsed, case preserved.
  - No first/last split in the MVP.
  - Search is case- and diacritic-insensitive on the server.
- **Dates and times:**
  - Instants are `timestamptz` / ISO UTC. Calendar days are `clinicDate` (`YYYY-MM-DD`) from the server (ADR §8).
  - Display always uses the **clinic's timezone** (`clinic.timezone` from `/v1/me`), through `formatClinicDate` / `formatClinicTime` in `apps/web/src/lib/format.ts`: `20 Dec 2026`, `3:45 pm`, with the locale from i18n.
  - Never `toLocaleString()` or raw `new Date()` arithmetic in components. Biome `noRestrictedGlobals` is evaluated in WP2; otherwise `[review]`.
- **Numbers and language:**
  - Western Arabic digits in both `en` and `hi`.
  - Hindi UI strings in Devanagari.
  - Patient-entered data is stored exactly as typed; no transliteration in the MVP.
- **IDs:** UUIDv7 from `packages/shared/src/ids.ts`. Never show a UUID to users; human-facing codes (clinic `code`) are separate fields.
- **Statuses:** state machines are defined once in shared `domain/`, with transition tables used by both the API and the UI (enabling buttons).

**`git-workflow.md` (GIT-\*)**
- **Branches:** `<type>/<scope>-<short-desc>` (`feat/p2-clinic-settings`); type is one of `feat|fix|chore|docs|refactor|test`.
- **PR titles** use Conventional Commits:
  - Types: `feat fix refactor perf test docs chore ci build deps`.
  - Scopes: `api web shared db ci docs deps` or a module name (`patients`, `queue`).
  - `!` for breaking changes.
  - **Checked in CI** (WP6).
- **Squash merge only** (a GitHub setting: a user step). The PR title becomes the commit on `main`, and the commits inside the PR are free-form but meaningful.
- **PR size:** one concern per PR; aim for ≤ 400 changed lines excluding generated files and migrations. Each phase is split into WPs along these lines.
- **PR description:**
  - Uses the template (WP6): what and why, the standards IDs touched, screenshots for UI, migration and env notes, and the DoD checklist.
  - No Claude co-author trailers (user preference).
- **Docs as code:** when to write an ADR entry (a new cross-cutting decision, or reversing one), a phase plan in `docs/plans/`, a runbook in `docs/runbooks/`. ROADMAP markers are updated in the PR that finishes the item.
- **Review checklist:** a condensed list of the `[review]` rules for reviewers and for Claude's self-review before asking for a PR.

---

## WP2 — Tighten Biome and fix findings

`biome.json` (Biome 2.6.11): add rules, then fix the findings. Verify each rule name against `node_modules/@biomejs/biome/configuration_schema.json` first; drop a rule that doesn't exist and note it.

| Rule | Setting | Overrides |
|---|---|---|
| `style/noDefaultExport` | error | off for `**/*.config.ts`, `vite.config.ts`, `vitest.config.ts`, `drizzle.config.ts` |
| `style/useFilenamingConvention` | error, `kebab-case` + `PascalCase` (for `.tsx`), dot-separated parts allowed (`account.routes.ts`) | `components/ui/**` lowercase (already kebab); `*.d.ts` |
| `complexity/noExcessiveCognitiveComplexity` | error, `maxAllowedComplexity: 15` | none; each exception is `biome-ignore`d with a reason |
| `style/noNonNullAssertion` | error | off in `test/**` |
| `style/noParameterAssign` | error | |
| `style/useBlockStatements` | error | |
| `suspicious/noEmptyBlockStatements` | error | |
| `style/noNestedTernary` | error | |
| `style/useConsistentArrayType` | `shorthand` | |
| `correctness/noUnusedVariables`, `noUnusedImports`, `noUnusedFunctionParameters` | error | |
| `style/noProcessEnv` (or `noRestrictedGlobals`) | error | off in `apps/api/src/config/**`, `packages/shared/src/env.ts`, scripts, tests |
| `complexity/noExcessiveLinesPerFunction` (if available) | warn, 60 | off in tests |

Expected fixes:
- Rename `apps/web/src/auth/useMe.ts` → `use-me.ts` (moved again in WP3).
- Any `!` assertions in `src/`.
- Default exports in config files are handled by the override.

Each renamed file gets its imports updated, and Biome's import sorting is re-run.

**Tests:** a small unit test in `apps/api/test/unit/` (or a script) that checks there is no `process.env` outside config modules, only if Biome can't express the rule.

## WP3 — Web `features/` layout: depcruise rules and migration of existing code

**Moves** (behaviour-preserving; `git mv` keeps history):
- `src/auth/*` → `src/features/auth/` (session, AuthProvider, Gate, `use-me`, roles, logout, idle-timeout, handle-problem, query-keys, language), with `index.ts` exporting what `app/` and pages use.
- `components/ChangePasswordForm.tsx`, `components/PasswordField.tsx` → `features/account/components/`. `LanguageSwitcher.tsx` → `features/account/components/` (it depends on auth state). `features/account/api.ts` holds the `PATCH /me` and password mutations, which are pulled out of components and pages if they are inline today.
- `pages/ProfilePage.tsx` → `pages/account/ProfilePage.tsx` (thin: composes `features/account`).
- Tests move to match: `test/auth/*` → `test/features/auth/*`.

**depcruise rules** (`.dependency-cruiser.cjs`), replacing and extending the web rules:
- `web-feature-public-api`: anything outside `features/<x>/` may import only `features/<x>/index.ts`.
- `web-features-isolated`: `features/<x>` may import `features/<y>` only through `<y>/index.ts`, and `auth` is the only feature others may depend on (cross-cutting). Revisit when a real need appears.
- `web-features-layering`: features import `lib/`, `components/`, `components/ui/`, `@oneswasth/shared` and other features' index, never `pages/` or `app/`.
- `web-components-generic`: `src/components/` (non-ui) never imports `features/`.
- Update `web-lib-is-leaf` to also forbid `features/`. Update the `web-pages-are-leaves` comment (shared pieces now live in `features/`).

Update the knip entry/project globs if needed. Update CLAUDE.md's web layering rule.

**Checks:** `openapi.json` and `schema.d.ts` byte-identical; all web tests green with only path changes; bundle size within ±1% of WP0.

## WP4 — Cursor pagination contract

- Replace `packages/shared/src/pagination.ts`:
  - `CursorQuery = z.object({ cursor: z.string().max(512).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) })`.
  - `cursorPage(item) = z.object({ items: z.array(item), nextCursor: z.string().optional() })`.
  - Names follow the "schema and type share a name" rule.
- Unit tests in `packages/shared` for defaults and bounds.
- ADR §8 "Pagination" bullet rewritten as cursor/keyset, with the reason (stable under concurrent inserts on busy queues, `OFFSET` cost). Add the offset approach to §15 Rejected alternatives.
- The API cursor encode/decode helper (`apps/api/src/lib/cursor.ts`) is specified in `api-design.md` and built with the first list endpoint (P3 patients).

## WP5 — MSW for web tests

- Add `msw` as a devDependency of `apps/web`.
- `apps/web/test/msw/server.ts` (`setupServer`, started in `test/setup.ts` with `onUnhandledRequest: "error"`, reset after each test).
- `apps/web/test/msw/http.ts`: typed handler helpers built on the generated `paths` from `apps/web/src/lib/api/schema.d.ts`. The handler body type comes from the OpenAPI response type, so a contract change breaks the mock at typecheck. Plus a `problem(code, status)` helper for problem+json responses.
- Migrate `apps/web/test/auth/auth-flow.test.tsx` (now under `test/features/auth/`) from `vi.mock("…/lib/api/client")` to MSW, keeping the `lib/supabase` fake from `test/auth/helpers.tsx`. This is the reference example.
- Other tests that mock the client move when they are next touched (noted in `testing.md`).

## WP6 — CI guards: bundle budget, PR title, PR template

- `apps/web/scripts/check-bundle-size.ts`:
  - Reads `dist/assets/*.js`, gzips each and sums the initial chunks (from `dist/index.html` script and modulepreload tags).
  - Fails above the budget in `apps/web/bundle-budget.json` (`{ "initialJsGzipKb": <WP0 + 10%, ≤ 200> }`).
  - Prints per-chunk sizes.
  - `pnpm --filter @oneswasth/web check:bundle` runs after the build step in `.github/workflows/ci.yml`.
- **PR title check:**
  - A new job in `ci.yml` on `pull_request` (types `opened`, `edited`, `synchronize`), running `node scripts/check-pr-title.mjs "$TITLE"`. The title is passed through `env:`, never interpolated into the shell (avoids script injection).
  - In-repo regex for the types and scopes from `git-workflow.md`; no third-party action.
  - Unit-tested if placed under a package; otherwise a self-test via `--self-test`.
- `.github/pull_request_template.md`: summary, why, the standards IDs touched, screenshots, migration and env notes, and the DoD checklist from CLAUDE.md (typecheck, lint, depcruise, knip, tests, `check:drift`, migration, ROADMAP).
- **User step (GitHub settings):** allow squash merge only, default commit message = PR title. Then add the PR-title job as a required check. Recorded in *Implementation notes*.

## WP7 — Wire the standards into the workflow

- `CLAUDE.md`:
  - Add the `docs/standards/` index to the doc map.
  - A short "Before writing code, read the standards file for the area you touch; cite rule IDs in PRs" line.
  - Update the module template and web layering for `features/`.
  - Trim CLAUDE.md bullets that are now fully stated in the standards; keep the hard rules as the short checklist.
- `ROADMAP.md`: add this plan as a ✅ item between P1 and P2, and note in P2's entry that it builds on `features/`, `<QueryState>`, `db-errors.ts` and the clinic-timezone formatters.
- `ARCHITECTURE_DECISIONS.md`: §8 (WP4); §11 adds MSW for web tests.
- Memory: update `coding-standards-decisions` to point at the committed docs.

## WP8 — Close-out

- Run the full gate: `lint`, `typecheck`, `depcruise`, `knip`, `test`, `test:int`, `check:drift`, web `build` and `check:bundle`.
- Compare against WP0: test counts the same or higher; `openapi.json` and `schema.d.ts` hashes identical; no new migration; bundle within budget.
- Fill in *Implementation notes*: deviations, rules dropped (if Biome lacks them), findings fixed per rule, user steps still pending.
- Ask before pushing and opening the PR (title: `chore(standards): engineering standards, lint tightening, web features layout`).

## Critical files

- New: `docs/standards/{README,general,backend,api-design,frontend,testing,security,performance,domain,git-workflow}.md`, `docs/plans/ENGINEERING_STANDARDS.md`, `.github/pull_request_template.md`, `scripts/check-pr-title.mjs`, `apps/web/scripts/check-bundle-size.ts`, `apps/web/bundle-budget.json`, `apps/web/test/msw/{server,http}.ts`, `apps/web/src/features/{auth,account}/**`.
- Changed: `biome.json`, `.dependency-cruiser.cjs`, `knip.json`, `.github/workflows/ci.yml`, `packages/shared/src/pagination.ts`, `apps/web/test/setup.ts`, `apps/web/src/app/{router,providers}.tsx`, `apps/web/src/app/shell/*`, `apps/web/src/pages/**`, `CLAUDE.md`, `ARCHITECTURE_DECISIONS.md` (§8, §11, §15), `ROADMAP.md`.
- Reused, not rewritten: `AppError` / `PROBLEMS` (`apps/api/src/lib/errors.ts`), `unwrap` / `expectNoContent` / `errorKey` (`apps/web/src/lib/api/client.ts`), `routeProblem` (`auth/handle-problem.ts`), `recordAudit` and `audit.diff.ts`, `useApiSuite` / `useDb` (`apps/api/test/integration/helpers/suite.ts`), `cn()` (`apps/web/src/lib/utils.ts`), `mobile.ts` and `ids.ts` in shared.

## Verification

1. After each WP: `corepack pnpm lint && corepack pnpm typecheck && corepack pnpm depcruise && corepack pnpm knip && corepack pnpm test && corepack pnpm check:drift` are green.
2. After WP2 and WP3: `corepack pnpm db:start && corepack pnpm test:int` are green. `corepack pnpm db:generate` produces no new migration.
3. **Contract tripwire:** the `shasum` of `apps/api/openapi.json` and `apps/web/src/lib/api/schema.d.ts` equals WP0.
4. **Guards prove themselves:**
   - Temporarily add a default export, a `useThing.ts` file, a deep import `features/auth/session` from a page, and a PR title `update stuff`. Each must fail its check (Biome, depcruise, the PR-title script). Then revert.
   - Inflate the budget check by lowering `bundle-budget.json` by 1 KB below the actual size and confirm it fails.
5. **MSW:** the migrated auth-flow test passes. Changing a field name in a handler response fails `typecheck`. An unmocked request fails the test.
6. **Manual run:** `corepack pnpm dev`, then sign in with a seeded user (`db:seed`), change the language, change the password, and confirm the inactive-clinic redirect works. This checks the `features/` move changed no behaviour.
7. **Docs:** every rule in `docs/standards/` has an ID, Why, Do/Don't and an enforcement tag. Every `[biome]`, `[depcruise]`, `[test]` or `[ci]` tag names a rule or test that exists.

## Implementation notes

### WP0 — baseline (20 Dec 2026, branch `chore/engineering-standards` at `c41deba`)

- **Gates:** `lint` (213 files), `typecheck`, `depcruise` (204 modules, 469 dependencies), `knip` and `check:drift` are all green. knip prints one existing hint (`.css` excluded in `apps/web`), not a failure.
- **Unit tests:** 256 in total: shared 51 (2 files), api-unit 120 (13 files), web 85 (10 files).
- **`test:int`:** 181 tests in 14 files, green on the local DB (`db:start`, then `db:bootstrap`).
- **Contract hashes (sha256):**
  - `apps/api/openapi.json`: `35972e5f14a1878a52170e6e05420e4b6cf04c5baf4241faf89f087d625409ef`
  - `apps/web/src/lib/api/schema.d.ts`: `ee5d2a0577eefc42dc86c21b0e566bee5c0d715b11bd08359d08ec4f2a0e094e`
- **Web build:** one JS chunk, `index-*.js` at 890.42 KB raw / **264.73 KB gzip**, and one CSS file at 40.69 KB raw / 11.66 KB gzip. The build warns about chunks over 500 KB. There are no lazy route chunks today. Fonts and the 4 MB Material Symbols woff2 are static assets, not counted in the JS budget.
- **Biome findings with the WP2 rules on** (`biome lint --only=<rule> apps packages`, before overrides):

  | Rule | Findings | Files |
  |---|---|---|
  | `style/useBlockStatements` | 145 | 58 |
  | `complexity/noExcessiveLinesPerFunction` (default limit) | 27 | 24 |
  | `style/noProcessEnv` | 19 | 8 |
  | `suspicious/noEmptyBlockStatements` | 12 | 8 |
  | `style/noDefaultExport` | 5 | 5 |
  | `complexity/noExcessiveCognitiveComplexity` (default limit) | 5 | 5 |
  | `style/noNestedTernary` | 5 | 4 |
  | `useFilenamingConvention`, `noNonNullAssertion`, `noParameterAssign`, `useConsistentArrayType`, `noUnused{Variables,Imports,FunctionParameters}`, `noRestrictedGlobals` | 0 | 0 |

  All 15 rules exist in Biome 2.6.11 (in `style`, `complexity`, `correctness` and `suspicious`), so none is dropped. `noProcessEnv` is in `style/`, not `nursery/`. Counts are before the planned overrides (tests, config modules, scripts) and thresholds.

### Findings that change the plan (decide before WP2 / WP6)

1. **The bundle budget cannot be "baseline + 10%, capped at 200 KB".** The baseline is already 264.73 KB gzip, above the cap. Options: (a) budget = baseline + 10% (about 291 KB) now, lowered once lazy routes land; (b) make WP6 also add lazy route chunks so the initial chunk fits under 200 KB; (c) keep the 200 KB target as `[review]` only. This also affects PERF-WEB-1 ("every page except login and the shell is a lazy route chunk"), which the code doesn't meet today.
2. **`useBlockStatements` is 145 findings in 58 files**, by far the largest item in WP2. It is auto-fixable and mechanical, but the diff is big and hurts review. Option: land it as its own commit (`style: braces on all blocks`), or drop the rule and leave brace-less single-line `if` allowed.
3. **`useFilenamingConvention` reports 0 findings with its default options**, so the plan's custom options (kebab-case + PascalCase for `.tsx`) must be set and re-counted in WP2. The web files that are camelCase today (for example `useMe.ts`) will appear then.
4. **`noExcessiveLinesPerFunction` default limit flags 27 functions.** The plan sets it to `warn` at 60; confirm the option name and count at that threshold in WP2.

### WP1 — standards documents (done)

Ten files in `docs/standards/` (README plus nine areas), about 100 rules, each with an ID, Why, Do/Don't, Exceptions and an enforcement tag. Tags for tooling that a later WP adds carry a dagger (`†`) and are `[review]` until it lands (README explains).

Deviations from the plan text, found by checking the code while writing:
- **`GEN-CONST-1`:** the plan says enums are "`as const` arrays plus a Zod enum". The code (`packages/shared/src/domain/status.ts`) uses `z.enum([...])` plus the inferred type with the same name. The standard documents what the code does.
- **`BE-LAYER-1`:** the plan says a route calls one service function. `POST /me/password` calls two (`changePasswordInAuth`, then `markPasswordChanged`), because the GoTrue call must stay outside the DB transaction (`BE-TX-2`). Recorded as an exception on the rule.
- **`FE-I18N-2`:** the plan names `apps/web/test/i18n.test.tsx` as the en/hi parity test. That test covers init and switching only; the parity test is in `packages/shared/test/shared.test.ts`, and the resources live in `packages/shared/src/i18n/locales`. The standard cites the real test.
- **Tags downgraded to `[review]`** because the cited test covers only part of the rule: `BE-LOG-1`, `SEC-PHI-1` (`security.test.ts` checks only that the request log drops the query string), `SEC-SECRET-1` (`env.test.ts` checks env parsing, not logging of config), `GEN-TYPE-2` (`satisfies never` is a convention; `tsc` enforces it only where used).
- The web app has no `@/` import alias, so examples use relative imports.
- `PERF-WEB-1` states the long-term 200 KB target but no starting number, pending the bundle-budget decision above.

Final check of tags against existing tools happens in WP8 (plan verification step 7).

**Decision (20 Dec 2026): bundle budget = option (a).** WP6 sets `initialJsGzipKb` to the baseline + 10% (264.73 KB × 1.1 ≈ 291), re-measured at WP6 time, and the budget is only ever lowered as routes become lazy. The "capped at 200 KB" wording in WP6 and PERF-WEB-1 is superseded: 200 KB stays the long-term target.

### WP2 — Biome tightened (done)

Three commits: `e270056` (rules, overrides, fixes), then `style: braces on all blocks`, then this docs update. Gates green after each; `test:int` 181/181; `db:generate` produced no migration; the contract hashes equal WP0.

- **Rules enabled (error):** `noDefaultExport`, `useFilenamingConvention`, `noExcessiveCognitiveComplexity` (15), `noNonNullAssertion`, `noParameterAssign`, `useBlockStatements`, `noEmptyBlockStatements`, `noNestedTernary`, `useConsistentArrayType` (shorthand), `noUnused{Variables,Imports,FunctionParameters}`, `noProcessEnv`. **`noExcessiveLinesPerFunction`** is `warn` at 60.
- **Overrides:** `*.config.ts` (default export, `process.env`); `apps/api/src/config/**`, `packages/shared/src/env.ts`, `apps/*/scripts/**` (`process.env`); `**/test/**` (`!`, `process.env`, lines per function); `*.d.ts` (file names); `*.tsx` allows PascalCase as well as kebab-case.
- **Fixed by hand:**
  - `noDefaultExport`: `global-setup.ts` now uses the named `setup` export that Vitest accepts.
  - `noNestedTernary` (5): `gen-openapi.ts`, `clinicAccessOf`, `utf8Bytes` (new `utf8Length` helper), `db:ping` (lookup table).
  - `noEmptyBlockStatements` (12): `() => {}` became `() => undefined`.
  - `noProcessEnv`: `db:ping` read `process.env` directly; it now uses a new `loadApiDbEnv` in `config/env.ts`.
  - `useFilenamingConvention`: `auth/useMe.ts` → `use-me.ts` (imports updated; it moves again in WP3).
- **Fixed automatically:** `useBlockStatements`, 145 findings in 61 files, in its own commit.
- **Excepted with a reason (5 `biome-ignore`, all `GEN-FN-1`):** `pipeline.ts` (frozen order, complexity 26), `platform.users.ts` `createUser` (21), `supabase-auth.ts` `request` (18), `clinic.ts` show command (16), and the test fixture `seedClinic` (16). Splitting the first three is a behaviour-sensitive refactor for a later PR, not a lint change.
- **Still warning (6, not failing CI):** functions over 60 lines: `cli/commands/clinic.ts`, `cli/commands/user.ts`, `lib/supabase-auth.ts`, `platform.clinics.ts`, `platform.users.ts`, `web/components/ChangePasswordForm.tsx`. Deliberately left as warnings; address when each file is next touched.
- **No unit test needed for `process.env`:** Biome expresses the rule, so the fallback test the plan allowed for is not added.
- **Standards docs:** the dagger is removed from every `[biome: …]` tag; `GEN-FN-3` now cites `useBlockStatements`, and its example uses braces.

### WP3 — web `features/` layout (done)

Code commit: `refactor(web): move auth and account code into features/ and enforce the layout with depcruise`. All gates green; `test:int` 181/181; no migration; `openapi.json` / `schema.d.ts` hashes equal WP0; unit tests unchanged (256) and the web tests changed only in paths; web bundle 264.90 KB gzip vs 264.73 KB (+0.06%).

- **Moves (`git mv`, history kept):** `src/auth/*` → `src/features/auth/` (`AuthProvider` and `Gate` in `components/`); `ChangePasswordForm`, `LanguageSwitcher` → `src/features/account/components/`; `ProfilePage` → `pages/account/`; `test/auth/*` → `test/features/auth/`. A script resolved and rewrote every relative import (and `vi.mock` path) and built each `index.ts` from exactly what outside code imports (nothing speculative; knip is clean).
- **depcruise:** `web-feature-public-api`, `web-features-isolated` (only `auth` may be depended on), `web-features-layering`, `web-components-generic`; `web-lib-is-leaf` and `web-pages-are-leaves` updated. Proven by temporarily adding violations (deep import from a page, feature → page, feature → another feature's internals and index, `components/` → feature, `lib/` → feature, an import cycle): each failed `depcruise`, then was reverted. Tests under `apps/web/test` are exempt from the public-API rule so they can unit-test internals.
- **Deviations from the plan:**
  1. **`PasswordField` stays in `components/`** (the plan moved it). It is a generic input that depends only on `ui/`, and `LoginPage` uses it too.
  2. **`AuthCard` takes a `toolbar` slot** and the two pages pass `<LanguageSwitcher />`, because `components/` may not import `features/` and `AuthCard` embedded the switcher. Layout unchanged.
  3. **`app/navigation.ts` moved to `lib/navigation.ts`.** `auth/session.ts` imported it, and features may not import `app/`. It is plumbing (a holder for the router's `navigate`).
  4. **`useChangeLanguage` stays in `features/auth`** (the plan put the `PATCH /me` mutation in `account/api.ts`). `AuthProvider` runs `useLanguageSync` from the same file, and moving it would make `auth` depend on `account` (a cycle). `features/account/api.ts` holds the password mutation (`useChangePassword`), pulled out of the form with the same callbacks and behaviour.
- **Process slip, no effect on the code:** the first docs commit (`b1dd762`) was made after a doc-edit script failed partway, so it holds only part of the docs changes; this follow-up commit completes them.
- **Not done here:** the manual browser run (verification step 6: sign in, change language, change password, inactive-clinic redirect). The `auth-flow` and `shell` tests cover these flows through the DOM and pass unchanged. CLAUDE.md's web layering rule is updated; the rest of CLAUDE.md is WP7.
- **Pages are not yet thin:** `ProfilePage` still holds its own layout and logic; slimming it is not a move and is left to when it is next touched.

### WP4 — cursor pagination contract (done)

- `packages/shared/src/pagination.ts` now exports `CursorQuery` (`cursor` ≤ 512 chars, optional; `limit` 1–100, default 50, coerced from a query string) and `cursorPage(item)` (`{ items, nextCursor? }`). `PaginationQuery` and `paginated` are removed; nothing used them, so `openapi.json` and `schema.d.ts` are byte-identical to WP0. The limit constants are file-private.
- Tests: the old "pagination" block in `packages/shared/test/shared.test.ts` is replaced by 5 cursor tests (defaults, coercion, both bounds, the cursor length limit, `nextCursor` omitted on the last page). The old block had 3 tests, so shared goes from 51 to 53 and the unit total from 256 to 258 (the WP8 comparison uses these numbers).
- ADR §8 "Pagination" bullet rewritten as cursor/keyset; offset pagination added to §15 with the reason. `API-LIST-1` now cites the real test.
- The API cursor encode/decode helper is not built (no list endpoint yet); it is specified in `api-design.md` and `ADR §8` for P3.

### WP5 — MSW for web tests (done)

- **Dependency:** `msw@3.0.12` as a devDependency of `apps/web` only (MIT, no install script). `corepack pnpm --filter … add` failed because this shell runs Node 22.14.0 and `jsdom@31.3.0` needs ≥ 22.22.2 under `engine-strict`; the project pins Node 24 (`.node-version`, `devEngines`). I added the line to `apps/web/package.json` by hand and ran `corepack pnpm install`, which worked; `engine-strict` was not turned off. **Local note:** this machine's default Node (Homebrew 22.14) is below the project's; CI uses Node 24. The lockfile also deduped two vitest peer variants (a side effect of the install).
- **New files:** `test/msw/server.ts` (`setupServer()`), `test/msw/http.ts` (`mockApi.get/post/patch`, `problem(code, status)`, `noContent()`), `test/setup.ts` starts and resets the server. Handler path, request body and response body types come from the generated `paths`, so a contract change breaks the mock at typecheck. `vitest.config.ts` sets `VITE_API_URL=http://api.test` for the web project (Node cannot fetch a relative base URL).
- **Findings that differ from the plan:**
  1. msw 3 renamed the option: `onUnhandledRequest` → **`onUnhandledFrame`**. The standard says so.
  2. `server.listen()` must run at the **top level** of `setup.ts`, not in `beforeAll`: `openapi-fetch` captures `globalThis.fetch` when its module is imported, before `beforeAll` runs, so a late `listen()` never intercepts. This is commented in `setup.ts`.
- **Migrated:** `test/features/auth/auth-flow.test.tsx` now uses MSW (the `lib/supabase` fake stays). Its `me()` fixture is typed as the shared `MeResponse`. `shell.test.tsx` still uses `vi.mock` of the client and moves when next touched (as planned). Web tests: 85 passed, same count as before.
- **Proof (plan check 5):** renaming a field in the `me()` fixture fails `typecheck` (`'full_name' does not exist … Did you mean 'fullName'?`); an unmocked request fails the test with MSW's "no matching request handler" error. Both reverted.
- ADR §11 mention of MSW is left to WP7.

### WP6 — CI guards (done locally; GitHub settings are a user step)

- **Bundle budget:** `apps/web/scripts/check-bundle-size.ts` (logic and unit tests in `bundle-size.ts` / `test/bundle-size.test.ts`, 5 tests) reads the initial scripts and modulepreloads from `dist/index.html`, gzips each and sums them, and fails above `apps/web/bundle-budget.json`. `pnpm --filter @oneswasth/web check:bundle` runs in `ci.yml` after the build step. **Budget = 289 kB gzip** (option (a): this check's own measurement of 262.1 kB + 10%, rounded up). Its measurement differs from Vite's report (264.9 kB) because gzip settings differ, so the budget is set against what CI actually checks. Proof: at 289 it passes; at 261 it fails with exit status 1.
- **PR title check:** `scripts/check-pr-title.mjs` (regex for the types and a kebab-case scope, ≤ 100 characters, no trailing period; `--self-test` covers 6 valid and 10 invalid titles). It runs from a **separate workflow**, `.github/workflows/pr-title.yml`, not a job in `ci.yml` as the plan said: it must also run on the `edited` event, and adding `edited` to `ci.yml` would re-run the whole CI on every title or description change. The title enters through `env:` and is passed quoted, never interpolated into the script text; a title with shell metacharacters just fails the match. The planned PR title (`chore(standards): …`) passes; `update stuff` fails.
- **Dependabot:** its default titles ("Bump x from a to b") would fail the check, so `dependabot.yml` now sets `commit-message.prefix` to `deps` (npm) and `ci` (actions).
- **PR template:** `.github/pull_request_template.md` (what and why, standards IDs touched, screenshots, migration and env notes, the definition-of-done checklist).
- `biome.json`: `scripts/**` joins the `noConsole`-off override. The three YAML files parse; the workflow itself can only run on GitHub.
- **User steps still pending (GitHub settings, not done by me):** (1) allow **squash merge only**, with the default commit message = PR title; (2) after the first PR has run the `PR title / pr-title` check, add it as a **required status check** on `main`. Until the PR exists the check name is not selectable.

### WP7 — wired into the workflow (done)

- **CLAUDE.md:** `docs/standards/` added to the doc map; a "read the standards file for the area you touch, cite rule IDs" line with the precedence note; the web layering bullet shortened to a summary that points at `FE-LAYOUT-1` / `FE-LAYOUT-2`. The module template already covered `features/` (WP3). **Not trimmed:** the other hard rules stay as the short checklist; removing them would make CLAUDE.md depend on a second file for rules that must never be missed.
- **ROADMAP.md:** "Engineering standards" added as ✅ between P1 and P2, with the GitHub user steps as 🟡. P2's entry says it builds on `features/` and builds the helpers the standards specify but nobody has written yet (`<QueryState>`, `db-errors.ts`, the clinic-timezone formatters); those do not exist in the code today.
- **ADR §11:** MSW bullet added (§8 was done in WP4).
- **Memory:** `coding-standards-decisions` updated to point at the committed docs.

### WP8 — close-out (20 Dec 2026)

Full gate on `chore/engineering-standards` after WP7 (`91cb024`), compared with WP0:

| Check | WP0 | Now |
|---|---|---|
| `lint` | green | green, 5 warnings (functions over 60 lines, see WP2) |
| `typecheck`, `knip`, `check:drift` | green | green |
| `depcruise` | 204 modules, 469 deps | 214 modules, 483 deps, no violations |
| Unit tests | 256 | **263** (shared 53, WP4 +2; `bundle-size` +5) |
| `test:int` | 181 in 14 files | 181 in 14 files |
| `db:generate` | n/a | no schema changes, no new migration |
| `openapi.json` sha256 | `35972e5f…09ef` | identical |
| `schema.d.ts` sha256 | `ee5d2a05…094e` | identical |
| Web initial JS (gzip) | 264.73 kB (Vite) | 264.88 kB (Vite); `check:bundle` 262.39 kB vs budget 289 kB |

- **Verification step 7 (tags):** 123 rules, each with an ID, Why, Do/Don't and a tag. Every `[depcruise]` rule, `[test]` file and `[biome]` rule exists. `useExhaustiveDependencies` and `noDangerouslySetInnerHtml` come from Biome's recommended set, not `biome.json`; both were confirmed to fire on a probe file.
- **Rules dropped:** none. **Deviations:** listed under WP1–WP7 above.
- **Not done:** the manual browser run (verification step 6); the `auth-flow` and `shell` DOM tests cover those flows and pass.
- **User steps still pending:** (1) GitHub: squash merge only, default message = PR title; (2) after the first PR run, make `PR title / pr-title` a required check on `main`; (3) use Node 24 locally (this machine defaults to 22.14).
- **Next:** push and open the PR, titled `chore(standards): engineering standards, lint tightening, web features layout`.

# OneSwasth — working rules

Clinic management SaaS. Monorepo: `packages/shared` (Zod contracts, i18n), `apps/api` (Fastify + Drizzle + Postgres/Supabase), `apps/web` (Vite + React SPA).

## Doc map

- `PROJECT_SUMMARY.md` — product scope, roles (§7), **frozen invariants (§4)**
- `ROADMAP.md` — phases and status markers
- `ARCHITECTURE_DECISIONS.md` (ADR) — pipeline, tenancy/RLS, concurrency, date convention (§8)
- `DATA_MODEL.md` — schema draft
- `docs/design/DESIGN_SYSTEM.md` — UI design system, v3 Midnight (tokens, primitives, layout, screen map, deviations); wireframe reference is `Designs/wireframe_mvp_v3_midnight/` only (the `*_legacy/` folders are history, not a reference)
- `docs/standards/` — coding standards, one file per area, numbered rules (`BE-`, `FE-`, `API-`, `TEST-`, `SEC-`, `PERF-`, `DOM-`, `GIT-`, `GEN-`); index in `docs/standards/README.md`
- `docs/plans/` — per-phase plans (P1 is built: `P1_PLATFORM_CORE.md`, with implementation notes and deviations; P2's plan is `P2_CLINIC_SETUP.md`, P3's is `P3_PATIENTS.md`, P4's is `P4_QUEUE.md`, P5's is `P5_VISIT_DETAIL.md`, P6's is `P6_APPOINTMENTS.md`, P7's is `P7_FOLLOW_UPS_DOCUMENTS.md`; the refactor before P6 is `PRE_P6_REFACTOR.md`, the speed pass `PRE_P6_PERFORMANCE.md`)
- `docs/runbooks/ENVIRONMENTS.md` — staging/prod setup, env var matrix, poolers
- Plans live in `docs/plans/`, runbooks in `docs/runbooks/`.

**Before writing code, read the standards file for the area you touch** (backend → `backend.md`, `api-design.md`; web → `frontend.md`; tests → `testing.md`; money, phone, dates → `domain.md`). Cite rule IDs (for example `BE-SVC-1`) in PRs and reviews. Where this file and the standards disagree, this file wins and the standard gets fixed (precedence: `docs/standards/README.md`).

## Commands

Run pnpm through corepack (no global installs; tooling is project-local):

- `corepack pnpm install`, `corepack pnpm dev` (api + web)
- `corepack pnpm typecheck | lint | format | depcruise | knip`
- `corepack pnpm test` (unit) · `corepack pnpm test:int` (needs local DB) · `corepack pnpm e2e` (Playwright; needs local DB, and `--filter @oneswasth/web e2e:install` once)
- `corepack pnpm db:start | db:stop | db:bootstrap | db:generate | db:migrate | db:reset | db:seed` (`db:seed` = local demo clinics and users, local only)
- `corepack pnpm cli <command>` is the platform admin CLI (clinics, users, subscription, suspension; see the ENVIRONMENTS runbook)
- `corepack pnpm gen` regenerates `apps/api/openapi.json` and `apps/web/src/lib/api/schema.d.ts`; `check:drift` fails if they are stale.

## Request pipeline (frozen order; backend authorization is authoritative)

authenticate → clinic membership → subscription/suspension → clinic-scoped resource (`withClinicTx`) → role (`requireRole`).
A deactivated user is blocked on every request, even with a valid JWT. Details: ADR §2.

## Module template (API)

```
src/modules/<name>/
  index.ts          # Fastify plugin; the only import other modules may use
  <name>.routes.ts  # routes, Zod schemas from @oneswasth/shared, requireRole(...)
  <name>.service.ts # business rules; every DB call via withClinicTx(ctx, tx => …)
  <name>.repo.ts    # Drizzle queries; ALWAYS filter clinic_id explicitly
  <name>.mapper.ts  # row → response (pure)
  <name>.<topic>.ts # split by topic when a file grows (patients.registration.ts, clinic.hours.ts)
src/db/schema/<name>.ts   # Drizzle tables (app schema), clinic_id + composite FKs
test/integration/<name>.int.test.ts  # incl. cross-tenant + role cases
```
`patients` (P3) is the canonical example to copy: search, duplicate check, registration, edit and correction suggestions. The others are `account` (own profile, language, password), `clinic` (profile, settings, hours, holidays, setup status), `staff` (doctors, receptionists), `queue` (visits, order, corrections, availability, clinic day; the example for a module with several topics), `visits` (visit detail, consultation notes, visit history; the queue keeps the commands that change a visit), `calendar` (a doctor's day, free slots, flags, appointment status; no routes), `appointments` (booking, arrival, lists), `follow-up-links` (status and links of follow-ups; no routes), `follow-ups` (lists, commands, calls), `documents` (upload, open, correct, replace, error), `audit`, `platform` (support services, no routes) and `system`. Module dependencies go one way: `patients` → `visits` → `queue` → `calendar`, `appointments` → `queue`, `calendar`, `follow-ups` → `queue`, `calendar`, and `documents` → `queue`; all of them except `documents` may use `follow-up-links`, which uses only `audit`; `clinic`, `staff` and `queue` never import `appointments` or `follow-ups`. Setup routes use `setupAccess(...)`; every setup mutation starts with `lockClinicForSetup` (lock order: clinic, settings, doctors).

## Hard rules

- Every `/v1` route declares `config: { access: ... }` (`publicAccess`, `anyRole`, `ownAccount` or `requireRole(...)`); a route without it fails the app's boot. Own-account routes use the `ownAccount` preset (`allowPasswordChangeRequired` + `allowInactiveClinic`). Wrap the route schema in `guardedSchema({ tags, summary, body?, response })` from `plugins/auth`: it adds `security` and the pipeline's 401/403/503 (and 400 when input is validated).
- Write every state change through `recordAudit(tx, ctx, ...)` from `modules/audit`, in the same transaction.
- `withAdminTx` and `withAdminLookupTx` are for platform services and the CLI only (depcruise `admin-tx-cli-only`). The Supabase secret key is CLI-only and never set on Railway.
- Every route with a path parameter needs a fixture in `cross-tenant.int.test.ts` (or a reasoned `NO_TENANT_RESOURCE` entry), and every route needs a row in the role matrix (`roles.int.test.ts`); both fail otherwise.
- Reuse the helpers in `apps/api/src/lib`: `firstRow` and `foundOr404` (`rows.ts`), `assertVersion`, `idInUse` and `hasChanges` (`service-utils.ts`), `mapDbError` (`db-errors.ts`), `decodeCursor(cursor, sortKeySchema)` (`cursor.ts`); `clinicDateOf` comes from `modules/clinic`. In shared contracts use `Version`, `Instant`, `text(max)` and `FullName` from `src/contract.ts`, and name text limits in `src/limits.ts`.
- `plugins/rate-limit.ts` limits every route (signed-in: per user, plus a ceiling per address); a stricter limit of its own is `perUserLimit(max)`. NUL characters and broken Unicode are refused for every route by `plugins/input-guard.ts`.
- Web forms that edit one record use `useRequestForm` (`lib/form.ts`) with `EditFormLayout`; confirmations use `ConfirmDialog`; a form in a dialog uses `DialogForm`; paged tables use `LoadMore`. Shared hooks: `useHasRole` and `useClinicTime` (`features/auth`), `useOffline` (`lib/realtime.ts`).
- `withClinicTx` is the only DB entry for routes. Only `*.repo.ts` files query the tables (depcruise `module-queries-in-repos`). Modules/plugins never import `db/client.ts` (enforced by depcruise). `setTxContext` in `db/tx-context.ts` is the only place that calls `set_config` or names the `app.lookup_*` settings (a unit test enforces it).
- One `packages/shared/src/api/<module>.ts` per API module (the module's request/response contracts); domain enums and helpers live in `shared/src/domain` and `shared/src/auth`.
- New integration suites use `useApiSuite` / `useDb` from `test/integration/helpers/suite.ts` instead of repeating the DB, app and fixture setup.
- Icons: only names in `components/ui/icon-names.ts` (`IconName`); after a change run `corepack pnpm --filter @oneswasth/web icons:update` and commit the font (`FE-DS-3`). Pages are routed with `lazyPage` (`app/lazy-page.ts`). `check:bundle` holds the first JS, the largest font and the total size to a budget. Supabase in the web is `lib/supabase.ts` only (`PERF-WEB-7`).
- Web layering is enforced by depcruise (rules and reasons: `FE-LAYOUT-1`, `FE-LAYOUT-2`). In short: code lives in `src/features/<name>/`; outside a feature, import only its `index.ts`; features use each other only through `index.ts` (and only `auth` may be depended on); `lib/` is a leaf; only `app/router.tsx` imports `pages/`. Read `import.meta.env` only in `src/config.ts`.
- Write the audit event in the same transaction as the change.
- A foreign clinic's ID returns 404, never 403.
- Creates use a client-sent UUIDv7 with `ON CONFLICT (id) DO NOTHING`.
- Concurrent edits send `expectedVersion`; mismatch → 409 `stale_version`.
- Queue mutations take `FOR UPDATE` on `doctor_queue_days` through `queue.locks.ts` (one lock order everywhere: clinic, `doctor_profiles`, `visit_counters`, queue days by id, visits, membership, appointments by id, follow-ups by id) and end with the realtime signal, which carries ids only. The status of an existing visit changes only through `applyStatus` (`queue.status.ts`): row, history and audit together; an appointment's only through `applyAppointmentStatus` (`calendar.status.ts`); a follow-up's only through `applyFollowUpStatus` (`modules/follow-up-links`). `sendSignal` lives in `db/live-signal.ts`.
- A change to hours, holidays, schedules, leave, Absent or a doctor's active state calls `refreshFlags` (`modules/calendar`) in the same transaction. It flags appointments and never cancels or moves them.
- Files: the API reaches Storage only through `lib/supabase-storage.ts` (an account that can add and read, never overwrite or delete), never inside a transaction. A document row exists only after the stored file was checked. The web keeps files in memory only.
- Errors use only `ProblemCode`s from `@oneswasth/shared`. Throw `new AppError(code, { detail })`: the status comes from the `PROBLEMS` catalog in `lib/errors.ts` (a new code needs a status and a title there).
- JSON is camelCase; the DB is snake_case.
- Dates follow ADR §8: `timestamptz` sent as ISO 8601 UTC, plus the server-computed `clinic_date`.
- No PHI in logs or realtime payloads. Consultation notes are append-only (an amendment is a new row), and their text never leaves the API except to people of the clinic.
- No hard-coded UI strings; use i18n (`en` + `hi` keys together). Texts of the signed-in screens load with the shell (`en-app.ts`, `loadAppTexts()`); a test that renders outside the shell awaits it. Biome `noJsxLiterals` enforces it in `apps/web/src`.
- A Zod schema and its inferred type share one name, with no `Schema` suffix (`Problem`, `MeResponse`, `Uuid`).
- The service worker never caches API responses.
- No hard deletes; append-only tables have UPDATE/DELETE revoked. `app_worker` has no rights on `app` tables; a migration grants what a job needs.
- Dependencies: the root holds only repo-wide CLIs (Biome, dependency-cruiser, Supabase, TypeScript, Vitest, knip). A package declares everything it imports. Versions used by more than one package live in the `catalog:` in `pnpm-workspace.yaml`.
- Frozen invariants in PROJECT_SUMMARY §4 are requirements, not suggestions.
- Module boundaries: other modules only via `modules/<b>/index.ts`; `shared` imports nothing from `apps/*`; web and api never import each other.

## Definition of done

typecheck, lint, depcruise, knip and tests green · `check:drift` clean · migration committed if the schema changed · ROADMAP markers updated.

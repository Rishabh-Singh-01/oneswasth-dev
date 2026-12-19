# OneSwasth — P0 scaffolding plan

> **Phase:** P0 — Foundations & decisions (scaffolding half) · **Estimate:** 5–7 dev-days · **Status:** ✅ done except the cloud deploy (WP1–WP8 and WP10 done; CI green on GitHub; WP9 code and Supabase staging done, Railway and Cloudflare deploy deferred)
> **Sources of truth:** `ARCHITECTURE_DECISIONS.md` (ADR), `DATA_MODEL.md`, `PROJECT_SUMMARY.md` §4 (frozen invariants), `Designs/wireframe_mvp_v1/oneswasth_design_system.md`.
> **Exit (from ROADMAP):** a "hello" API and SPA deploy from `main` to staging, CI is green, and the decisions are written into the ADR.

## 0. Ground rules for this phase
- **Nothing is installed globally.** Every tool is a devDependency in `node_modules`, run through `pnpm exec` or package scripts:
  - Supabase CLI: the `supabase` npm package
  - drizzle-kit, Biome, dependency-cruiser, Vitest, tsx, tsup, openapi-typescript
  - shadcn: run with `pnpm dlx`, which is temporary
- **pnpm without a global install:**
  - Pin `"packageManager": "pnpm@10.x.y"` in the root `package.json`.
  - Run it as `corepack pnpm …`. Corepack ships with the local Node 22 and needs no `corepack enable`. Do **not** use `npx pnpm@…`: npm rejects the `devEngines.runtime` entry on Node 22 (`EBADDEVENGINES`).
- **Node 24 without a global install:**
  - Declare it in the root `package.json` under `devEngines.runtime` (`{ name: "node", version: "24.x", onFail: "download" }`). pnpm ≥ 10.14 then downloads Node 24 into `node_modules` and uses it for scripts.
  - Fallback: `useNodeVersion` in `pnpm-workspace.yaml`.
  - Also add `.node-version` (`24`) for CI, Railway and Cloudflare.
  - **Verify on the first install** that `corepack pnpm exec node -v` prints v24.
  - **Tested** in a scratch project with pnpm 10.34.10 on Node 22.14: `corepack pnpm install` added `node 24.24.0` as a devDependency, and `corepack pnpm exec node -v` printed `v24.24.0`.
- **Docker** is installed but the daemon wasn't running. Start Docker Desktop before `db:start`.
- **Not in P0:** any domain table (clinics, users and the rest are P1), auth, the PWA, Playwright, and the prod app deploy (only the prod Supabase project is created). Each of these is noted where it would otherwise fit.
- **Git:** run `git init` in the project folder and add a `.gitignore`. The user creates the private GitHub repo and adds the remote. Commits happen only when the user asks. The suggested checkpoints are listed per work package.

## 1. Target repo layout
```
/
├─ package.json            # private; packageManager, devEngines, root scripts
├─ pnpm-workspace.yaml     # apps/*, packages/*
├─ .npmrc                  # engine-strict, save-exact
├─ .node-version  .gitignore  .editorconfig
├─ biome.json              # lint + format, one config
├─ tsconfig.base.json      # strict, noUncheckedIndexedAccess, verbatimModuleSyntax
├─ .dependency-cruiser.cjs
├─ vitest.config.ts        # root "projects": shared, api(unit), api(int), web
├─ CLAUDE.md               # rules + module template (see WP7)
├─ supabase/config.toml    # local stack only (`supabase init`)
├─ .github/workflows/ci.yml  .github/dependabot.yml
├─ docs/plans/P0_SCAFFOLDING.md
├─ packages/shared/        # @oneswasth/shared: TS source exports, no build step
│  └─ src/{index.ts, problem.ts, pagination.ts, ids.ts, api/hello.ts,
│          i18n/{index.ts, locales/en/{common,errors}.json, locales/hi/{common,errors}.json}}
├─ apps/api/               # @oneswasth/api — API + worker + CLI entrypoints
│  ├─ src/server.ts  src/worker.ts  src/cli/index.ts  src/migrate.ts
│  ├─ src/app.ts           # buildApp(config) factory (used by server + tests + openapi gen)
│  ├─ src/config/env.ts    # Zod-validated env, fails fast
│  ├─ src/plugins/         # request-id, errors (problem+json), security (helmet/cors/rate-limit), swagger
│  ├─ src/db/{client.ts, with-clinic-tx.ts, health.ts, schema/index.ts}
│  ├─ src/modules/system/  # GET /health, GET /v1/hello (placeholder module)
│  ├─ src/lib/{errors.ts, logger.ts}
│  ├─ db/bootstrap/bootstrap.sql   # roles + schemas + grants (run as postgres, once per env)
│  ├─ db/migrations/              # drizzle-kit output, committed
│  ├─ drizzle.config.ts  tsup.config.ts  openapi.json (generated, committed)
│  ├─ railway.api.json  railway.worker.json
│  └─ test/{unit,integration}/
└─ apps/web/               # @oneswasth/web — Vite + React SPA
   ├─ src/main.tsx  src/app/{router.tsx, providers.tsx}
   ├─ src/styles/{tokens.css, globals.css}
   ├─ src/components/ui/   # shadcn: button, badge, card, table, alert, input, dialog
   ├─ src/components/Icon.tsx    # Material Symbols wrapper
   ├─ src/i18n/index.ts          # i18next init, typed resources from shared
   ├─ src/lib/api/{client.ts, schema.d.ts (generated)}
   ├─ src/pages/{HelloPage.tsx, dev/ComponentsPage.tsx}
   ├─ scripts/write-headers.ts   # emits dist/_headers (CSP) from env at build
   └─ public/_redirects          # /* /index.html 200
```

## 2. Work packages (in order)

### WP1 — Monorepo & toolchain (≈0.5 d)
- `git init`, then add the root files from §1.
- Workspace packages are `@oneswasth/shared`, `@oneswasth/api` and `@oneswasth/web`. Workspace deps use `workspace:*`.
- **TypeScript:** `tsconfig.base.json` sets strict mode, `moduleResolution: bundler` (web, shared) and `NodeNext`/bundler (api via tsup). Each package has its own `tsconfig.json`, and `typecheck` is `tsc --noEmit` per package.
- **Shared exports TS source** (`"exports": { ".": "./src/index.ts" }`). Vite consumes it directly. The API bundles it with tsup (`noExternal: ['@oneswasth/shared']`) into `dist/{server,worker,cli,migrate}.js`. Dev runs with `tsx watch`.
- **Biome 2:** formatter plus recommended lint rules, with `noExplicitAny`, `noConsole` (except in the CLI) and import sorting. Ignore generated files (`schema.d.ts`, `openapi.json`, `db/migrations`).
- **Root scripts:** `dev` (api + web in parallel), `build`, `typecheck`, `lint` (`biome ci`), `format`, `test`, `test:int`, `depcruise`, `gen` (openapi + client), `check:drift`, and `db:start|stop|bootstrap|generate|migrate|reset`.
- **Accept:** `corepack pnpm install` works on a clean clone, `pnpm exec node -v` prints v24, and `pnpm lint && pnpm typecheck` pass on the empty skeleton.
- *Checkpoint commit:* "chore: monorepo skeleton".

### WP2 — Shared contracts (≈0.5 d)
- `problem.ts`: a `ProblemCode` Zod enum with `validation_failed`, `not_found`, `unauthorized`, `forbidden`, `clinic_inactive`, `password_change_required`, `stale_version`, `invalid_transition`, `doctor_unavailable`, `duplicate_active_visit`, `rate_limited` and `internal_error`.
- `ProblemSchema` (RFC 9457 fields): `type`, `title`, `status`, `code`, `detail?`, `requestId`, `errors?` (field issues).
- `pagination.ts`:
  - a `PaginationQuery` (`page` ≥ 1, `pageSize` 1–100, default 20)
  - a `paginated(itemSchema)` helper that returns `{ items, page, pageSize, total }`
- `ids.ts`: a `newId()` that wraps UUIDv7 (the `uuid` package, v7) and a `UuidSchema`.
- `api/hello.ts`: a `HelloResponse` with `{ message, env, version }`.
- **i18n resources:**
  - `en` and `hi` JSON per namespace (`common`, `errors`). `errors.json` has one key per `ProblemCode`.
  - `hi` holds the same keys. Values may temporarily repeat the English text, and are marked in `docs` as to-translate (the full Hindi pass is P9).
- **Unit tests:**
  - `hi` and `en` have the same key set.
  - Every `ProblemCode` has an `errors.*` key.
  - Pagination defaults and limits work.
  - `newId()` is v7 and sortable.

### WP3 — API skeleton (≈1–1.5 d)
- **`config/env.ts`:** a Zod schema that fails at boot when something is missing. It covers:
  - `APP_ENV` (`local|staging|prod`), `PORT`, `HOST` (default `::`), `LOG_LEVEL`
  - `DATABASE_URL_API` (transaction pooler, 6543), `DATABASE_URL_WORKER` (session pooler, 5432), `DATABASE_URL_MIGRATE` (session pooler, `app_owner`)
  - `SUPABASE_URL`, `CORS_ORIGINS` (CSV) and `CORS_ORIGIN_PATTERN` (regex for Pages previews)
  - `GIT_SHA?` (falls back to `RAILWAY_GIT_COMMIT_SHA`)
- **`app.ts` `buildApp()`:** Fastify 5 with the `fastify-type-provider-zod` validator and serializer compilers. Plugins are registered in order:
  1. **request-id:** `requestIdHeader: 'x-request-id'`. Missing IDs are generated with UUIDv7, and the ID is echoed in the response header.
  2. **logger:** Pino with `redact` paths for `req.headers.authorization`, cookies, `*.fullName`, `*.mobile*`, `*.body` on patient routes and `*.notes`. A note says to "extend per module".
  3. **security:** `@fastify/helmet`, `@fastify/cors` (allowlist plus pattern), and `@fastify/rate-limit` (global default, with tighter limits per route later).
  4. **errors:**
     - One `setErrorHandler` and `setNotFoundHandler` that always reply `application/problem+json` with `ProblemSchema`.
     - Zod validation errors map to `validation_failed` with field `errors`.
     - `AppError(code, status, detail?)` lives in `lib/errors.ts`.
     - Unknown errors map to `internal_error`, with no stack sent to the client, and are logged server-side.
  5. **swagger:** `@fastify/swagger` with the `jsonSchemaTransform` from the zod provider. The spec is served at `/v1/openapi.json` outside prod. Swagger UI runs only in local.
- **Modules** are registered under the `/v1` prefix. Each module is a Fastify plugin. `system` is the only module in P0:
  - `GET /health` (no prefix, no auth): pings the DB with `select 1` through `db/health.ts` and returns `{ status, db, version }`. A DB failure returns 503.
  - `GET /v1/hello`: returns `HelloResponse`. It is the endpoint the SPA calls.
- **`db/client.ts`:** postgres.js pools.
  - `apiSql` uses `prepare: false` (Supavisor transaction mode) and a small `max`.
  - Drizzle `db` is built over `apiSql`.
  - The file is **importable only by** `src/db/**`, `src/worker.ts`, `src/cli/**` and `src/migrate.ts`, which dependency-cruiser enforces.
- **`db/with-clinic-tx.ts`:**
  ```ts
  export type ClinicCtx = { clinicId: string; userId: string; requestId?: string };
  export function withClinicTx<T>(ctx: ClinicCtx, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.clinic_id', ${ctx.clinicId}, true),
                                  set_config('app.user_id',   ${ctx.userId},   true)`);
      return fn(tx);
    });
  }
  ```
  - Export the `Tx` type. P0 has no caller apart from the tests. P1 wires it to the request context.
- **`db/schema/index.ts`:** `export const app = pgSchema('app')` only. No tables until P1.
- **`drizzle.config.ts`:**
  - `schema: './src/db/schema/*.ts'`, `out: './db/migrations'`, `schemaFilter: ['app']`
  - migrations table in schema `drizzle`
  - URL `DATABASE_URL_MIGRATE`
- **`src/migrate.ts`:** runs `drizzle-orm/postgres-js/migrator`'s `migrate()` (runtime only, so no drizzle-kit is needed in the deploy). It is the Railway pre-deploy command.
- **First migration** (`drizzle-kit generate --custom`, `0000_app_helpers.sql`):
  - `app.current_clinic_id()` returns `nullif(current_setting('app.clinic_id', true), '')::uuid`, `stable`.
  - `app.current_user_id()` is the same, for `app.user_id`.
  - Both are granted `execute` to `app_api` and `app_worker`. P1's RLS policies use them.
- **`worker.ts`:**
  - Starts pg-boss on `DATABASE_URL_WORKER` (schema `pgboss`).
  - Registers a `system.heartbeat` cron (every minute) that logs `worker alive` with the version.
  - Shuts down gracefully on SIGTERM.
  - No business jobs yet (P8).
- **`cli/index.ts`:** `commander` with one command, `db:ping`, which prints the DB role and server version. P1 adds `clinic:create` and the other admin commands. It runs with `pnpm --filter @oneswasth/api cli -- <cmd>`.
- **`server.ts`:** `buildApp()`, then `listen({ host, port })`, with graceful close.
- **OpenAPI generation:**
  - `scripts/gen-openapi.ts` builds the app without listening, calls `app.swagger()` and writes `apps/api/openapi.json` (sorted, stable).
  - Then `openapi-typescript apps/api/openapi.json -o apps/web/src/lib/api/schema.d.ts`.
  - `check:drift` runs `gen` and then `git diff --exit-code` on both files.
- *Checkpoint commit:* "feat(api): fastify skeleton, health, hello, withClinicTx".

### WP4 — Database bootstrap: `app` schema, roles, grants lockdown (≈0.5–1 d)
`apps/api/db/bootstrap/bootstrap.sql` is idempotent (`DO $$ … IF NOT EXISTS …`) and runs as `postgres`, once per environment. Locally, `db:bootstrap` runs it automatically.
- **Roles** (all `NOLOGIN` in SQL; passwords are set out-of-band, see below):
  - `app_owner`: owns schemas `app` and `drizzle`, and runs DDL and migrations. Gets `CREATE` on the database.
  - `app_api`: `NOBYPASSRLS`, with `USAGE` on `app` and DML only.
  - `app_worker`: `NOBYPASSRLS`, with `USAGE` on `app` and DML. Owns schema `pgboss`, so pg-boss can create its tables there.
- **Schemas:** `create schema app authorization app_owner`, `drizzle` (owned by `app_owner`) and `pgboss` (owned by `app_worker`).
- **Lockdown:**
  - `revoke all on schema app from public, anon, authenticated, service_role`.
  - `alter default privileges for role app_owner in schema app revoke all on tables from public, anon, authenticated`.
  - Make sure `app` is **not** in the Data API's exposed schemas, either in `supabase/config.toml` `[api] schemas` or in the dashboard.
- **Default privileges for future tables:**
  - `alter default privileges for role app_owner in schema app grant select, insert, update, delete on tables to app_api, app_worker`, plus usage/select on sequences and execute on functions.
  - Append-only tables get `UPDATE`/`DELETE` revoked per table in the P1+ migrations. Note this in CLAUDE.md.
- **Login passwords:**
  - **Local:** `db:bootstrap` runs `alter role … login password 'dev_…'` with fixed dev passwords that are documented in `.env.example`.
  - **Staging/prod:** the user runs three `ALTER ROLE … LOGIN PASSWORD` statements in the SQL editor, using generated secrets. They never go into git.
- **Pooler usernames** on Supabase are `app_api.<project_ref>` and so on, per Supavisor custom-role format.
- **Local stack:**
  - `supabase init` produces `supabase/config.toml`.
  - `db:start` runs `supabase start -x studio,imgproxy,edge-runtime,logflare,vector,inbucket` for speed. Studio is optional locally and can be re-enabled.
  - Locally, the API connects directly on `54322` with `prepare: false`, so it behaves like the pooler.
  - `db:reset` drops schemas `app`, `drizzle` and `pgboss` cascade, then re-runs bootstrap and migrate.
- **Accept:** on a fresh `supabase start`, `db:bootstrap` and then `db:migrate` succeed twice in a row (idempotent).
- *Checkpoint commit:* "feat(db): app schema, roles, grants lockdown".

### WP5 — Tests: unit + integration harness (≈0.5–1 d)
- **Vitest projects:** `shared` (node), `api-unit` (node), `api-int` (node, `*.int.test.ts`, sequential, globalSetup checks the DB is reachable and fails with "run pnpm db:start && pnpm db:bootstrap && pnpm db:migrate"), and `web` (jsdom + Testing Library).
- **API integration tests for P0:**
  1. `GET /health` returns 200 with `db: 'ok'`, using `app.inject`.
  2. `GET /v1/hello` matches `HelloResponse`, and `x-request-id` is echoed (both provided and generated).
  3. An unknown route returns a 404 problem+json with `code: not_found`. A bad query or body on a test-only route returns 400 `validation_failed` with `errors[]`.
  4. **`withClinicTx`:**
     - Inside the transaction, `current_setting('app.clinic_id')` equals the context.
     - After commit, on the same pool, it is empty (transaction-local, no leak).
     - Two concurrent transactions each see their own clinic.
  5. **Grants and RLS plumbing**, using a probe table that the test creates as `app_owner` and drops in teardown: `app._probe(clinic_id uuid, v text)` with RLS enabled and a policy using `app.current_clinic_id()`.
     - As `app_api` with no context, select returns 0 rows.
     - With clinic A's context, only A's rows come back.
     - `app_api` cannot `CREATE TABLE` in `app`.
     - `anon` and `authenticated` get permission denied on schema `app`.
  6. **Worker smoke:** pg-boss starts against the local DB, and the `pgboss` schema exists and is owned by `app_worker`.
- **Web unit tests:**
  - a Button renders with tokens
  - `HelloPage` renders data through a mocked `openapi-fetch` client
  - i18n switches between `en` and `hi`
- **Deferred:** Playwright E2E is set up in P1 together with login.

### WP6 — Web skeleton, design tokens, base components, i18n (≈1.5 d)
- **App stack:** Vite + React 19 + TypeScript, React Router v7 (library mode, `createBrowserRouter`), and TanStack Query (`QueryClientProvider`, sensible defaults, `refetchOnWindowFocus: true`).
- **Routes:**
  - `/` is `HelloPage`, which calls `GET /v1/hello` and shows the message, env and version, with loading, error and Retry states using the base components.
  - `/dev/components` is a sticker sheet of every base component. It is shown when `import.meta.env.DEV || VITE_SHOW_DEV_ROUTES`.
- **API client:** `lib/api/client.ts` uses `createClient<paths>({ baseUrl: import.meta.env.VITE_API_URL })` from `openapi-fetch`. Problem responses are parsed into a typed `ApiError` (`code`, `requestId`), and the UI shows them through `t('errors.<code>')`.
- **Tailwind v4** via `@tailwindcss/vite`. `styles/tokens.css` holds an `@theme` block generated from `oneswasth_design_system.md`:
  - **Colors:** every token becomes `--color-<name>`: primary, on-primary, containers, surface ramp, outline(-variant), inverse, and success/warning/error/info with their containers.
  - **Radius:** `--radius-sm 4px`, `--radius 8px`, `md 10`, `lg 12`, and full for pills.
  - **Spacing:** `--spacing-gutter-xs/sm/md/lg/xl`, `section` and `page-margin`.
  - **Fonts:** `--font-headline` (Red Hat Display, then Noto Sans Devanagari, then sans-serif), `--font-body` (Commissioner, then Noto Sans Devanagari) and `--font-mono` (Source Code Pro).
  - **Text:** `--text-headline-lg|headline-md|title-md|body-md|body-sm|label-lg|label-sm|mono-sm`, with their line-height, weight and tracking.
  - **Motion:** `--duration-state 100ms`, `--duration-enter 200ms`, `--duration-exit 150ms` and the two easing curves.
  - **shadcn variable bridge:**
    - `--background` maps to surface, `--card` to surface-container-lowest, `--border`/`--input` to outline-variant, `--primary` to primary, `--destructive` to error, and `--ring` to primary-container.
    - Light only, so no `.dark` block.
- **Fonts, self-hosted:** `@fontsource/red-hat-display` (600), `@fontsource/commissioner` (400/500/600), `@fontsource/source-code-pro` (500), `@fontsource/noto-sans-devanagari` (400/500/600) and the `material-symbols` package (outlined only). `<Icon name="…" />` sets `aria-hidden` by default.
- **Base components** (`pnpm dlx shadcn@latest init`, then `add button badge card table alert input dialog`), restyled to tokens:
  - **Button** has `primary | secondary (outline) | ghost | destructive` variants and `md | sm | icon` sizes, with an optional leading icon. Radius 8px, and focus ring tokens.
  - **Badge** is a full-radius pill with `success | warning | error | info | neutral` variants, plus `dot` and `numeric` forms (mono, tabular-nums). Status colours are used only here and in alerts.
  - **Card:** white on surface, with a 1px outline-variant border and no shadow.
  - **Table:** sentence-case headers, hairline row dividers, and a hover state at 100ms.
  - **Alert** has `info | success | warning | error` variants and an optional `action` slot (Retry or Refresh).
  - **Input:** label, helper and error text, with `aria-invalid` and `aria-describedby` wired. Add a `Field` wrapper.
  - **Dialog** (Radix): ambient shadow plus a border, enter at 200ms and exit at 150ms.
- **i18n:**
  - `i18next` + `react-i18next`. Resources are imported from `@oneswasth/shared/i18n`, with namespaces `common` and `errors`, fallback `en`, and the language kept in localStorage (P1 moves it to the user profile).
  - **Typed keys:** `declare module 'i18next' { interface CustomTypeOptions { resources: … } }`, so an unknown key is a compile error.
  - A minimal language switcher sits on `HelloPage`. It becomes part of the app shell in P1.
  - Hard-coded UI strings are forbidden by a CLAUDE.md rule, and Biome has no rule for it. All P0 UI text goes through `t()`.
- **Cloudflare files:**
  - `public/_redirects` has the SPA fallback.
  - `scripts/write-headers.ts` runs after `vite build` and writes `dist/_headers`.
  - The headers are a strict CSP (`default-src 'self'`; `connect-src 'self' $VITE_API_URL $VITE_SUPABASE_URL wss://<supabase-host>`; `img-src 'self' data: blob: <supabase-host>`; `font-src 'self'`; `frame-ancestors 'none'`), plus `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` (camera=self for later uploads).
- **Deferred:** the `supabase-js` client (P1), the PWA (P9) and the app shell and left rail (P1).
- *Checkpoint commit:* "feat(web): SPA skeleton, tokens, base components, i18n".

### WP7 — Guardrails: CLAUDE.md + dependency-cruiser (≈0.5 d)
- **`.dependency-cruiser.cjs` rules** (all `error`):
  1. `no-db-client-outside-db`: nothing under `apps/api/src/modules/**` or `plugins/**` may import `src/db/client.ts`. They use `withClinicTx` or `db/health.ts`.
  2. `module-public-api-only`: `modules/<a>/**` may import `modules/<b>/` only through `modules/<b>/index.ts`.
  3. `shared-is-leaf`: `packages/shared` imports nothing from `apps/*`.
  4. `web-not-api`, `api-not-web`: the web and API apps never import each other.
  5. `no-circular`.
  6. `no-orphans` (warn).
- **Root `CLAUDE.md`** (concise, imperative):
  - **Doc map:** PROJECT_SUMMARY, ROADMAP, ADR, DATA_MODEL, the design system, `docs/plans/`.
  - **Commands:** how to run pnpm through corepack, plus dev, test, test:int, db:*, gen and check:drift.
  - **Request pipeline** in the frozen check order. Backend authorization is authoritative.
  - **Module template:**
    ```
    src/modules/<name>/
      index.ts          # Fastify plugin; the only import other modules may use
      <name>.routes.ts  # routes, Zod schemas from @oneswasth/shared, requireRole(...)
      <name>.service.ts # business rules; every DB call via withClinicTx(ctx, tx => …)
      <name>.repo.ts    # Drizzle queries; ALWAYS filter clinic_id explicitly
    src/db/schema/<name>.ts   # Drizzle tables (app schema), clinic_id + composite FKs
    test/integration/<name>.int.test.ts  # incl. cross-tenant + role cases
    ```
  - **Hard rules:**
    - `withClinicTx` is the only DB entry for routes.
    - The audit event is written in the same transaction.
    - A foreign clinic's ID returns 404, never 403.
    - Creates use client-sent UUIDv7 with `ON CONFLICT (id) DO NOTHING`.
    - Concurrent edits send `expectedVersion`; a mismatch returns 409 `stale_version`.
    - Queue mutations take a `FOR UPDATE` on `doctor_queue_days`.
    - Errors use only `ProblemCode`s.
    - JSON is camelCase and the DB is snake_case.
    - Dates follow the ADR §8 convention (`timestamptz` sent as ISO 8601 UTC, plus the server-computed `clinic_date`).
    - No PHI in logs or realtime payloads.
    - No hard-coded UI strings.
    - The service worker never caches API responses.
    - No hard deletes, and append-only tables have UPDATE/DELETE revoked.
    - The frozen invariants in PROJECT_SUMMARY §4 are requirements.
  - **Definition of done:** typecheck, lint, depcruise and tests are green, `check:drift` is clean, a migration is committed if the schema changed, and the ROADMAP markers are updated.
  - **The patients reference module is built in P3** and becomes the canonical example. Until then, `system` is the only module.

### WP8 — CI (GitHub Actions) + Dependabot (≈0.5 d)
`ci.yml` runs on `pull_request` and on `push` to `main`. Concurrency cancels superseded runs.
- **Job `checks`:**
  1. `actions/checkout`, `pnpm/action-setup` (reads `packageManager`), and `actions/setup-node` (`node-version-file: .node-version`, pnpm cache).
  2. `pnpm install --frozen-lockfile`.
  3. `pnpm lint` (`biome ci`), `pnpm typecheck` and `pnpm depcruise`.
  4. `pnpm test` (unit), then `pnpm check:drift` (OpenAPI and client types).
  5. `pnpm --filter @oneswasth/web build`.
- **Job `integration`** (needs `checks`):
  - Install as above, then `pnpm db:start` (the Supabase CLI from devDeps; Docker is available on `ubuntu-latest`).
  - `pnpm db:bootstrap` and then `pnpm db:migrate` on the fresh DB, which is the migration check. Run bootstrap and migrate a second time to prove idempotency.
  - `pnpm test:int`, then `pnpm db:stop` in an always() step.
- **`dependabot.yml`:** npm (weekly, grouped minor/patch) and github-actions (monthly).
- No GitHub secrets are needed in P0. CI only uses the local stack.
- **Accept:** both jobs are green on the first PR. The user then enables branch protection on `main`, with both checks required.

### WP9 — Cloud environments & first staging deploy (≈1 d, mostly the user's dashboard work)
> **Status (19 Dec 2026):** 🟡 code ready, Supabase staging verified, Railway and Cloudflare deploy deferred. See "Implementation notes".

**Branch model for now:** `main` deploys to **staging**. The `staging`/`main` split with a prod deploy comes in P9 with "Production environment". Write this into ADR §10 as a dated note.

**Claude prepares (code):**
- `apps/api/railway.api.json` sets:
  - build `pnpm install --frozen-lockfile && pnpm --filter @oneswasth/api build`
  - start `node apps/api/dist/server.js`
  - preDeploy `node apps/api/dist/migrate.js`
  - healthcheck `/health`
  - watch paths `apps/api/**`, `packages/shared/**`, `pnpm-lock.yaml`
- `apps/api/railway.worker.json`: the same build, with start `node apps/api/dist/worker.js` and no healthcheck or pre-deploy.
- `.env.example` files for api and web with every key and a comment for each. Local values come from `supabase status`.
- `docs/runbooks/ENVIRONMENTS.md`: the step list below, the env var matrix per env, and how to rotate the role passwords.

**User does (dashboard checklist), with the values handed back as Railway/Cloudflare variables. Never paste secrets into chat:**
1. **GitHub:** create a private repo and push. Optionally enable Dependabot alerts.
2. **Supabase:**
   - Create `oneswasth-staging` and `oneswasth-prod`, both on Free in **ap-southeast-1 (Singapore)**, and store the DB passwords in a password manager.
   - Per project, in Auth: **disable sign-ups**, turn **email confirmations off**, and switch to **asymmetric JWT signing keys** (needed for the P1 JWKS check).
   - Under Data API, confirm that `app` is **not** exposed.
   - In the SQL editor, run `bootstrap.sql`, then the three `ALTER ROLE … LOGIN PASSWORD`.
   - Copy the session and transaction pooler hosts and the project ref, the URL and the publishable (anon) key.
3. **Railway:**
   - Create a project in region **Singapore**, with the GitHub repo as the source.
   - Create the services `api` (config path `apps/api/railway.api.json`) and `worker` (config path `apps/api/railway.worker.json`) in environment `staging`.
   - **Variables:**
     - both services: `APP_ENV=staging` and the three `DATABASE_URL_*` (pooler, `app_api.<ref>` / `app_worker.<ref>` / `app_owner.<ref>`)
     - api only: `SUPABASE_URL`, `CORS_ORIGINS` and `CORS_ORIGIN_PATTERN`
   - Generate a public `*.up.railway.app` domain for `api`.
4. **Cloudflare Pages:**
   - Create a project `oneswasth-web` from the repo, with root = repo root, build `pnpm --filter @oneswasth/web build`, output `apps/web/dist`, and production branch `main`.
   - Env vars: `VITE_API_URL` (the Railway URL), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_APP_ENV=staging`.
   - Previews use the same values.
5. Put the Pages URL and preview pattern (`^https://[a-z0-9-]+\.oneswasth-web\.pages\.dev$`) into the Railway `CORS_*` variables.
6. **Launch track (parallel):** choose a WhatsApp path (the leaning is the Meta Cloud API) and start Meta business verification.

**Accept:**
- Pushing to `main` deploys the api, the worker and the SPA.
- The Pages URL shows "hello" from the Railway API, with no CORS or CSP errors in the console.
- `/health` returns `db: ok` through the pooler as `app_api`.
- The worker logs show the heartbeat every minute.

### WP10 — Close-out (≈0.25 d)
- **ROADMAP:** tick the P0 items and update Current status to "P0 ✅ / P1 next".
- **ADR:**
  - §10: add the branch-model note (main→staging until P9).
  - §1: add the project-local toolchain note (corepack + `devEngines`, Supabase CLI as a devDep).
  - §2: add the bootstrap-vs-migration split for roles.
- **DATA_MODEL:** note the `app.current_clinic_id()` and `app.current_user_id()` helpers.
- Re-read this plan and record any deviations at its bottom, under "Implementation notes".

## 3. Verification (P0 exit checklist)
- [ ] Clean clone: `corepack pnpm install`, then `pnpm exec node -v` prints v24.x. Nothing is installed globally.
- [ ] `pnpm lint && pnpm typecheck && pnpm depcruise && pnpm test && pnpm check:drift` all pass.
- [ ] `pnpm db:start && pnpm db:bootstrap && pnpm db:migrate && pnpm test:int` passes, including the RLS, grants and `withClinicTx` isolation tests.
- [ ] `pnpm dev`: `localhost:5173` shows hello from the API, `/dev/components` renders every base component in OneSwasth tokens, and the en/hi toggle works.
- [ ] Deliberately importing `db/client` from a module makes `depcruise` fail (check it once, then revert).
- [ ] CI is green on a PR (both jobs).
- [ ] Staging: the SPA on `*.pages.dev` shows hello from `*.up.railway.app`, `/health` is ok, and the worker heartbeat is in the logs.
- [x] The ROADMAP and ADR are updated (WP10).

## 4. Risks & mitigations
| Risk | Mitigation |
|---|---|
| `devEngines.runtime` download not supported by the pinned pnpm | Fall back to `useNodeVersion`, or run Node 22 locally while CI and Railway use 24 (document whichever happens) |
| Supavisor rejects custom roles or the username format | Verify with `cli db:ping` against staging early in WP9. As a fallback, connect as `postgres` for migrations only, but keep `app_api` for the API |
| pg-boss in session-pooler mode | Session mode supports LISTEN and advisory locks. The worker smoke test runs against staging in WP9 |
| Supabase Free project pauses after a week idle | Documented in the runbook: resume it from the dashboard |
| Railway monorepo builds pick up the wrong package | Config-as-code files with explicit build and start commands and watch paths |
| Cloudflare build Node/pnpm version | `.node-version` plus `packageManager`. Set `NODE_VERSION` and `PNPM_VERSION` env vars in Pages if they're needed |
| Library major versions drift (Zod 4 and zod provider, Drizzle) | Pin exact versions at install, and check `fastify-type-provider-zod` compatibility with the chosen Zod major before writing schemas |

## 5. Explicitly out of scope (moves to later phases)
- Clinic, user and membership tables, the auth middleware, login, and the CLI admin commands: **P1**
- The app shell and left rail: **P1**
- Playwright: **P1**
- Realtime: **P4**
- pg-boss business jobs: **P8**
- The PWA: **P9**
- Sentry error tracking (API, worker and web): **post-MVP**. No DSN, SDK or Sentry projects in P0. The error handler logs server-side instead.
- The prod app deploy, uptime monitor and the Supabase Pro upgrade: **P9**
- Custom domains: before the pilot

## Implementation notes
_Record deviations from this plan here during implementation._

- **WP1:** root scripts call `corepack pnpm …` instead of `pnpm …`, because there is no global pnpm on PATH inside scripts. Corepack's default pnpm (12.x) was broken locally, so `packageManager` is pinned to `pnpm@10.34.10`. Installed: TypeScript 7.1.2, Biome 2.6.11 (`preset: recommended`), dependency-cruiser 18.9.1, Vitest 5.1.2, supabase CLI 3.7.0. `pnpm exec node -v` prints v24.24.0. The `web` Vitest project is added in WP6 and `api-int` in WP5.
- **WP2:** zod 4.6.7 and uuid 14.0.3, pinned exact. `fastify-type-provider-zod` 7.0.0 needs zod >=4.1.5, so it is compatible. `@oneswasth/shared` also exports `./i18n` (resources) alongside `.`. Shared tests live in `packages/shared/test/`. The 12 `hi/errors.json` values are English placeholders, to be translated in P9. Root `package.json` is now `"type": "module"`.
- **WP3:**
  - **TypeScript pinned to 6.0.3** (root devDependency, was 7.1.2). TS 7 is the native compiler and has no JS API, so `openapi-typescript` crashed. Revisit when it supports TS 7.
  - **Engine check during install:** `tsup` 9 needs Node ≥22.18, but the pnpm process runs on the machine's Node 22.14. The deps were added with `--config.engine-strict=false`. Scripts themselves run on Node 24 via `devEngines`. Plain `pnpm install` from the lockfile is unaffected. If it complains, use the same flag. This goes away if the machine's Node is upgraded.
  - **Env split per entrypoint:** `loadApiEnv`, `loadWorkerEnv` and `loadMigrateEnv`. Each requires only its own `DATABASE_URL_*` instead of one schema requiring all three. The Railway services can still have all three set (api needs MIGRATE for pre-deploy).
  - **Request-id:** inbound `x-request-id` is reused only if it matches `[A-Za-z0-9._-]{1,128}`, otherwise a UUIDv7 is minted (log-injection guard).
  - **Logger redaction:** pino/fast-redact has no partial wildcards, so `*.mobile*` became explicit `*.mobile` and `*.mobileNumber`. The `*.body` rule was dropped because Fastify doesn't log bodies. Extend per module.
  - **Not yet run (needs Docker/Supabase, covered in WP4/WP5):** `0000_app_helpers.sql` against a DB, `withClinicTx`, the worker (pg-boss 12), `cli db:ping`, `/health` returning `db: ok`. `apps/api/openapi.json` and `apps/web/src/lib/api/schema.d.ts` are generated and committed. `check:drift` needs git commits to be meaningful.
  - Local dev DB passwords in `apps/api/.env.example` are `dev_app_api_pw` / `dev_app_worker_pw` / `dev_app_owner_pw`. WP4's bootstrap must set exactly these.
- **WP4:**
  - **Config file is `supabase/config.jsonc`** (Supabase CLI 3.7.0 no longer generates `config.toml`). `[api] schemas` is the default `public, graphql_public`, so `app` is not exposed. Do not add it.
  - **`db:bootstrap` / `db:reset`** are `apps/api/scripts/db-bootstrap.ts` and `db-reset.ts` (postgres.js, no psql needed). They refuse any non-local host. `bootstrap.sql` itself has no passwords. Dev passwords are set by the script only.
  - **`bootstrap.sql` also does `GRANT app_owner, app_worker TO CURRENT_USER WITH SET TRUE`**, so `postgres` can create schemas owned by those roles on Supabase, where `postgres` isn't a true superuser. It also revokes default `EXECUTE` from PUBLIC on functions that `app_owner` creates.
  - **pg-boss needs `createSchema: false`.** Its `CREATE SCHEMA IF NOT EXISTS` fails with `permission denied for database` for a role without database-level `CREATE`. Bootstrap already creates and owns the schema. Keep `app_worker` without `CREATE ON DATABASE`.
  - **Env:** empty strings count as unset (`GIT_SHA=` in `.env` made the version `""`).
  - **Verified locally:** bootstrap and migrate ran twice with no errors, and `db:reset` works. `cli db:ping` works as all three roles. `app_api` can't create in `app` or read `drizzle`, and `anon`, `authenticated` and `service_role` have no `USAGE` on `app`. `/health` returns `db: ok`. The worker's pg-boss owns 13 tables in `pgboss`, the heartbeat logs every minute, and SIGTERM shuts it down. The `docs` route and `-x` exclusions in `db:start` both worked with the current CLI. The local Postgres is 17.12.
- **WP7:** `dependency-cruiser` rules and `CLAUDE.md` are committed. `depcruise` reports no violations (79 modules, 108 dependencies).
- **WP8:** `.github/workflows/ci.yml` (jobs `checks` and `integration`, as in the spec) and `.github/dependabot.yml` (npm weekly with minor and patch grouped, github-actions monthly) are committed.
  - Local verification on 19 Dec 2026: `lint`, `typecheck`, `depcruise`, `test` (23 tests) and `check:drift` pass. `test:int` was run later with Docker and local Supabase, and it passes (see the integration fix below).
  - **First CI run failed in `integration`:** `db:migrate` exited because CI has no `apps/api/.env`, so `APP_ENV` and `DATABASE_URL_MIGRATE` were unset. Fixed in `ci.yml`: a step generates random DB passwords on every run (masked, passed to later steps via `GITHUB_ENV`). `db-bootstrap.ts` reads them from `PW_APP_OWNER` / `PW_APP_API` / `PW_APP_WORKER`, and falls back to the local dev values when they are unset. No password is hardcoded in the workflow. Reproduced locally with no env overrides from `.env`: bootstrap and migrate ran twice, and `test:int` passed (16 tests).
  - **CI green on GitHub:** both jobs passed on the fix PR (`fix/ci-integration-env`). The WP8 acceptance step is met. Branch protection on `main` requires both checks.
  - **History rewrite (19 Dec):** the Claude co-author trailers were removed from `109b5c7`, `c5a889b` and `697758b`, and `main` was force-pushed (`697758b` → `751b6ee`). The three Dependabot branches created from the old `main` were deleted.
  - **Dependabot:** its first run (19 Dec, 07:40 UTC) proposed three major bumps: `actions/checkout` 4 → 7, `actions/setup-node` 4 → 7, `pnpm/action-setup` 4 → 6. They were closed by deleting the branches. The workflows still pin `@v4`. Decide whether to ignore semver-major updates or to take the bumps one at a time, each checked against CI.
- **WP9 (partial, 19 Dec 2026):**
  - **Committed:** `apps/api/railway.api.json` and `railway.worker.json`, both `.env.example` files, and `Docs/runbooks/ENVIRONMENTS.md` (the plan said `docs/runbooks/`, but the repo folder is `Docs/`; renamed to `docs/` in the cleanup). The ADR §10 branch-model note is written. `VITE_SUPABASE_ANON_KEY` and `VITE_APP_ENV` were added to the web env typings.
  - **Supabase staging verified from a laptop** (session pooler, port 5432), using a temporary gitignored env file that was then deleted:
    - `cli db:ping` as `app_api.<ref>` connected (PostgreSQL 17.12), so Supavisor accepts the custom role names.
    - `migrate` as `app_owner.<ref>` applied the migrations.
    - The worker as `app_worker.<ref>` started, logged the heartbeat and shut down cleanly on SIGTERM, so pg-boss works in session-pooler mode.
  - **Gotcha hit twice:** a wrong role in a connection URL. First `DATABASE_URL_MIGRATE` connected as `app_worker` (`permission denied for database postgres` on `CREATE SCHEMA drizzle`). Then `DATABASE_URL_WORKER` had the wrong role (`permission denied for schema pgboss`). Each URL needs its own role and password. The runbook now says so.
  - **Deferred:** the Supabase prod project, the Railway project (`api` and `worker`), Cloudflare Pages, the `CORS_*` variables and the WP9 accept checks (Pages shows hello from Railway, `/health` through the pooler, worker heartbeat in Railway logs). Do the deploy before P1 login work finishes, and no later than P2.
  - **Not yet confirmed on staging:** the Supabase Auth settings (sign-ups off, email confirmations off, asymmetric JWT keys) and that `app` is not exposed in the Data API. Check them in the dashboard.
- **WP10 (19 Dec 2026):**
  - **ADR:** §1 has the toolchain note, §2 has the bootstrap-vs-migrations split, and §10 already had the branch-model note (from WP9). **DATA_MODEL:** the `app.current_clinic_id()` / `app.current_user_id()` helpers are noted under Conventions. **ROADMAP:** P0 is marked ✅ with the deploy caveat, and P1 is next.
  - **Exit checklist, re-run:** `lint`, `typecheck`, `depcruise` (79 modules), `test` (23) and `check:drift` pass, and `pnpm exec node -v` prints v24.24.0. The integration, `pnpm dev` and deliberate-`db/client`-import checks were done in earlier WPs and not re-run here. The clean-clone install was not re-run.
  - **Still open from P0 (not met):** the staging deploy items (Pages shows hello from Railway, `/health` through the pooler, worker heartbeat in Railway logs), the Supabase prod project, and the staging Auth settings and Data API exposure checks. Tracked in the WP9 notes above.
  - **Deviation:** the plan says P0 → "✅", but the exit criterion "deploys from `main` to staging" is deferred, so the ROADMAP says "done except the cloud deploy".

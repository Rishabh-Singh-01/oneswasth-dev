# Backend (`BE-`)

`apps/api`: Fastify + Drizzle + Postgres (Supabase). The module template and the request pipeline are in `CLAUDE.md` and ADR §2; this file makes the layer responsibilities precise. The `patients` module is the canonical example to copy.

## Layers

### BE-LAYER-1 · Routes are HTTP only  `[review]`
**Rule.** A route declares `config.access`, wraps its schema in `guardedSchema`, calls one service function (or, for a fixed multi-step flow, a short sequence of them) and returns the result. No DB access, no business rules, no `try/catch`.
**Why.** HTTP concerns change for different reasons than business rules; keeping them apart keeps the rules testable without Fastify.
**Do / Don't.**
```ts
async (req) => updateLanguage(req.ctx, req.auth, req.body.preferredLanguage) // Do
async (req) => { const row = await db.select()...; if (!row) ...; }           // Don't
```
**Exceptions.** `account.routes.ts` composes two service calls for `POST /me/password` because step 1 (GoTrue) must run outside the DB transaction (BE-TX-2).

### BE-LAYER-2 · One service function per use case  `[review]`
**Rule.** A service exports one function per use case, named with a domain verb (`registerPatient`, `markConsulting`; not `updateVisit2`). It owns the transaction (`withClinicTx`), the domain rules, the `recordAudit` call and the mapping to the response (`to<Entity>Response`). Signature: `(ctx, input, deps?)`.
**Why.** A use case is the unit that business, audit and tests all talk about.
**Do / Don't.** `registerPatient(ctx, input)` / a `PatientService` class with a dozen loosely related methods.
**Exceptions.** none.

### BE-LAYER-3 · External clients are injected  `[review]`
**Rule.** A service that needs an external client (GoTrue, WhatsApp, storage) receives it as a dependency through the plugin factory, as `accountRoutes(deps)` does. Do not construct clients inside a service.
**Why.** Tests substitute the client without module mocking.
**Do / Don't.** `accountRoutes({ auth })` / `import { auth } from "../../lib/supabase-auth"` inside a service.
**Exceptions.** none.

### BE-LAYER-4 · Repos are queries only  `[depcruise: module-queries-in-repos, module-index-hides-repos]`
**Rule.** Only `*.repo.ts` files use the tables (types may be imported anywhere), and a module's `index.ts` never exports a repo function. A repo function takes `tx` first, filters `clinic_id` explicitly, and returns rows or `undefined`. It never throws `AppError` and never imports another module's repo.
**Why.** Tenancy is enforced twice (explicit filter plus RLS); the repo is the place the explicit one lives.
**Do / Don't.** `selectPatient(tx, clinicId, patientId)` returning `undefined` / a repo that throws `not_found`.
**Exceptions.** none.

### BE-LAYER-5 · Only `withClinicTx` for routes  `[depcruise: no-db-client-outside-db, admin-tx-cli-only]`
**Rule.** Routes reach the DB only through `withClinicTx`. `withAdminTx` / `withAdminLookupTx` are for platform services and the CLI. Modules never import `db/client.ts`.
**Why.** `withClinicTx` sets the tenant context that RLS depends on.
**Do / Don't.** See `CLAUDE.md` hard rules.
**Exceptions.** none.

## Naming of functions

### BE-NAME-1 · Verb vocabulary  `[review]`
**Rule.**
- Service: `get*` returns the entity or throws `not_found` (only in the service); `find*` returns `T | undefined`; `list*` returns a page; `create*`, `update*`, then domain verbs for transitions.
- Repo: names mirror SQL: `select*`, `insert*`, `update*`.
**Why.** The verb tells the caller what happens when nothing is found.
**Do / Don't.** `getPatient` throws; `findPatient` does not / a `getPatient` that returns `undefined`.
**Exceptions.** none.

## Transactions

### BE-TX-1 · One short transaction per use case  `[review]`
**Rule.** One `withClinicTx` per use case. Keep it short: no waiting on slow work inside it. `db/tx-context.ts` ends a statement after 10 s and a wait for a lock after 5 s; both answer 503 `service_unavailable`.
**Why.** Long transactions hold locks and connections (the pooler is small).
**Do / Don't.** Load, decide, write, audit in one transaction; do mapping after it returns.
**Exceptions.** none.

### BE-TX-2 · No network calls inside a transaction  `[review]`
**Rule.** No calls to GoTrue, WhatsApp, storage or any other service inside `withClinicTx`. Do them before or after, or through the worker/outbox (ADR §6).
**Why.** A slow or failing upstream would hold a DB transaction open, and a rollback cannot undo the call.
**Do / Don't.** Call GoTrue, then open the transaction to record the result (see `changePasswordInAuth` then `markPasswordChanged`).
**Exceptions.** `resetPassword` (CLI) calls GoTrue inside its transaction on purpose, so that a failed call rolls the forced password change and its audit row back.

### BE-TX-3 · Lock in a documented order  `[review]`
**Rule.** Queue mutations take `FOR UPDATE` on `doctor_queue_days` first, then on rows below it. The full order is in `CLAUDE.md` and ADR §3; follow-ups come last. Each aggregate documents its order next to its service.
**Why.** A fixed order prevents deadlocks (ADR §3).
**Do / Don't.** Lock the queue day, then the visit / lock the visit and then the queue day.
**Exceptions.** none.

### BE-TX-4 · Audit in the same transaction  `[test: audit.int.test.ts]`
**Rule.** Every state change calls `recordAudit(tx, ctx, …)` in the same transaction as the change.
**Why.** Change and audit commit or fail together.
**Do / Don't.** See `updateLanguage` in `account.service.ts`.
**Exceptions.** none.

## Database

### BE-DB-1 · Table shape  `[review]`
**Rule.** Tables are plural snake_case. Each has `id uuid` (UUIDv7, client-sent on creates), `clinic_id`, `created_at`, `updated_at`, and `version int` where rows are edited concurrently. Foreign keys that stay inside a clinic are composite on `(clinic_id, id)`.
**Why.** The same shape everywhere makes RLS and repo code uniform.
**Do / Don't.** Follow `apps/api/src/db/schema/platform.ts`.
**Exceptions.** Platform tables with no clinic (`clinics` itself).

### BE-DB-2 · Constraint names  `[review]`
**Rule.** `<table>_<cols>_idx`, `_key` (unique), `_fkey`, `_check`.
**Why.** Error mapping and migrations can rely on predictable names.
**Do / Don't.** `patients_clinic_id_mobile_e164_key`.
**Exceptions.** none.

### BE-DB-3 · No hard deletes  `[test: grants-rls.int.test.ts]`
**Rule.** State changes through status columns. Append-only tables (audit) have UPDATE and DELETE revoked.
**Why.** Clinical and audit data must stay reconstructable.
**Do / Don't.** `archived_at` or a `status` transition / `DELETE FROM patients`.
**Exceptions.** Local test cleanup.

### BE-DB-4 · RLS and grants live with their table  `[test: platform-rls.int.test.ts]`
**Rule.** The migration that creates a tenant table also enables RLS and creates its policies and grants.
**Why.** A table without RLS for a moment is a tenancy hole.
**Do / Don't.** `0002_platform_rls.sql` is the pattern.
**Exceptions.** none.

## Migrations (`apps/api/db/migrations/`)

### BE-MIG-1 · Generated, descriptive, forward-only  `[review]`
**Rule.** Create migrations with `db:generate` and give them a descriptive name (`0005_clinic_settings.sql`). One concern each. Forward-only.
**Why.** Reviewable and replayable history.
**Do / Don't.** One migration per change / a migration that adds a table and backfills data.
**Exceptions.** none.

### BE-MIG-2 · Never edit a merged migration  `[review]`
**Rule.** Once merged, a migration is immutable; fix forward with a new one. A data backfill goes in its own migration.
**Why.** Staging and production already ran it; editing it makes environments diverge.
**Do / Don't.** `0006_fix_…` / editing `0005`.
**Exceptions.** none.

## Queries

### BE-QRY-1 · Select explicit columns  `[review]`
**Rule.** Response queries list their columns. No `SELECT *` into responses.
**Why.** A new column must never leak by accident.
**Do / Don't.** `tx.select({ id: patients.id, fullName: patients.fullName })` / `tx.select().from(patients)` returned as-is.
**Exceptions.** Internal reads where the whole row is used in the service.

### BE-QRY-2 · Bounded lists, no N+1  `[review]`
**Rule.** Every list has a `limit`. Load related rows in batches (`inArray`), not one query per row.
**Why.** Unbounded lists and N+1 are the usual cause of slow endpoints.
**Do / Don't.** One `inArray` query for visits of a page of patients / a query inside `.map`.
**Exceptions.** none.

### BE-QRY-3 · Index every list filter and sort  `[review]`
**Rule.** Each filter or sort column on a list endpoint has an index; name it in the PR with `EXPLAIN` output (PERF-API-2).
**Why.** A missing index shows up only with real data.
**Do / Don't.** See PERF-API-2.
**Exceptions.** Tables that stay tiny (settings).

## Errors

### BE-ERR-1 · Only `AppError` with a catalog code  `[tsc]`
**Rule.** Throw `new AppError(code, { detail })` with a `ProblemCode` from `@oneswasth/shared`. The status comes from `PROBLEMS` in `lib/errors.ts`; a new code needs a status and a title there.
**Why.** One shape for every error response.
**Do / Don't.** `throw new AppError("stale_version")` / `reply.code(409).send({ error: "stale" })`.
**Exceptions.** none.

### BE-ERR-2 · One place maps database errors  `[review]`
**Rule.** Postgres unique and foreign-key violations are mapped to problem codes in one helper, `apps/api/src/lib/db-errors.ts`, (`mapDbError`). Timeouts (Postgres `57014` and `55P03`, or an unreachable GoTrue) are mapped to 503 `service_unavailable` in `plugins/errors.ts` and logged. Never map them ad hoc.
**Why.** Constraint names are an implementation detail; one mapper keeps messages consistent.
**Do / Don't.** `mapDbError(e)` in the service / `if (e.code === "23505")` in a route.
**Exceptions.** none.

### BE-ERR-3 · `detail` is English, developer-facing, PHI-free  `[review]`
**Rule.** `detail` is for developers. The UI translates by `code`. No names, mobile numbers or notes in `detail`.
**Why.** Problem bodies reach logs and error reporters.
**Do / Don't.** `{ detail: "mobile already registered in this clinic" }` / `{ detail: "Asha Verma 98765… exists" }`.
**Exceptions.** none.

## Logging and audit

### BE-LOG-1 · Structured, level-appropriate, PHI-free  `[review]` (the query string is covered by `[test: security.test.ts]`)
**Rule.** Use `req.log` or the module logger only (`lib/logger.ts`); log objects like `{ event: "visit.marked_consulting", visitId }`. Levels: `error` needs action, `warn` means degraded or retried, `info` marks lifecycle events, `debug` is local only. Never log bodies or PHI; the redaction list in `logger.ts` is a safety net, not permission. A new free-text field of a contract is either redacted in `lib/logger.ts` or listed as safe in `log-redaction.test.ts`, which fails otherwise.
**Why.** Logs outlive the database row and are read by more people.
**Do / Don't.** IDs only / `req.log.info({ body: req.body })`.
**Exceptions.** none.

### BE-AUDIT-1 · Action names and diffs  `[test: audit-diff.test.ts]`
**Rule.** Audit actions are `entity.past_tense_verb` (`patient.created`, `visit.marked_consulting`). `before` and `after` hold the changed fields only (`audit.diff.ts`).
**Why.** A consistent vocabulary makes the audit trail searchable.
**Do / Don't.** `user.updated` with `{ preferredLanguage }` / `UPDATE_USER` with the whole row.
**Exceptions.** none.

## Config and jobs

### BE-CFG-1 · Env is read in one place  `[biome: style/noProcessEnv]`
**Rule.** Environment variables are read only through `apps/api/src/config/env.ts` (and `packages/shared/src/env.ts`). Never read `process.env` elsewhere.
**Why.** One validated config object; no surprise variables.
**Do / Don't.** `config.databaseUrl` / `process.env.DATABASE_URL` in a service.
**Exceptions.** Scripts, the CLI bootstrap and tests (Biome override).

### BE-JOB-1 · Idempotent worker jobs  `[review]`
**Rule.** Handlers are idempotent and keyed by a job id, so retries are safe. Payloads carry IDs, never PHI.
**Why.** Jobs run at least once.
**Do / Don't.** Check "already sent" by job id / send unconditionally.
**Exceptions.** none.

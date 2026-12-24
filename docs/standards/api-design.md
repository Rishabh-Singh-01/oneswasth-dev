# API design (`API-`)

The HTTP contract. It extends ADR §8; where they differ, the ADR wins and this file is fixed.

## Resources and methods

### API-RES-1 · Plural kebab-case nouns  `[review]`
**Rule.** Resources are plural kebab-case nouns: `/v1/patients/{patientId}`, `/v1/queue-days/{queueDayId}/entries`. Nest at most one level, and only for ownership. Path parameters are named `<entity>Id`.
**Why.** Predictable URLs; deep nesting couples clients to the hierarchy.
**Do / Don't.** `/v1/visits/{visitId}` / `/v1/clinics/{c}/patients/{p}/visits/{v}` (the clinic comes from the session).
**Exceptions.** none.

### API-METH-1 · Method semantics  `[review]`
**Rule.**
- `GET` reads.
- `POST` creates with a client-sent UUIDv7 `id` in the body. It returns 201; a replay returns 200 with the existing row (`ON CONFLICT (id) DO NOTHING`, then re-select).
- `PATCH` is a partial update and carries `expectedVersion`.
- No `PUT`. No `DELETE`: soft changes are commands (`…/archive`).
**Why.** Retries on flaky clinic networks must be safe.
**Do / Don't.** `POST /v1/patients` with `{ id, … }` / a server-generated id on create.
**Exceptions.** none.

### API-METH-2 · Transitions are command sub-resources  `[review]`
**Rule.** State changes are `POST /v1/visits/{visitId}/start-consulting` with `expectedVersion`. A disallowed transition returns 409 `invalid_transition`; a stale version returns 409 `stale_version`.
**Why.** A transition has rules and side effects; `PATCH { status }` hides them.
**Do / Don't.** `POST …/start-consulting` / `PATCH { status: "consulting" }`.
**Exceptions.** none.

### API-VER-1 · Concurrent edits use `expectedVersion`  `[test: integration suites]`
**Rule.** Any edit that can race sends `expectedVersion`; a mismatch is 409 `stale_version`.
**Why.** Two front-desk users can edit the same record.
**Do / Don't.** Compare in the `UPDATE … WHERE version = $expected` and check the row count.
**Exceptions.** Own-account preferences.

## Status codes

### API-STATUS-1 · Use the catalog  `[tsc]`
**Rule.** Every error status comes from `PROBLEMS`.

| Status | Use | Code |
|---|---|---|
| 200 | Read, update, create replay | none |
| 201 | Created | none |
| 204 | Success without a body | none |
| 400 | Invalid input | `validation_failed` |
| 401 / 403 | Pipeline: not signed in / not allowed | `unauthorized`, `forbidden`, … |
| 404 | Not found, **including another clinic's id** | `not_found` |
| 409 | `stale_version`, `invalid_transition`, domain conflicts | per code |
| 422 | Valid shape, semantic failure (`weak_password`) | per code |
| 429 | Rate limited | `rate_limited` |
| 503 | Dependency down / subscription state | `service_unavailable` |

**Why.** Clients map codes to messages; inventing statuses breaks that.
**Do / Don't.** A foreign clinic's resource is 404, never 403.
**Exceptions.** none.

## Lists

### API-LIST-1 · Cursor pagination  `[test: packages/shared/test/shared.test.ts]`
**Rule.** `?cursor=&limit=` (default 50, max 100) → `{ items, nextCursor? }`; `nextCursor` is omitted on the last page. The cursor is an opaque base64url encoding of the sort key plus `id` (UUIDv7 sorts by time). Contracts: `CursorQuery` and `cursorPage` in `packages/shared/src/pagination.ts`. Encode/decode live in `apps/api/src/lib/cursor.ts`. `decodeCursor(cursor, sortKeySchema)` checks the sort key, because a cursor comes from the client like any other input; a bad one is a 400.
**Why.** Stable under concurrent inserts on busy queues, and no `OFFSET` cost.
**Do / Don't.** `{ items: [...], nextCursor: "…" }` / `{ items, page, pageSize, total }`.
**Exceptions.** none.

### API-LIST-2 · Fixed sort, explicit filters  `[review]`
**Rule.** Each endpoint has one documented sort; no client-chosen sort in the MVP. Filters are named query parameters validated by Zod. No `total` unless a screen needs it; then add a separate `…/count` endpoint.
**Why.** A fixed sort makes the keyset index and cursor simple.
**Do / Don't.** `?status=waiting` / `?filter=status:waiting`.
**Exceptions.** none.

## Contracts and fields

### API-NAME-1 · Contract names  `[review]`
**Rule.** In `packages/shared/src/api/<module>.ts`: `<Entity>`, `Create<Entity>Request`, `Update<Entity>Request`, `<Entity>ListQuery`, `<Entity>ListResponse`, `<Command>Request`. One file per API module.
**Why.** The web client and the API read the same names.
**Do / Don't.** `ChangePasswordRequest` (existing) / `PasswordChangeBody`.
**Exceptions.** none.

### API-FIELD-1 · Absent means omitted  `[review]`
**Rule.** Absent values are omitted in responses (`.optional()`); never `""` or a fake default. In PATCH bodies an omitted field means unchanged and `null` clears it (`.nullable().optional()` where clearing is allowed).
**Why.** One meaning per representation.
**Do / Don't.** `...(user.email ? { email: user.email } : {})` as in `toMeResponse`.
**Exceptions.** none.

### API-FIELD-2 · Strict, trimmed input  `[review]`
**Rule.** Request bodies are `z.strictObject` so a typo fails as `validation_failed`. Strings are trimmed in the schema. Enums come from shared `domain/`. JSON is camelCase; the DB is snake_case.
**Why.** A silently ignored field is a bug nobody sees.
**Do / Don't.** `z.strictObject({ fullName: z.string().trim().min(1) })`.
**Exceptions.** Third-party webhook bodies (parse the fields you need, tolerate the rest).

### API-FIELD-3 · Timestamps  `[review]`
**Rule.** Instants are ISO 8601 UTC. Calendar days are the server-computed `clinicDate` (`YYYY-MM-DD`). See ADR §8 and DOM-DATE-1.
**Why.** One timezone rule for the whole system.
**Do / Don't.** `{ createdAt, clinicDate }` / local time strings.
**Exceptions.** none.

## Evolution and safety

### API-EVO-1 · Additive only inside `/v1`  `[ci]` `check:drift`
**Rule.** Inside `/v1` only add. Removing or renaming a field needs an ADR entry. `check:drift` flags any change to `openapi.json` / `schema.d.ts` that was not regenerated.
**Why.** The web app and the service worker cache can be older than the API.
**Do / Don't.** Add an optional field / rename `fullName` to `name`.
**Exceptions.** none.

### API-PHI-1 · No PHI in paths or query strings  `[review]`
**Rule.** Search by name or mobile uses `POST …/search` with a body, never `?q=`.
**Why.** URLs end up in logs, proxies and browser history.
**Do / Don't.** `POST /v1/patients/search { query }` / `GET /v1/patients?mobile=98765…`.
**Exceptions.** none.

### API-ROUTE-1 · Every route declares its access  `[test: roles.int.test.ts]`
**Rule.** Each `/v1` route sets `config: { access }` and uses `guardedSchema`. Each has a row in the role matrix, and each route with a path parameter has a cross-tenant fixture (`cross-tenant.int.test.ts`) or a reasoned `NO_TENANT_RESOURCE` entry.
**Why.** An undeclared route would skip the pipeline.
**Do / Don't.** A route without `access` fails app boot.
**Exceptions.** none.

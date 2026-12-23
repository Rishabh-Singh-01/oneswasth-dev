# OneSwasth — P1 platform core plan: tenancy, auth, audit

> **Phase:** P1 — Platform core · **Estimate:** 10–11 dev-days (ROADMAP says 1.5–2 wk; this is at the top of that range) · **Status:** ✅ built 19 Dec 2026 (WP0 to WP10 committed on the branch). Still owed before the PR merges: the manual M1 walk-through (§4), CI green on the PR, and a visual UI-parity pass (see "Deviations and open items"). Cloud deploy is deferred to before P4. The post-P1 security review, refactor and cleanup is `docs/plans/P1_HARDENING.md` (same branch and PR).
> **Branch:** `feat/p1-platform-core` (one branch, one commit or more per work package, one PR at the end)
> **Sources of truth:** `ARCHITECTURE_DECISIONS.md` (ADR) §2, §4, §8, §9, §11, `DATA_MODEL.md` §1 and §9, `PROJECT_SUMMARY.md` §4, §6 and §7, `CLAUDE.md`, the wireframes `auth_login`, `auth_inactive_clinic_access` and `doctor_profile_account`.
> **Exit (M1, adjusted):** a clinic created with the CLI, staff who can log in and see their role's empty nav, and an inactive clinic that is blocked. A cross-clinic ID-tampering test fails as expected. All of it is shown **locally and in CI**. The staging deploy is deferred (see §1).

## 0. Ground rules

- **One branch:** `feat/p1-platform-core`, cut from an up-to-date `main` (already created). Commit at the end of each WP. Push and open the PR **only after asking the user**.
- **Commits have the user as sole author.** No Claude co-author trailers. This is the user's standing preference and overrides the default attribution.
- **No global installs.** Run everything through `corepack pnpm`. New deps go in the package that imports them. If a version is used by more than one package, it goes in `catalog:`.
- **Every WP ends green** on `lint`, `typecheck`, `depcruise`, `knip`, `test` and `check:drift`. From WP2 on, also run `test:int` (Docker + local Supabase).
- **`openapi.json` changes on purpose in P1** (new `/v1/me*` routes). Regenerate it with `corepack pnpm gen` and commit it with the routes that changed it.
- The CLAUDE.md hard rules apply in full: `withClinicTx` only, audit in the same transaction, 404 for a foreign clinic's ID, client UUIDv7 creates, `ProblemCode`s only, camelCase JSON, no PHI in logs, i18n `en` + `hi` together, no hard deletes.
- If an item turns out larger or riskier than described, write it in *Implementation notes*. Then either take the smallest safe option or ask. Don't expand the scope.

## 1. Decisions taken (19 Dec 2026, with the user)

| Topic | Decision |
|---|---|
| **Multiple roles in one clinic** | **Any combination is supported.** A user can hold several memberships (one per role) **in one clinic**. The MVP allowlist (`ALLOWED_ROLE_SETS`) is the single roles plus **owner + doctor**, and the CLI rejects role sets outside it. Extending the list is a shared-code change only. The API checks "has any of these roles". The rail shows the doctor section, then an owner "Clinic setup" section. One clinic per user still holds. |
| **Session policy** | A Supabase access token (1h) with refresh, plus a **client-side idle timeout of 2 hours**. Activity is user input or a user-triggered API call. Background polling and realtime don't count. There is **no absolute cap** in the MVP. It signs out and shows the "session expired" login state. Logout always clears the TanStack cache and app storage. |
| **Acting role on writes** | **Decided 19 Dec 2026: not in the MVP.** The client sends no acting role. Authorization is "has any of these roles" and the audit row stores the full `actor_roles[]`. If a feature later needs the capacity, the server derives it from the route (intersection of `access.roles` and held roles). |
| **Cloud deploy** (Railway, Cloudflare Pages, Supabase prod) | **Still deferred.** P1 code doesn't need staging. The ROADMAP deadline moves from "before P1 login work finishes" to **"before P4"**, because M2's exit runs on staging. The M1 "deployed app" part becomes local + CI. |
| **Playwright E2E** | **Deferred** (P4 at the earliest). The **API integration tests stay** and grow (pipeline, roles, cross-tenant), as CLAUDE.md requires. |

**Technical decisions taken in this plan** (record them in the ADR and DATA_MODEL in WP10):

| Topic | Decision | Why |
|---|---|---|
| Pipeline step 2 lookup | `loadAuthContext(userId)` in `src/db/` runs one query in a transaction where **only `app.user_id`** is set. The RLS policies on `users`, `clinic_memberships` and `clinics` allow "my own rows". **No security-definer function** (this is a change from DATA_MODEL §Conventions). | RLS stays on for every query, and there's no definer function to get wrong |
| Change password | `POST /v1/me/password` on the API. It checks the current password with a GoTrue password grant (publishable key), sets the new one with **the user's own access token** (`PUT /auth/v1/user`), signs out the user's other sessions, then clears `must_change_password` and writes the audit event in one transaction. | Clearing the flag is server-side and audited. **The API process never holds the service-role key** |
| Admin key | Only the **CLI** (run from a laptop) and the integration tests get `SUPABASE_SERVICE_ROLE_KEY`. It is **not** set on Railway in P1. | Least privilege |
| CLI DB access | The CLI connects as **`app_api`** (`DATABASE_URL_API`) through `withAdminTx({ clinicId, userId? })`, which sets the same transaction-local context. RLS applies to the CLI too. Audit uses `actor_kind = platform_admin`. | No BYPASSRLS role, and the CLI uses the same code path as the API |
| Supabase Auth calls | A thin `fetch` wrapper, `src/lib/supabase-auth.ts` (password grant, update user, logout, admin create/update/delete). No `supabase-js` on the server. | Small, typed and easy to mock. Only one call site per operation |
| Every `/v1` route declares access | Routes set `config.access` to `"public"` or `{ roles, allowPasswordChangeRequired?, allowInactiveClinic? }`. An `onRoute` hook **fails at boot** if a `/v1` route doesn't declare it. | A route can't be left unprotected by accident |
| Own-account routes and the gates | `GET /v1/me` and `POST /v1/me/password` are allowed while `must_change_password` is set **and** while the clinic is inactive or suspended. Every other route enforces both gates. | The inactive screen needs the clinic name and code, and the first-login screen needs the change endpoint. Neither touches clinic data |
| Mobile numbers | **India only** in the MVP: E.164 `+91[6-9]\d{9}`. `normalizeIndianMobile()` and `loginEmailFor()` live in `packages/shared`, so the SPA, the CLI and the tests derive the same internal email. | One rule in one place |
| Password policy | 8–72 characters, at least one letter and one digit. It is a shared Zod `NewPassword`, mirrored in Supabase Auth (`minimum_password_length: 8`, `password_requirements: letters_digits`). Temporary passwords are 12 characters from an unambiguous alphabet. | 72 is the bcrypt limit, and the rules match on both sides |
| Doctor and receptionist profile tables | **Deferred to P2** (Manage doctors and receptionists). P1 has only `users` and `clinic_memberships`. P2's migration backfills the profiles for existing memberships. | Keeps P1 to what M1 needs |
| No FK to `auth.users` | `app.users.id` equals `auth.users.id`, but there is no cross-schema FK. `clinic:show` flags any mismatch. | Supabase advises against FKs into `auth`, and `app_owner` has no rights there |

## 2. Target changes (layout)

```
packages/shared/src/
  auth/{roles.ts, mobile.ts, password.ts}      # Role, normalizeIndianMobile, loginEmailFor, NewPassword
  api/me.ts                                    # MeResponse, UpdateMeRequest, ChangePasswordRequest, ClinicAccess
  problem.ts                                   # + account_deactivated, current_password_incorrect, weak_password
  i18n/locales/{en,hi}/{common,errors,auth,nav,profile}.json
apps/api/
  db/migrations/0001_platform_core.sql (generated) · 0002_platform_rls.sql (custom)
  src/db/schema/{platform.ts, audit.ts}
  src/db/{with-clinic-tx.ts (ctx gains roles/actor), auth-context.ts, with-admin-tx.ts}
  src/lib/{supabase-auth.ts, jwt.ts, temp-password.ts}
  src/plugins/auth.ts                          # steps 1–5, route access guard, requireRole
  src/modules/audit/{index.ts, audit.service.ts, audit.repo.ts}
  src/modules/platform/{index.ts, platform.service.ts, platform.repo.ts}   # CLI-only services
  src/modules/account/{index.ts, account.routes.ts, account.service.ts, account.repo.ts}
  src/cli/{index.ts, commands/*.ts, confirm.ts}
  scripts/{ensure-signing-key.ts, seed-local.ts}
  test/integration/{helpers/{auth.ts, fixtures.ts}, auth-pipeline, account, platform, audit,
                    cross-tenant, roles, platform-rls}.int.test.ts
apps/web/src/
  lib/{supabase.ts, api/client.ts (auth middleware)}
  auth/{AuthProvider.tsx, useMe.ts, logout.ts, idle-timeout.ts, RequireAuth.tsx}
  app/{router.tsx, shell/{AppShell.tsx, LeftRail.tsx, nav.ts}}
  pages/{LoginPage, ChangePasswordPage, InactiveClinicPage, ProfilePage, ComingSoonPage}.tsx
supabase/config.jsonc (auth settings, signing_keys_path) · supabase/.gitignore (+ signing_keys.json)
```

## 3. Work packages (in order)

### WP0 — Baseline and auth spike (≈0.5 d)

- Record the baseline in *Implementation notes*: unit, integration and depcruise counts, web bundle size, and the `openapi.json` hash.
- **Spike against local Supabase.** Write a throwaway script in the scratchpad and keep only the findings. Prove each of these:
  1. `supabase gen signing-key --algorithm ES256` plus `auth.signing_keys_path` in `config.jsonc` makes local GoTrue sign access tokens with ES256. `GET {SUPABASE_URL}/auth/v1/.well-known/jwks.json` serves the public key, and `jose.jwtVerify` checks it with issuer `{SUPABASE_URL}/auth/v1` and audience `authenticated`.
  2. Admin `POST /auth/v1/admin/users` accepts `919876543210@users.oneswasth.internal` with `email_confirm: true` while `enable_signup: false`.
  3. The password grant, `PUT /auth/v1/user` with the user's token, and `POST /auth/v1/logout?scope=others` work as planned, and the new password policy rejects weak passwords with `weak_password`.
  4. Admin `ban_duration` makes sign-in fail with a recognisable error code (expected `user_banned`).
  5. Find which key names `supabase status -o env` prints (legacy `ANON_KEY`/`SERVICE_ROLE_KEY` and/or `PUBLISHABLE_KEY`/`SECRET_KEY`). Pick one pair and use it everywhere.
- **If 1 fails:** stop and ask. The fallback is HS256 locally with JWKS on staging, which means two code paths, and that is a design change.
- **If 2 fails:** switch the internal domain to `users.oneswasth.invalid` or a real subdomain, and record the change.
- *Commit:* none (notes only, committed with WP1).

### WP1 — Shared contracts (≈0.5 d)

- **`auth/roles.ts`:** `Role = z.enum(["owner","receptionist","doctor"])`, `hasAnyRole(roles, allowed)`, and `ALLOWED_ROLE_SETS` (MVP allowlist: single roles plus `["owner","doctor"]`; extend the list to allow more combinations) with an `isAllowedRoleSet()` helper used by the CLI.
- **`auth/mobile.ts`:**
  - `MobileE164`, a Zod string matching `^\+91[6-9]\d{9}$`.
  - `normalizeIndianMobile(input)` accepts `98765 43210`, `098765-43210`, `+91 98765 43210` and `919876543210`, and returns E.164 or `null`.
  - `loginEmailFor(e164)` returns `<digits>@users.oneswasth.internal`. The domain is one exported constant.
- **`auth/password.ts`:** `NewPassword` (8–72 characters, a letter and a digit). `ChangePasswordRequest` has `{ currentPassword, newPassword }` and a refine that the two differ.
- **`api/me.ts`:**
  - `ClinicAccess = z.enum(["active","inactive","suspended"])`
  - `MeResponse`:
    - `user`: `id`, `fullName`, `mobileE164`, `email?`, `preferredLanguage`, `mustChangePassword`
    - `roles`: `Role[]`
    - `clinic`: `id`, `code`, `name`, `timezone`, `access`
  - `UpdateMeRequest = { preferredLanguage }`
- **`Language`:** a Zod enum built from the existing `languages` tuple. Make it the single `Language` export (schema + type) and remove the duplicate type alias in `i18n/index.ts`. The convention is the same name with no `Schema` suffix.
- **`ProblemCode`:** add `account_deactivated`, `current_password_incorrect` and `weak_password`. Add the matching `errors.*` keys in `en` and `hi`, and the API `TITLES` entries.
- **i18n:** new namespaces `auth`, `nav` and `profile` in `en` and `hi`. Write a Hindi draft now and mark it in *Implementation notes* as "native review in P9". The parity test covers the new namespaces automatically.
- **Unit tests:** mobile normalisation (valid and invalid cases), `loginEmailFor`, `NewPassword` and the refine, `hasAnyRole`, `isAllowedRoleSet` (owner+doctor allowed, receptionist+doctor rejected), plus the existing key-parity and ProblemCode-key tests.
- *Commit:* `feat(shared): roles, mobile, password and me contracts; P1 i18n namespaces`.

### WP2 — Schema, migrations, RLS (≈1 d)

**Drizzle schema** (`db/schema/platform.ts`, `db/schema/audit.ts`, re-exported from `schema/index.ts`). Every enum is a Postgres enum in schema `app`, mirrored by the shared Zod enums.

- **`clinics`:**
  - `id uuid pk`
  - `code text unique`, with a check `^[a-z0-9][a-z0-9-]{2,31}$`
  - `name text not null`
  - `address`, `primary_phone`, `email` and `logo_path`: nullable for now, because P2's setup checklist requires them
  - `timezone text not null default 'Asia/Kolkata'`
  - `subscription_status` (`active | inactive`, default `inactive`)
  - `suspended_at timestamptz null` and `suspension_reason text null`, with a check that both are null or both are set
  - `setup_status` (`setup_incomplete | pending_activation | active`, default `setup_incomplete`)
  - `version int default 1`, `created_at`, `updated_at`
- **`users`:**
  - `id uuid pk` (equals `auth.users.id`)
  - `full_name text not null`
  - `mobile_e164 text not null unique`, with the same regex as `MobileE164`
  - `email text null`
  - `status` (`active | deactivated`, default `active`) and `deactivated_at`, with a check that they agree
  - `must_change_password bool not null default true`
  - `preferred_language` (`en | hi`, default `en`)
  - `created_at`, `updated_at`
- **`clinic_memberships`:**
  - `id uuid pk`, `clinic_id → clinics`, `user_id → users`
  - `role`, `status` (`active | deactivated`), `created_at`, `updated_at`
  - `unique (clinic_id, user_id, role)`, and `unique (clinic_id, id)` as the target for later composite FKs
  - partial unique `(clinic_id) where role = 'receptionist' and status = 'active'`
  - index `(user_id) where status = 'active'` for the step 2 lookup
- **`audit_events`:**
  - `id uuid pk` (UUIDv7, generated by the server)
  - `clinic_id uuid null → clinics`
  - `actor_user_id uuid null`, `actor_kind` (`user | platform_admin | system`)
  - `actor_roles membership_role[] null`. This replaces `role?` in DATA_MODEL, because of multi-role.
  - `action text not null`, `entity_type text not null`, `entity_id uuid not null`
  - `before jsonb null`, `after jsonb null`, `request_id text null`, `at timestamptz not null default now()`
  - indexes `(clinic_id, at desc)` and `(entity_type, entity_id)`
- Generate `0001_platform_core.sql` with `corepack pnpm db:generate` and review it by hand.

**Custom migration `0002_platform_rls.sql`** (`drizzle-kit generate --custom`):

- `ENABLE` **and** `FORCE ROW LEVEL SECURITY` on all four tables.
- **Policies,** all written with `app.current_clinic_id()` and `app.current_user_id()`:
  - `clinics`:
    - SELECT: `id = current_clinic_id() OR id IN (select clinic_id from app.clinic_memberships where user_id = current_user_id())`
    - INSERT and UPDATE: `id = current_clinic_id()`
  - `clinic_memberships`:
    - SELECT: `clinic_id = current_clinic_id() OR user_id = current_user_id()`
    - INSERT and UPDATE: `clinic_id = current_clinic_id()`
  - `users`:
    - SELECT: `id = current_user_id() OR id IN (select user_id from app.clinic_memberships where clinic_id = current_clinic_id())`
    - INSERT and UPDATE: `id = current_user_id()`. P2 widens UPDATE so an owner can deactivate staff.
  - `audit_events`:
    - INSERT: `clinic_id IS NOT DISTINCT FROM current_clinic_id()`
    - SELECT: `clinic_id = current_clinic_id()`
- `REVOKE UPDATE, DELETE, TRUNCATE ON app.audit_events FROM app_api, app_worker` (append-only).
- No DELETE policy on any table, so deletes match no rows (no hard deletes). Also `REVOKE DELETE` on `clinics`, `users` and `clinic_memberships` from both runtime roles.
- Check that the policies can't recurse. The `clinic_memberships` policy must never reference `clinics` or `users`.

**Tests** (`platform-rls.int.test.ts`, as `app_api`):

- With no context, all four tables return 0 rows.
- A user-only context sees only that user's row, their memberships and their clinic, and nothing of another clinic.
- A clinic context sees only that clinic's members.
- Writing another clinic's row fails WITH CHECK.
- `UPDATE` and `DELETE` on `audit_events` are permission denied.
- `anon` and `authenticated` are still denied.
- Bootstrap and migrate run twice (idempotent).

- *Commit:* `feat(db): clinics, users, memberships, audit_events with RLS`.

### WP3 — DB context helpers and the audit module (≈0.5 d)

- **`ClinicCtx`** becomes `{ clinicId, userId: string | null, roles: Role[], actorKind: "user" | "platform_admin" | "system", requestId?: string }`. `withClinicTx` sets `app.user_id` only when `userId` is non-null. Update the existing callers and tests.
- **`db/auth-context.ts`:** `loadAuthContext(userId)` opens a transaction, sets `app.user_id` only, and runs **one query**: `users` left-joined to active memberships, joined to `clinics`. It returns `{ user: { status, mustChangePassword, … }, clinic: { id, code, name, timezone, subscriptionStatus, suspendedAt } | null, roles }`. If the active memberships span more than one clinic, it throws an internal error and logs the IDs. Provisioning prevents this case.
- **`db/with-admin-tx.ts`:** `withAdminTx({ clinicId, userId? }, fn)` builds a `ClinicCtx` with `actorKind: "platform_admin"` and `roles: []`, then calls `withClinicTx`. Only the `platform` module and the CLI may use it. A depcruise rule (`admin-tx-cli-only`) allows it from `modules/platform/**`, `cli/**` and the tests.
- **`modules/audit`:** `index.ts` exports `recordAudit(tx, ctx, { action, entityType, entityId, before?, after? })`.
  - It copies `clinicId`, `actorUserId`, `actorKind`, `actorRoles` and `requestId` from `ctx`.
  - Before and after keep only the changed keys (a shallow diff helper). They never include passwords, tokens or note bodies.
  - `AuditAction` is a string-literal union in the module (`clinic.created`, `clinic.subscription_changed`, `clinic.suspended`, `clinic.reinstated`, `user.created`, `user.role_added`, `user.password_reset`, `user.password_changed`, `user.deactivated`, `user.reactivated`, `user.updated`). Later phases extend it.
- **Tests:**
  - `recordAudit` inside `withClinicTx` commits with the business write.
  - A throw after `recordAudit` rolls both back.
  - `requestId` and the actor fields are stored.
  - The diff helper drops unchanged keys (unit test).
- *Commit:* `feat(api): auth-context lookup, admin tx, audit module`.

### WP4 — Auth pipeline (≈1.5 d)

**Env:**

- `loadApiEnv` now **requires** `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (the name follows the WP0 finding).
- New `loadCliEnv`: `DATABASE_URL_API`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- Update `.env.example` and the env unit tests.

**`lib/jwt.ts`:** `createVerifier({ jwksUrl, issuer })` wraps `createRemoteJWKSet` (cached by jose) and `jwtVerify` (audience `authenticated`, algorithms `ES256`/`RS256`). It returns `{ userId: sub }` and throws on any failure. The JWKS is injectable for unit tests (a local key pair from `jose.generateKeyPair`).

**`plugins/auth.ts`** (registered after `errors`, before the modules):

- **Route access guard.** An `onRoute` hook. Every route whose URL starts with `/v1` must set `config.access`, and `/health` and `/v1/openapi.json` are exempt. If one doesn't, boot throws `Route <method url> has no access config`.
- **`onRequest` hook** for routes whose access is not `"public"`. It runs in the frozen order:
  1. **Authenticate.** Read `Authorization: Bearer`, then verify. On failure: **401 `unauthorized`**.
  2. **Membership.** Call `loadAuthContext(sub)`.
     - No `users` row, or no active membership: **403 `forbidden`**.
     - `status = deactivated`: **403 `account_deactivated`**.
     - `mustChangePassword` and the route has no `allowPasswordChangeRequired`: **403 `password_change_required`**.
  3. **Subscription and suspension.** `subscription_status <> active` or `suspended_at` set, and the route has no `allowInactiveClinic`: **403 `clinic_inactive`**.
  4. **Context.** Decorate `req.ctx: ClinicCtx` (clinic, user, roles, `actorKind: "user"`, `requestId: req.id`) and `req.auth` (the user and clinic summary). Rebind `req.log` with `userId` and `clinicId` (IDs only).
  5. **Role.** If `access.roles` is not `"any"` and `hasAnyRole(ctx.roles, access.roles)` is false: **403 `forbidden`**.
- Nothing in a request (header, query or body) can choose the clinic. It always comes from the membership.
- **Logger:** add redaction for `*.password`, `*.currentPassword`, `*.newPassword` and `req.headers.authorization` (already there).
- **Typing:** a `declare module "fastify"` block adds `FastifyContextConfig.access` and `FastifyRequest.ctx`/`auth`.
- Mark `system`'s `/v1/hello` as `access: "public"`.
- **Unit tests:**
  - the verifier: valid, expired, wrong key, wrong audience, wrong issuer, and `alg: none`
  - the route guard: boot fails without access config
  - step ordering with a stubbed `loadAuthContext`
- **Integration tests** (`auth-pipeline.int.test.ts`, real GoTrue tokens, plus test-only routes registered on the test app instance only):
  - No token, a garbage token, or a token signed by another key: 401.
  - A valid token with no app user: 403 `forbidden`.
  - **Deactivated in the DB only, with the JWT still valid: 403 `account_deactivated`.** This proves step 2 runs on every request.
  - A must-change user gets 403 `password_change_required` on a normal route, but `/v1/me` returns 200.
  - An inactive clinic gets 403 `clinic_inactive` on a normal route. `/v1/me` returns 200 with `access: inactive`. A suspended clinic gives the same with `access: suspended`.
  - **Order:** a deactivated user in an inactive clinic gets `account_deactivated`. A must-change user in an inactive clinic gets `password_change_required` on a normal route.
  - Reactivating the clinic restores access on the next request.
- *Commit:* `feat(api): auth pipeline (JWKS, membership, subscription, role) and route access guard`.

### WP5 — Platform services, admin CLI, local seed (≈1.5 d)

**`lib/supabase-auth.ts`:** typed `fetch` calls with errors mapped to `AuthApiError(code, status)`.

- User calls (publishable key): `passwordGrant`, `updatePassword(accessToken, pw)` and `logout(accessToken, scope)`.
- Admin calls (service-role key): `admin.createUser`, `admin.updateUser(id, { password?, ban_duration? })` and `admin.deleteUser`. `deleteUser` is used only to undo a half-finished provisioning.

**`lib/temp-password.ts`:** 12 characters from an unambiguous alphabet (no `0O1lI`), from `crypto.randomInt`, always with at least one letter and one digit. It is never logged.

**`modules/platform`** (no HTTP routes; `index.ts` exports the service functions):

- **`createClinic({ id?, code, name, timezone?, address?, primaryPhone?, email? })`**
  - Wrapped in `withAdminTx({ clinicId: id })`.
  - Subscription starts `inactive`, setup `setup_incomplete`.
  - Audit `clinic.created`.
  - Idempotent on `id` (`ON CONFLICT (id) DO NOTHING`, then return the existing row). Fails cleanly on a duplicate `code`.
- **`createUser({ clinicCode, fullName, mobile, roles[], email? })`**
  1. Normalise the mobile and check `isAllowedRoleSet(roles)`.
  2. Reject an existing `users.mobile_e164`.
  3. Reject a second active receptionist (a friendly check before the DB index fires).
  4. Call `admin.createUser(loginEmailFor(mobile), tempPassword, email_confirm: true)`.
  5. In `withAdminTx({ clinicId, userId: authId })`, insert `users` (`must_change_password = true`) and one membership per role, and audit `user.created`.
  6. **If step 5 fails, delete the auth user** (compensation) and rethrow.
  7. Return `{ userId, tempPassword }`.
- **`addRole({ mobile, role })`**
  - The user must have no active membership in another clinic, and the resulting role set must be allowed.
  - Audit `user.role_added`.
- **`resetPassword({ mobile })`**
  - Generate a new temporary password, call `admin.updateUser(password)` and set `must_change_password = true`.
  - Audit `user.password_reset`.
  - Existing sessions are then limited to `/v1/me` and the change-password route by the step 2 gate.
- **`setSubscription({ clinicCode, status })`, `suspend({ clinicCode, reason })` and `reinstate({ clinicCode })`**
  - Each writes its audit event with before and after.
  - Reinstating clears both suspension fields.
- **`deactivateUser({ mobile })` and `reactivateUser({ mobile })`**
  - Deactivate: set `users.status` and the memberships, then `admin.updateUser(ban_duration: "876000h")`. Reactivate: unban with `"none"`.
  - Audit both. The DB change commits first, so the block is immediate even if the ban call fails. If it does fail, the CLI reports it and exits non-zero.
  - This is support tooling. Owner-driven deactivation is P2.
- **`showClinic({ clinicCode })`** (read-only): clinic status and members (name, mobile, roles, status, must-change). It flags any `users` row whose auth user is missing.

**CLI** (`src/cli/index.ts`, thin commands in `src/cli/commands/`, each one calls a single platform function):

| Command | Notes |
|---|---|
| `clinic:create --code --name [--timezone --address --phone --email]` | prints the clinic ID |
| `clinic:show --clinic <code>` | read-only |
| `clinic:subscription --clinic <code> --status active\|inactive` | |
| `clinic:suspend --clinic <code> --reason <text>` / `clinic:reinstate --clinic <code>` | |
| `user:create --clinic <code> --name --mobile --role <r> [--role <r>] [--email]` | prints the temp password **once**, with a "hand it to the user directly" reminder |
| `user:add-role --mobile --role` | |
| `user:reset-password --mobile` | prints the new temp password once |
| `user:deactivate --mobile` / `user:reactivate --mobile` | |
| `db:ping` | unchanged |

- **Safety:** every mutating command prints the target (`APP_ENV` plus the Supabase host) and asks for confirmation when `APP_ENV` isn't `local`, unless `--yes` is passed (`cli/confirm.ts`).
- The CLI creates one `requestId` per run (UUIDv7, prefixed `cli-`) for the audit rows.
- **depcruise:** allow `src/cli/**` to import `db/client.ts`, for `initDb`/`closeDb` only. Update the rule comment and the `client.ts` comment.
- **`scripts/seed-local.ts` (`corepack pnpm db:seed`):**
  - Refuses any non-local host (reuse `assertLocal`).
  - Creates clinic `demo` (active) with a receptionist, a doctor and an owner+doctor. They get fixed dev passwords and `must_change_password = false`, and the values are listed in `.env.example`.
  - Also creates clinic `demo-inactive` (inactive) with one receptionist.
  - It is idempotent: it skips users that already exist.
- **`scripts/ensure-signing-key.ts`:** run by `db:start` before `supabase start`. It writes `supabase/signing_keys.json` (gitignored) when it's missing. The file is per machine, CI generates it on every run, and it is never committed.
- **Integration tests** (`platform.int.test.ts`):
  - creating a clinic makes it inactive and audits it
  - creating a user leaves the auth user able to sign in with the temp password, with `must_change_password` set and one membership per role
  - owner+doctor is allowed, receptionist+doctor is rejected
  - a second active receptionist is rejected
  - a user can't be added to a second clinic
  - a duplicate mobile is rejected
  - **compensation:** a forced DB failure leaves no auth user behind
  - reset password lets the new temp password sign in and sets the flag
  - deactivate: sign-in fails as banned and the API returns 403. Reactivate restores both.
  - subscription, suspend and reinstate each write an audit row with `actor_kind = platform_admin`
- *Commit:* `feat(api): platform provisioning services, admin CLI, local seed`.

### WP6 — Account routes (≈1 d)

**`modules/account`:**

| Route | Access | Behaviour |
|---|---|---|
| `GET /v1/me` | roles `any`, `allowPasswordChangeRequired`, `allowInactiveClinic` | `MeResponse` built from `req.auth`. It reads no clinic data beyond name, code and timezone |
| `PATCH /v1/me` | roles `any` | Body `UpdateMeRequest`. Updates `preferred_language` in `withClinicTx`, audits `user.updated` (before and after) and returns `MeResponse` |
| `POST /v1/me/password` | roles `any`, `allowPasswordChangeRequired`, `allowInactiveClinic`. Rate limit **5/min per user** | See below. Returns **204** |

**How `POST /v1/me/password` runs:**

1. Validate `ChangePasswordRequest`.
2. Check the current password with `passwordGrant(loginEmailFor(mobile), currentPassword)`. A failure gives **400 `current_password_incorrect`**. Throw away the session it creates with `logout(newToken, "local")`.
3. Call `updatePassword(req's bearer token, newPassword)`. GoTrue's `weak_password` gives **422 `weak_password`**, and any other failure gives `internal_error`.
4. Call `logout(req's token, "others")` to revoke the user's other sessions.
5. In `withClinicTx`, set `must_change_password = false` and audit `user.password_changed` (no secrets).

If step 5 fails after step 3, the password has changed but the flag stays set. The user is asked again and can enter the new password as the current one, so the failure is safe. Document it in a code comment.

- Run `corepack pnpm gen` and commit `openapi.json` and `schema.d.ts`.
- **Integration tests** (`account.int.test.ts`):
  - `/me` shape per role, including owner+doctor
  - PATCH persists the language and writes the audit row
  - a wrong current password gives 400
  - a weak new password gives 422 or `validation_failed` (Zod runs first)
  - **success:** the flag is cleared and audited, the old password fails, the new one signs in, and the earlier session's refresh token is rejected
  - the 6th attempt in a minute gives 429 `rate_limited`
  - an unknown body field is stripped or rejected and never reaches the DB
- *Commit:* `feat(api): account routes (me, language, change password)`.

### WP7 — Web: auth, gates and the auth screens (≈2 d)

**Deps (web):** `@supabase/supabase-js`, `react-hook-form` and `@hookform/resolvers`. `VITE_SUPABASE_ANON_KEY` (or the WP0 publishable name) becomes required. Update `vite-env.d.ts` and `.env.example`. Add optional `VITE_SUPPORT_EMAIL` and `VITE_SUPPORT_PHONE`; when they are unset, those rows are hidden.

- **`lib/supabase.ts`:** `createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "oneswasth.auth" } })`. It is used **only** for sign-in, refresh and sign-out (realtime comes in P4).
- **`lib/api/client.ts`:** an openapi-fetch middleware adds `Authorization: Bearer <access_token>` from `supabase.auth.getSession()`. Then add one global problem handler (in the query client's `QueryCache`/`MutationCache` `onError` and in `unwrap`):
  - `unauthorized`: sign out, then go to `/login?reason=expired`
  - `account_deactivated` or `forbidden` from `/me`: sign out, then go to `/login?reason=deactivated`
  - `password_change_required`: go to `/change-password`
  - `clinic_inactive`: invalidate `["me"]`, then go to `/inactive`
- **`auth/AuthProvider.tsx`:** `useSession()` tracks the session through `onAuthStateChange`. **`auth/useMe.ts`:** a TanStack query on `["me"]`, enabled only when there is a session.
- **`auth/logout.ts`:** `logout(reason?)` runs `supabase.auth.signOut({ scope: "local" })`, `queryClient.clear()`, removes every `oneswasth.*` key except `oneswasth.lang`, then goes to `/login` with the reason.
- **`auth/RequireAuth.tsx`** (the gate order matches the API):
  - no session: `/login`
  - `me` loading: a full-page spinner
  - `me.user.mustChangePassword`: `/change-password` (forced mode)
  - `me.clinic.access !== "active"`: `/inactive`
  - otherwise: the app shell
- **`LoginPage`** (follows `auth_login`):
  - Fields: "Mobile number" (with a `+91` prefix and a 10-digit hint) and "Password". React Hook Form + zodResolver, with `normalizeIndianMobile` and then `loginEmailFor` before `signInWithPassword`.
  - **States** (from the wireframe):
    - invalid credentials ("Incorrect mobile number or password")
    - account deactivated (`?reason=deactivated` or GoTrue `user_banned`)
    - session expired (`?reason=expired`)
    - rate limited
  - **"Forgot password?"** shows inline help: contact your clinic administrator or OneSwasth support. **Leave out** the wireframe's "Activate account" link and the "email or mobile" wording, because invitations and email login are post-MVP (ADR §14).
- **`ChangePasswordPage`:**
  - **Forced mode** is a minimal centred card with no rail, in the login card style. There is no wireframe for it yet (launch-track item), so follow `auth_login`'s card. It asks for current (temporary) password, new password and confirm, with a short rules hint, and it has a Sign out link.
  - **Profile mode** reuses the same form inside the shell (WP8).
  - On success, invalidate `["me"]` and go to the home route. The other sessions are signed out server-side.
  - Map `current_password_incorrect`, `weak_password` and `validation_failed` to field errors.
- **`InactiveClinicPage`** (follows `auth_inactive_clinic_access`):
  - Shows the clinic name and `REF: <CODE>` from `/me`, a "Clinic data remains preserved" note, a note that access returns when the subscription is reactivated, the support contact (env) and Sign out.
  - The wording differs for `suspended` and `inactive`.
  - A "Check again" button refetches `/me`.
- **Web unit tests** (mocked supabase client and API):
  - login: normalisation, validation, and that each error state renders
  - gates: must-change goes to change-password, inactive and suspended go to the inactive page, no session goes to login
  - the problem handler routes each code correctly
  - logout clears the query cache and the app storage keys but keeps `oneswasth.lang`
- *Commit:* `feat(web): supabase auth, session gates, login, change password, inactive clinic`.

### WP8 — Web: app shell, role nav, profile, language, idle timeout (≈1.5 d)

- **`app/shell/nav.ts`:** nav sections derived from `roles`, following IA §6. Labels are i18n keys in the `nav` namespace, and each item has a Material Symbols icon.
  - **Receptionist:** Dashboard `/dashboard` · Queue `/queue` · Patients `/patients` · Appointments `/appointments` · Follow-ups `/follow-ups` · Clinic Settings `/clinic-settings`
  - **Doctor:** Dashboard `/dashboard` · My Queue `/my-queue` · My Appointments `/my-appointments` · Patient Search `/patient-search` · My Follow-ups `/my-follow-ups` · My Availability `/my-availability`
  - **Owner** ("Clinic setup" section): Setup Summary `/setup` · Clinic Profile `/setup/profile` · Operating Hours & Holidays `/setup/hours` · Contact & Communication `/setup/contact` · Manage Doctors `/setup/doctors` · Manage Receptionists `/setup/receptionists`
  - **Owner+doctor:** the doctor section, then the "Clinic setup" section. Profile/Account is reached from the user block at the bottom of the rail, for every role.
  - **Home route:** `/dashboard` for receptionists and doctors, `/setup` for an owner only.
- **`AppShell` / `LeftRail`:**
  - The rail is **240px**, using the tokens from the wireframes: the logo and clinic name, the role label, the sections, then the user block (name, roles, Profile link, Sign out) and the `LanguageSwitcher`.
  - Below `lg` (1024px) the rail turns into a top bar with a menu button that opens an off-canvas rail (Radix Dialog). The full tablet pass is P9.
  - The active item uses `aria-current="page"`.
- **Routes:** every nav item renders `ComingSoonPage` (the item's title and an "Available in a later release" message). The M1 exit asks for "their role's empty nav".
  - A route that isn't in the user's nav redirects to their home. This only hides; the API stays authoritative.
  - `/` redirects to home.
  - `HelloPage` moves to `/dev/hello` (dev routes only), and its test moves with it.
- **`ProfilePage`** (follows `doctor_profile_account`, read-only details in P1):
  - Details: full name, mobile (mono, `+91 98765 43210`), optional email, clinic name and roles ("Doctor & Clinic Owner").
  - Language: a select that calls `PATCH /v1/me`, then `setLanguage` (which also writes localStorage).
  - The change-password section (the WP7 form), and Sign out.
  - Editing details is **P2** (owner manages staff profiles), so don't show the wireframe's "Save Changes" in P1.
- **Language sync:** before login, use localStorage (as today). When `me` loads and its `preferredLanguage` differs from i18n's, apply it. The shell switcher calls `PATCH /v1/me`, and it updates i18n only after the save succeeds. A failed save shows an error and is never shown as saved (invariant 17).
- **`auth/idle-timeout.ts`:**
  - `IDLE_LIMIT_MS = 2h`. Activity is user input (`pointerdown`, `keydown`, touch) or a user-triggered API call. It writes `oneswasth.lastActivity` to localStorage, throttled to once every 30s, so all tabs share it. Background polling, realtime and refetches don't count, and neither does `visibilitychange`.
  - A 60s interval and window focus check `now - lastActivity > limit`, and if so call `logout("expired")`.
  - **On app start**, an existing session with a stale `lastActivity` is signed out before any data is fetched (the shared PC the next morning).
  - Server-side session limits (Supabase Pro "time-box" / "inactivity") are post-MVP.
- **Web unit tests:**
  - nav for each of receptionist, doctor, owner and owner+doctor
  - a guarded route redirects to home
  - the profile language change calls PATCH and switches i18n, and a failed PATCH leaves the language unchanged and shows an error
  - idle timeout with fake timers: no logout at 1h59m, logout after 2h, background polling does not reset the timer, a stale session signs out on start, and activity in another tab (a storage event) resets the timer
  - `noJsxLiterals` stays clean
- *Commit:* `feat(web): app shell, role nav, profile and language, idle timeout`.

### WP9 — Cross-tenant and role suites (≈1 d)

- **`test/integration/helpers/`:**
  - `fixtures.ts`: `seedClinic({ code, subscription, suspended, users: [{ roles, status, mustChange }] })`, built **on the platform services**, so the tests also exercise the CLI code path.
  - `auth.ts`: `tokenFor(user)` signs in through GoTrue and caches the token per test file.
  - Unique codes and mobiles per run, so the files are independent.
- **Cross-tenant suite** (`cross-tenant.int.test.ts`, the ADR §11 harness that later phases extend):
  - Build the app and collect every route through `onRoute`.
  - **Coverage rule:** each route with path params must have an entry in `CROSS_TENANT_FIXTURES` (a map from route to a function that returns clinic B's IDs), or be listed in `NO_TENANT_RESOURCE` with a reason. A route that is in neither **fails the test**, so each new route forces a fixture.
  - For every fixture route: call it with clinic A's token and B's IDs, and expect **404 `not_found`**, never 403. P1 has no real ID routes, so the suite registers a test-only route on the test app, `GET /v1/_test/memberships/:id`. It goes through `withClinicTx` and a repo, which proves the harness and the 404 path.
  - **Tampering:** send `clinicId`, `clinic_id` and `x-clinic-id` (B's ID) in the query, the body and the headers to `/v1/me` and `PATCH /v1/me`. The responses still describe clinic A, and B's rows are unchanged.
  - **RLS backstop:** a test repo query with the explicit `clinic_id` filter deliberately removed, run in clinic A's context, still returns only A's memberships.
- **Role suite** (`roles.int.test.ts`):
  - A table of every P1 route × {receptionist, doctor, owner, owner+doctor}, with the expected status.
  - Test-only routes with `roles: ["owner"]`, `["receptionist"]` and `["doctor"]` prove that `requireRole` gives 403 `forbidden` and that owner+doctor passes both owner and doctor routes.
  - This table grows into the PROJECT_SUMMARY §7 matrix in later phases.
- **CI (`ci.yml`, integration job):**
  - Before `db:start`, generate the signing key (`ensure-signing-key`).
  - After it, export the Supabase keys from `supabase status -o env` into `GITHUB_ENV`, masked.
  - `db:seed` isn't needed, because the tests seed their own data.
- *Commit:* `test(api): cross-tenant harness, role matrix, CI auth setup`.

### WP10 — Docs and close-out (≈0.5 d)

- **ADR:**
  - §2: the step 2 lookup uses user-scoped RLS instead of a definer function, the route access guard, and the own-account exemptions.
  - §4: multi-role in one clinic (MVP allowlist: owner + doctor), the 2h idle timeout, the change-password flow, and that the service-role key is CLI-only.
  - §8: the three new ProblemCodes.
  - §9: `actor_roles[]`.
  - §11: Playwright is deferred, with a date.
- **DATA_MODEL:**
  - `clinic_memberships` MVP rule: "one clinic per user; several roles in that clinic, limited to the MVP allowlist".
  - `audit_events.actor_roles`.
  - The RLS notes for platform tables, and drop the security-definer sentence.
  - Profile tables are P2.
- **ROADMAP:**
  - Tick the P1 items, and mark the deferred ones ⏭️ with a reason.
  - Current status becomes "P1 ✅ / P2 next".
  - Change the deploy deadline to "before P4".
  - Launch track: note that the first-login wireframe was designed in code following `auth_login`.
- **`docs/runbooks/ENVIRONMENTS.md`:**
  - The env matrix (publishable key on the API, service-role key for the CLI only).
  - The Supabase Auth settings to apply on staging and prod: sign-ups off, confirmations off, min length 8 with `letters_digits`, asymmetric keys.
  - "Provisioning a clinic with the CLI", as the step list.
  - Signing-key handling locally.
- **`CLAUDE.md`:**
  - Plan pointer to this file.
  - The `config.access` rule for every route.
  - `recordAudit` usage.
  - `withAdminTx` only from platform/CLI.
  - The `db:seed` command.
- Run the ROADMAP maintenance checklist (`knip`, `pnpm audit --prod`, `pnpm outdated -r` triage, doc drift, this plan's status header).
- Fill in *Implementation notes* with the before/after table.
- *Commit:* `docs: P1 close-out (ADR, data model, roadmap, runbook, CLAUDE.md)`. Then **ask the user** before pushing and opening the PR.

## 4. Verification (exit checklist)

- [x] `lint`, `typecheck`, `depcruise`, `knip`, `test` and `check:drift` are green. _(19 Dec 2026, local)_
- [x] `test:int` is green (180 tests), including the pipeline, account, platform, audit, RLS, cross-tenant and role suites. Bootstrap and migrate idempotency is exercised by the CI integration job, which runs both twice.
- [ ] _(manual, owed)_ **M1 locally:** `db:reset` → `cli clinic:create` → `cli user:create` (receptionist, doctor, owner+doctor) → each user logs in at `localhost:5173`, is forced to change the temporary password, then sees their role's nav with empty pages.
- [ ] _(manual, owed)_ `cli clinic:subscription --status inactive` gives the inactive screen on the next request, without signing in again. Setting it back to `active` restores access. `suspend` and `reinstate` behave the same way.
- [ ] _(manual, owed)_ `cli user:deactivate`: the user's open tab is signed out with the "deactivated" state on the next API call, and they can't sign in again.
- [ ] _(manual, owed)_ The language choice survives sign-out and sign-in (stored on the profile), and `<html lang>` follows it.
- [ ] _(manual, owed)_ The idle timeout was checked once by hand with a temporarily short limit, then reverted.
- [x] The cross-tenant suite fails when a new ID route has no fixture. _(Covered by a permanent test, "fails for a new route that has neither", so no manual revert is needed.)_
- [ ] Both CI jobs are green on the PR. _(Owed: the CI changes in WP9, exporting the Supabase keys, have only been read, not run.)_
- [ ] _(manual, owed)_ Every audit row written during the M1 walk-through has the right actor and request ID. Check with a SQL query.

## 5. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Local GoTrue can't sign with ES256 from `signing_keys_path` | The WP0 spike. Stop and ask before falling back to HS256 locally |
| GoTrue rejects the `.internal` login email | The WP0 spike. Switch to `.invalid` or a real subdomain (the constant lives in shared) |
| Supabase key naming (legacy anon/service vs publishable/secret) changes between CLI and cloud | Pick one name in WP0, document both in the runbook, and confirm on staging at deploy time |
| Password changed in GoTrue but the flag isn't cleared (step 5 fails) | The safe direction: the user is asked again and the new password works as the current one. Code comment and test |
| Banned users keep a live access token for up to 1h | Step 2 checks `users.status` on every request, so the API blocks immediately. The ban only stops refresh and sign-in |
| Staging never tested with JWKS and pooler 6543 before P4 | The deploy is due before P4. The runbook lists the dashboard Auth settings to apply first |
| P1 runs over its estimate (10–11 d against 7.5–10) | The order puts what M1 needs first. If it runs more than 50% over, re-plan (ROADMAP rule). WP8's tablet off-canvas rail is the first thing to cut (P9 owns tablet) |

## 6. Out of scope (moves later)

- The cloud deploy (Railway, Cloudflare Pages, Supabase prod), the staging 6543 re-check and the staging Auth settings: **before P4**.
- Playwright E2E: **P4 or later**.
- Doctor and receptionist profile tables, clinic settings, staff management, owner-driven deactivation, and editing profile details: **P2**.
- Realtime channel authorization: **P4**.
- Full Hindi review: **P9**. Server-side session time-box: **post-MVP** (Supabase Pro).
- Invitations, self-service reset, email login and a clinic switcher: **post-MVP**.

## Implementation notes
### WP0 — baseline (19 Dec 2026, before any P1 code)

| Metric | Value |
|---|---|
| Unit tests (`pnpm test`) | 6 files / 24 tests |
| Integration tests (`pnpm test:int`) | 4 files / 16 tests |
| depcruise | 85 modules, 121 dependencies, 0 violations |
| Web bundle | JS 572.22 kB (177.66 kB gzip), CSS 38.65 kB (11.17 kB gzip) |
| `apps/api/openapi.json` sha256 (first 16) | `9f24a08701345c4f` |

### WP0 — auth spike results (all five passed, no fallback needed)

Run against local Supabase (CLI 3.7.0) with a throwaway script. Nothing from it is kept.

1. **ES256 works.** `supabase gen signing-key --algorithm ES256 --append` writes `supabase/signing_keys.json`, but **only after** `auth.signing_keys_path` is set in `config.jsonc` (without it the command prints instructions and exits 1). After a restart GoTrue signs with that key (`alg: ES256`, `kid` matches). `/auth/v1/.well-known/jwks.json` serves the public key only, and the signature verifies against it. `iss = {SUPABASE_URL}/auth/v1`, `aud = authenticated`, `sub` = the user ID. The legacy `ANON_KEY` and `SERVICE_ROLE_KEY` are also re-signed with ES256 once a key is configured.
2. **`.internal` login email works.** Admin create with `email_confirm: true` succeeds while `enable_signup = false`, and public `/signup` is refused with `signup_disabled`. No domain change needed.
3. **Password flows work as planned.** Password grant 200. `PUT /auth/v1/user` with the user's own token 200. `POST /logout?scope=others` 204, and the other session's refresh token is then rejected (`refresh_token_not_found`). Wrong password gives `invalid_credentials`. A weak password (no digit, or under 8 characters) gives 422 `weak_password`. **Extra finding:** setting the *same* password gives 422 `same_password`. The shared Zod refine (`new !== current`) catches it first, but WP6 should map `same_password` to `validation_failed` anyway.
4. **Ban works.** `ban_duration: "876000h"` makes the password grant return 400 `user_banned` ("User is banned"), and refresh fails the same way. `"none"` unbans. The web login maps `user_banned` to the deactivated state.
5. **Key names.** `supabase status -o env` prints **both** pairs: `PUBLISHABLE_KEY` / `SECRET_KEY` and `ANON_KEY` / `SERVICE_ROLE_KEY`. GoTrue accepts either as `apikey`. **Decision: use the publishable/secret pair everywhere** (`SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `VITE_SUPABASE_PUBLISHABLE_KEY`). The plan text says `SUPABASE_SERVICE_ROLE_KEY` and `VITE_SUPABASE_ANON_KEY`; read those as the new names from WP4 on. Cloud projects must confirm the same pair exists (runbook, at deploy time).

**Config changes made in WP0** (`supabase/config.jsonc`): `signing_keys_path` set, `enable_signup: false`, `minimum_password_length: 8`, `password_requirements: "letters_digits"`. `signing_keys.json` is in `supabase/.gitignore`.

### WP1 notes

- `Language` (Zod enum + type) lives in `packages/shared/src/language.ts`, which has no JSON imports, so the API bundle stays free of locale files. `i18n/index.ts` re-exports `Language` and `languages`, so the web import path is unchanged.
- `NewPassword` also enforces the 72-**byte** bcrypt limit (a Hindi password of 32 characters is about 92 bytes), not just 72 characters. Supabase Auth does the same check.
- `normalizeIndianMobile` also accepts `(+91) 98765-43210`, and rejects `0091…`, other country codes and anything with letters.
- **Hindi in `auth`, `nav` and `profile` is a draft: native review in P9.** The `errors` additions are drafts too.
- Test counts after WP1: 7 files / 62 unit tests (baseline 6 / 24). `openapi.json` is unchanged, because `ProblemCode` is not part of the schema.

### WP2 notes

- `0001_platform_core.sql` is drizzle-generated with **one hand edit**: the leading `CREATE SCHEMA "app"` is removed (bootstrap owns the schema). Re-apply that edit if the file is ever regenerated. `0002_platform_rls.sql` is custom.
- Schema files: `schema/app.ts` holds `pgSchema("app")` (moved out of `index.ts` to avoid a circular import). The Postgres enums are built from the shared Zod enums, so `Role` and `Language` cannot drift.
- Policies are scoped `TO app_api, app_worker`, so no other role gets a policy. `TRUNCATE` is also revoked (it is not in the default grants, so this is belt and braces).
- **RLS side-effect for WP5:** a CLI call under clinic X's context cannot see another clinic's `users` or memberships. The "friendly" pre-checks in `createUser` (existing mobile) and `addRole` (no active membership in another clinic) therefore **cannot rely on a plain SELECT**. The DB unique constraint on `users.mobile_e164` still fires across clinics, so `createUser` must map that unique violation to a clean "mobile already registered" error. `addRole` runs its lookup in a user-only context (`withAdminTx({ clinicId: <target>, userId })` sees the user's own memberships through `memberships_select`), which does cover other clinics for that user.
- Tests: `platform-rls.int.test.ts` (21 cases). Integration total 37 (baseline 16). `db:reset` from scratch, then bootstrap and migrate twice, all pass.

### WP3 notes

- `ClinicCtx` is now `{ clinicId, userId | null, roles, actorKind, requestId? }`. `withClinicTx` sets `app.user_id` only for a non-null user. `withAdminTx` takes an optional `requestId` in its scope object (the CLI's per-run ID) in addition to the plan's `{ clinicId, userId? }`.
- `loadAuthContext` returns `null` for "no `users` row" and `{ clinic: null, roles: [] }` for "user with no active membership", so step 2 can tell 403 `forbidden` from the deactivated check. A deactivated user is still returned (with `status`) so the pipeline checks status **before** membership.
- The audit diff redacts values under password/secret/token/otp/note-like keys as a safety net, **except booleans**. The first version redacted `mustChangePassword`, which the `user.password_reset` event needs, and the integration test caught it.
- `AuditAction` and `AuditInput` are not exported yet (knip flags unused exports). WP5 exports them when `platform` needs them.
- depcruise: new rule `admin-tx-cli-only` (verified to fire with a throwaway importer). WP5 still needs the separate rule change that lets `cli/**` import `db/client.ts`.
- `test/integration/helpers/raw-seed.ts` is a superuser seeding helper for WP3 tests. WP9's fixtures (built on the platform services) replace it.
- Counts after WP3: 68 unit tests (8 files), 51 integration tests (7 files).

### WP4 notes

- **Names:** env is `SUPABASE_PUBLISHABLE_KEY` (API) and `SUPABASE_SECRET_KEY` (CLI only), per the WP0 decision. `loadApiEnv` now requires `SUPABASE_URL` and the publishable key. `loadCliEnv` is new (`DATABASE_URL_API`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`). The API's env schema does not accept the secret key at all. `db:ping` no longer goes through `loadApiEnv` (it only needs a DB URL, so it keeps working without Supabase settings).
- **`jose@6.3.1`** added to `apps/api` (algorithms `ES256`/`RS256`, audience `authenticated`, issuer `{SUPABASE_URL}/auth/v1`, `sub` must be a UUID). The verifier takes injectable `keys` for unit tests.
- **Route guard:** implemented as an `onRoute` hook in `plugins/auth.ts` that (a) throws at boot for a `/v1` route without `config.access` and (b) appends the pipeline as that route's own `onRequest` hook. Public routes get no hook. Helpers: `publicAccess`, `anyRole`, `requireRole(...roles)`. `buildApp(env, overrides)` accepts `{ verifier, loadAuth }` for tests.
- **Check order inside step 2:** unknown user -> `forbidden`; **deactivated -> `account_deactivated` before the membership check** (a deactivated user has no active membership); no clinic or no roles -> `forbidden`; then must-change. Suspension wins over inactive when both apply (`access: "suspended"`).
- **Rate limiting vs auth:** the global `@fastify/rate-limit` hook runs before route-level `onRequest`, so the pipeline has not run yet at that point. WP6's per-user limit (5/min on the password route) must key on the verified user, so it should use rate-limit's `preHandler` hook option (or a `keyGenerator` that reads `req.auth` after the pipeline). Decide in WP6.
- **JWKS outage:** a failure to fetch the JWKS surfaces as 401 (the verifier throws). Acceptable for now. Revisit at deploy time (a 503 with an alert may be better).
- **Tests:** `jwt.test.ts` (verifier, incl. `alg: none` and an HS256 algorithm-confusion attempt), `auth-pipeline.test.ts` (steps and ordering with a stubbed `loadAuthContext`), and `auth-pipeline.int.test.ts` on real GoTrue tokens (incl. "deactivated in the DB only, JWT still valid", must-change, inactive/suspended, reinstate restoring access, ordering). A mutation check (disabling the deactivated check) fails two unit and two integration tests. Counts after WP4: **102 unit (10 files), 67 integration (8 files)**.
- **Test helpers:** `helpers/gotrue.ts` (create, sign in, delete a GoTrue user) is a stopgap; WP5/WP9 replace it. Local GoTrue limits sign-ins to about 30 per 5 minutes per IP, and this file uses about 13 now. WP9's per-file token cache matters once more suites sign in.
- **Local Node:** this machine has Node 22.14 while the repo pins Node 24 (`.node-version`; pnpm runs the code on its own Node 24 runtime). `pnpm add` re-resolves with the system Node and `engine-strict` rejected `tsup`'s range, so `jose` was added with `--config.engine-strict=false` for that one command. No repo config changed; CI (Node 24) installs from the lockfile.
- `apps/api/.env` (gitignored) got `SUPABASE_PUBLISHABLE_KEY` appended so `pnpm dev` still boots.

### WP5 notes

- **Design change found while building: directory lookups need two extra RLS terms (migration `0003_platform_lookup.sql`).** The CLI takes `--clinic <code>` and `--mobile`, but under WP2's policies a clinic or user is invisible until a context names it, so nothing could resolve a code or mobile to an id as `app_api`. Adding no security-definer function and no BYPASSRLS role, `clinics_select` and `users_select` each gained one OR term: `code = app.lookup_clinic_code()` and `mobile_e164 = app.lookup_mobile()`. These read transaction-local settings that only `withAdminLookupTx` sets (same file as `withAdminTx`, so depcruise `admin-tx-cli-only` covers it). SELECT only, one matching row, no new table referenced (no recursion), INSERT/UPDATE policies unchanged. `platform-rls.int.test.ts` gained 5 cases (exact match only, empty or partial values expose nothing, read-only, combines with a user context). **WP10 must record this in the ADR (§2) and DATA_MODEL.** It also resolves the WP2 note about the cross-clinic mobile pre-check.
- **`withAdminTx` now passes an audit context to its callback** `(tx, auditCtx)`: the actor is the platform admin, so `userId` is null even when the transaction sets `app.user_id` to write a user's own row. Without this, `user.created` would record the new user as the actor.
- **Failure ordering (all tested, including by mutation):**
  - `createUser`: GoTrue user first, then one DB transaction; if the DB step fails the GoTrue user is deleted (a failed delete is reported as `partial` with the user id).
  - `resetPassword`: the GoTrue call is **last inside** the DB transaction, so a GoTrue failure rolls the flag and audit back.
  - `deactivateUser` / `reactivateUser`: the DB commits first (access is blocked immediately); a failed ban call is `partial` (CLI exit code 2) and re-running is safe. Both are idempotent.
- **`createUser` takes an optional `initialPassword`** (dev seed and test fixtures only; the CLI does not expose it). It sets a known password and `must_change_password = false`, which WP9's fixtures need. Audit rows never contain passwords, names or mobile numbers (`user.created` stores roles and the flag).
- **CLI:** `src/cli/{index,runtime,confirm}.ts` + `commands/{clinic,user,db}.ts`, root shortcut `pnpm cli <command>`. Non-local targets print the target and need the environment name typed or `--yes` (never blocks in a pipe). Exit codes: 0 ok, 1 nothing done, 2 `partial`. Errors print a message, never a stack trace. depcruise: `src/cli/**` may import `db/client.ts` (for `initDb`/`closeDb`); rule comment and the `client.ts` header updated.
- **Seed (`pnpm db:seed`)** refuses non-local Supabase or DB hosts (both verified). Clinics `demo` (active; receptionist, doctor, owner+doctor) and `demo-inactive`; fixed public dev password `Demo1234pass`, documented in `.env.example`. Idempotent on the mobile (`PlatformError.reason = "mobile_registered"`).
- **`db:start` now runs `signing-key` first** (`scripts/ensure-signing-key.ts`: generates an ES256 JWK with `jose` in the same shape the Supabase CLI writes, mode 0600, no-op if present). Verified end to end: deleted the key, `db:stop`, `db:start`, and GoTrue then served the new key's `kid` (public part only). This also covers CI, whose integration job already calls `pnpm db:start`.
- **Local GoTrue sign-in rate limit** raised to 1000 per 5 minutes in `supabase/config.jsonc` (local stack only), because the suites now sign in dozens of users from one IP.
- **`.env`:** `SUPABASE_SECRET_KEY` appended to the gitignored `apps/api/.env` (Supabase CLI's fixed local key) so the CLI and seed run. The API process ignores it by design.
- **Tests added:** unit `temp-password`, `cli-confirm`, `supabase-auth` (error mapping never echoes a password; publishable vs secret key; no admin call without the secret key); integration `platform` (23), `supabase-auth` (5), `cli` (7, the real process), plus the 5 lookup RLS cases. Counts after WP5: **117 unit (13 files), 108 integration (11 files)**. Mutation checks (remove compensation; wrong audit action) each fail the expected test.
- Not done here (belongs to later WPs): the `/v1/me*` routes (WP6), fixtures built on the platform services and the CI key export (WP9), runbook and ADR text (WP10).

### WP6 notes

- **Routes** (`modules/account`): `GET /v1/me` and `POST /v1/me/password` use the own-account access (`allowPasswordChangeRequired`, `allowInactiveClinic`); `PATCH /v1/me` is `roles: "any"` only, so it is blocked while the password must change or the clinic is inactive (the web login page uses localStorage for the language until then). *Changed 23 Dec 2026:* `PATCH /v1/me` now uses the own-account access, because the first-login and inactive screens offer the language switcher. The service still refuses `fullName` and `email` in those states (`password_change_required`, `clinic_inactive`). `GET /v1/me` is built from what the pipeline already loaded: no extra queries, and it never returns the subscription state, suspension reason or user status. Roles are returned in the order owner, doctor, receptionist.
- **Per-user rate limit, resolved:** `@fastify/rate-limit` accepts `hook` per route, so the password route runs its limiter in `preHandler` (after the pipeline) and keys on `req.auth.user.id` (falls back to the IP). Mutation check: with the limiter in `onRequest` four tests fail. Side effects worth knowing: requests that fail body validation never reach `preHandler`, so they do **not** use up the 5 attempts (tested), and this route no longer falls under the global 300/min per-IP limit (GoTrue's own IP limits still apply). The counter is in memory per process: **several API instances would each allow 5/min, so scaling out needs a shared store** (note for the deploy).
- **`ChangePasswordRequest` is now `strictObject`** (shared): unknown fields are rejected with `validation_failed` instead of silently stripped. A weak or unchanged new password is therefore also caught by Zod first (400 `validation_failed`); `weak_password` (422) only appears if GoTrue's policy is ever stricter than the shared one.
- **Change-password flow as built:** verify the current password with a password grant (mobile taken from the verified membership, never from the request) and close that throwaway session; set the new password with the caller's own token; revoke other sessions; then clear `must_change_password` and audit `user.password_changed` in one transaction. Closing the throwaway session is best effort. **Revoking the others fails closed:** if it fails the request is a 500, the flag stays set, and nothing is audited. The user then simply enters the password they just chose as the "current" one (tested end to end).
- **Finding:** current local GoTrue already revokes the *other* sessions when a password is updated (checked directly: refresh of the second session fails with `refresh_token_not_found` even without `logout?scope=others`). The explicit call stays as defense in depth, because this behaviour may vary by GoTrue version and project config, and staging/prod are not tested yet (check at deploy time). Consequence for tests: the integration outcome check cannot tell the two apart locally; the unit test asserts the exact call order including the revoke, and the integration test covers the fail-closed path.
- **OpenAPI:** bearer security scheme added; the three routes document their 2xx and problem responses (the `Problem` schema is inlined per response; fine at this size, move to a shared `$ref` if the spec grows). `openapi.json` and `schema.d.ts` regenerated; `check:drift` clean.
- **Test harness gotcha:** `buildApp` closes the process-wide DB pool in its `onClose`, so closing a second app in the same test file closes the first one's DB. The fail-closed test re-runs `initDb` after closing its extra app. Keep in mind for WP9 suites that build several apps.
- **Tests added:** unit `account-service` (call order, error mapping, best-effort and fail-closed behaviour, no password in errors, `/me` shape), integration `account` (21: `/me` for each role incl. owner+doctor, must-change and inactive/suspended access, PATCH persistence and audit, rejected fields, password success with the flag, audit, old password dead and other session revoked, wrong current, weak/same password, unknown field, the 6th attempt giving 429 with a separate counter per user, invalid bodies not counting, deactivated user blocked, fail-closed recovery). Counts after WP6: **131 unit (14 files), 129 integration (12 files)**.

### WP7 notes

- **Deps** (web): `@supabase/supabase-js`, `react-hook-form`, `@hookform/resolvers`, `zod` (catalog). The browser env is `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` (renamed from the old `..._ANON_KEY` placeholder), plus optional `VITE_SUPPORT_EMAIL` / `VITE_SUPPORT_PHONE` for the inactive screen. The Supabase client is created lazily and is used only for sign-in, refresh and sign-out; data goes through the API with the access token as bearer (an `openapi-fetch` middleware adds it).
- **Gates** (`auth/Gate.tsx`): same order as the API pipeline: no session -> `/login`, then must-change -> `/change-password`, then clinic not active -> `/inactive`, then the app. Each screen is a `Gate allow=...` layout route, so an active user visiting `/inactive` is sent home. A server error on `/me` shows a Retry (it does not sign the user out); 401/403 are left to the global handler.
- **Global problem handler** (`auth/handle-problem.ts`, wired in `lib/query-client.ts` for every query and mutation): `unauthorized` -> sign out (expired notice); `account_deactivated` (and `forbidden` on `/me`) -> sign out (deactivated notice); `password_change_required` / `clinic_inactive` -> refresh `/me` and go to the matching screen. 4xx errors are not retried.
- **Sign-out** (`auth/logout.ts`): cancel requests, Supabase local sign-out, empty the query cache, remove every `oneswasth.*` storage key **except the language**, go to `/login?reason=...`. De-duplicated when several requests fail at once. The sign-out also flips the session state and the gate redirects to `/login` by itself, so the gate asks `currentLogoutPath()` for the same URL (found by a test: otherwise the notice was lost to whichever redirect ran last). Cross-tab sign-out also empties the cache (`SIGNED_OUT` listener).
- **Login**: mobile (normalized, same helper as the CLI and API) + password; the derived email never shows in the UI. Notices: wrong credentials (one message for a wrong mobile or password), deactivated (`user_banned`), rate limited, network, and the `?reason=expired|deactivated` banners. Forgot-password is guidance text only (no self-service reset in the MVP). The wireframe's "email or mobile" field is mobile-only here (decision from the plan).
- **Change password**: forced screen with a sign-out escape; client checks match/rules/same-as-current before calling the API; a wrong current password lands on its own field; other problems show as an alert. On success `/me` is refreshed and the gate opens the app. The form is one component, exported again in WP8 for the profile page.
- **Inactive screen** follows the wireframe (clinic, status pill, preserved/auto-restore box, support contact, check again, sign out). It never shows a suspension reason; the same page serves inactive and suspended with different wording.
- **Tests added** (web 38, was 8): problem routing, sign-out behaviour, and the whole gate/login/forced-change flow rendered through the real routes with a fake Supabase client and mocked API. Mutation check: removing the must-change gate fails 7 tests.
- **Open items**: the production bundle is one 500 kB+ chunk (supabase-js); route-level code splitting can wait until P9. Real-browser sign-in against the local stack is covered by the manual M1 walk-through (plan section 4), not by an automated test (Playwright deferred). The `/` route still renders the P0 hello page until WP8 builds the shell. Hindi copy for the new screens is a draft for P9.

### WP8 notes

- **Shell**: `app/shell/{nav,LeftRail,AppShell,ShellRoute}`. `navFor(roles)` builds the sections (reception, doctor, clinic setup) and de-duplicates shared paths, so the dashboard appears once for owner+doctor. The 240px rail is fixed from `lg` up; below it a top bar opens the same rail off-canvas (Radix Dialog, closes on navigation). The user block holds the name, Profile, the language switcher and Sign out.
- **Routing**: `/profile` is explicit; every other path under the shell is one splat route (`ShellRoute`). A path in the user's own nav shows `ComingSoonPage`; anything else, including `/`, goes to their home (`/dashboard`, or `/setup` for an owner only). This hides pages only; the API stays authoritative. `HelloPage` moved to `/dev/hello` (dev routes only).
- **Language**: `useChangeLanguage` saves with `PATCH /v1/me` first, writes the returned profile into the cache and only then switches i18n and localStorage; a failed save shows an error and changes nothing (tested, and a mutation that switches first fails the test). Signed out (login screens) it stays device-local. `useLanguageSync` applies the account's language when `/me` loads, so the account wins over what the device last used. `LanguageSwitcher` and the profile select share the hook.
- **Idle timeout** (`auth/idle-timeout.ts`): 2h, counted only from pointer/keyboard/touch input, written to `oneswasth.lastActivity` at most every 30s and shared by all tabs through localStorage; a 60s timer and window focus check it. Polling, refetches and tab visibility do not count. A session found at app start with a stale record is signed out before `/me` is fetched. The record is created at sign-in (`LoginPage`, not on the `SIGNED_IN` event, because supabase-js can re-emit that on tab refocus) and removed by sign-out. "A user-triggered API call counts" from the plan is not separate: every user-triggered call follows an input event.
- **Code layout**: `useAuth` and the context moved to `auth/auth-context.ts` to avoid an import cycle with the language and idle code. The change-password form is exported for the profile page.
- **Profile** is read-only (editing is P2): name, mobile as `+91 98765 43210`, optional email, clinic, role label, language select, the change-password form (with a success message), sign out.
- **Tests** (web 72, was 38): nav per role set, route guard redirects, `aria-current`, sign-out, language sync/save/failure, profile, idle timeout with fake timers (1h59m / 2h, input restarts, background does not count, other-tab activity, throttle, stale-on-start). Mutation checks: giving doctors the owner section fails 2 tests; switching language before the save fails 1.
- **Not done / open**: the unread-count badges and the clinic-level status in the wireframe rail wait for the queue (P4+). Tablet behaviour beyond the off-canvas rail is P9.

### WP9 notes

- **Fixtures** (`helpers/fixtures.ts`): `seedClinic({ subscription, suspended, users: { key: { roles, status, mustChange } } })` runs on the platform services (so it exercises the CLI path), signs every user in through GoTrue when they are created (so a user deactivated afterwards still has a real token), and returns ids, membership ids and tokens. Codes and mobiles are unique per run. `cleanup()` removes rows and auth users. The WP9 plan's `auth.ts` / `tokenFor` is folded into this: tokens are taken once at creation, which is the per-file cache.
- **Route collection**: `buildApp` got one test seam, `overrides.onRoute`, registered before any plugin so it sees every route (including test-only ones). Only routes under the access guard are collected; `/v1/openapi.json` is the single exempt route.
- **Cross-tenant suite**: the coverage rule is a pure function (`tenant-harness.ts`, with tests that it fails for a new unfixtured route, a stale entry, and an exemption with no reason). Fixture routes are called with A's token and B's ids and must answer 404 `not_found`; a foreign id is indistinguishable from a missing one; the same call on the caller's own id succeeds. Tampering: `clinicId` / `clinic_id` in query, body and headers never changes the clinic, writes no audit row in B and leaves B's rows alone (a clinic field in a PATCH body is rejected by the strict schema).
- **RLS backstop**: an unfiltered query inside `withClinicTx` returns only the caller's clinic, an unfiltered lookup of B's id finds nothing, and outside `withClinicTx` there are no rows. Mutation check: with RLS switched off on `clinic_memberships`, exactly these three tests fail while the explicit-filter route test still passes (the two layers are independent); RLS restored afterwards.
- **Role matrix** (`roles.int.test.ts`): every `/v1` route x {receptionist, doctor, owner, owner+doctor}, plus a coverage check that every collected route has a row. Test-only routes cover owner / doctor / receptionist / owner-or-doctor / any. Removing the `requireRole` check fails 8 cases. `POST /v1/me/password` is sent an empty body so it stops at validation (400), which still proves the pipeline let every role through.
- **CI**: the integration job exports `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from `supabase status -o env` into `GITHUB_ENV` (masked) after `db:start`; the signing key is already generated inside `db:start`. This cannot be run locally; the first CI run is its test.
- **Counts**: integration 180 (was 129; 14 files), unit 198 across the repo.

### Before and after (19 Dec 2026)

| Metric | Before (WP0) | After (WP10) |
|---|---|---|
| Unit tests (`pnpm test`) | 6 files / 24 tests | 20 files / 198 tests |
| Integration tests (`pnpm test:int`) | 4 files / 16 tests | 14 files / 180 tests |
| depcruise | 85 modules, 121 dependencies, 0 violations | 181 modules, 423 dependencies, 0 violations |
| Web bundle | JS 572.22 kB (177.66 kB gzip), CSS 38.65 kB (11.17 kB gzip) | JS 883.77 kB (263.25 kB gzip), CSS 40.84 kB (11.69 kB gzip) |
| `apps/api/openapi.json` sha256 (first 16) | `9f24a08701345c4f` | `9c341a7f126b0e54` |
| Migrations | 1 (`0000_app_helpers`) | 4 (`0000_app_helpers` plus `0001_platform_core`, `0002_platform_rls`, `0003_platform_lookup`) |
| Diff against `main` | n/a | 148 files, +12,847 / -159 |

### WP10 notes (close-out)

- **Docs updated:** ADR §2 (user-scoped RLS step 2, route access guard, directory lookup policy), §4 (multi-role allowlist, no acting role, change-password flow, 2h idle, CLI-only secret key), §8 (ProblemCodes), §9 (`actor_roles`), §11 (Playwright deferred, harness built); `DATA_MODEL.md` (RLS notes without the security-definer sentence, membership rule, `actor_roles`, profile tables are P2); `ROADMAP.md` (P1 items, M1 as 🟡 until deployed, deploy deadline before P4, first-login wireframe note, UI-parity note); `docs/runbooks/ENVIRONMENTS.md` (env matrix, Supabase Auth settings, local setup, "Provisioning a clinic with the CLI", gotchas); `CLAUDE.md` (plan pointer, access guard, audit, admin tx, `db:seed`, harness rules, module list).
- **Maintenance checklist:** `knip` clean; `pnpm audit --prod` found no known vulnerabilities; `pnpm outdated -r` shows only `knip` 6.56.2 to 6.57.0, `@types/node` 24 to 26 (kept on 24 to match the Node 24 runtime) and `typescript` 6 to 7 (a major; revisit separately); merged branches: none besides this one; doc drift checked ADR vs runbook vs `.env.example` vs code (the `VITE_SUPABASE_ANON_KEY` name was the only drift, now `VITE_SUPABASE_PUBLISHABLE_KEY`).
- **Bundle size:** the JS bundle grew by about 310 kB (supabase-js, react-hook-form, router and screens) and Vite warns about a chunk over 500 kB. Route-level code splitting is a P9 item.

### Deviations and open items

- **Idle limit:** the user confirmed **2h** (the auto-memory note that said 8h was stale).
- **Acting role on writes:** decided, none in the MVP (see §1).
- **Test seam in production code:** `buildApp` accepts an `onRoute` override (used only by the cross-tenant and role suites to collect routes).
- **Extra migration `0003_platform_lookup.sql`:** not in the plan. The CLI needed to find a clinic by code or a user by mobile under RLS; solved with two SELECT-only lookup settings instead of a definer function (recorded in ADR §2 and DATA_MODEL).
- **Fixtures instead of `auth.ts` / `tokenFor`:** tokens are taken once at user creation in `helpers/fixtures.ts`.
- **`ChangePasswordRequest` is a strict object** (unknown fields rejected), which the plan did not specify. The password route's per-user rate limit runs in `preHandler` (after the auth pipeline) so it can key on the verified user.
- **Local GoTrue already revokes other sessions on a password change.** The explicit revoke stays as defense in depth; staging and prod are unverified (runbook gotcha).
- **"A user-triggered API call counts as activity"** (idle timeout) is not a separate rule: every user-triggered call follows an input event.
- **Sign-out redirect race** (found by a test): the sign-out also flips the session state, so the route gate redirects to `/login` itself. Both now go to the same URL (`currentLogoutPath()`), otherwise the "session expired" notice was lost.
- **Mobile-only login:** the `auth_login` wireframe says "Email or Mobile Number"; P1 is mobile-only by decision.
- **Remaining gaps (carried forward):**
  - **UI parity with the wireframes is unverified.** The screens were built from the wireframe HTML and design tokens and checked only by DOM tests, never visually side by side. Known differences: no "email or mobile" field and no `+91` prefix, no preview-state tabs, "Forgot password?" is plain text instead of a link; the inactive screen shows support contact links only when `VITE_SUPPORT_EMAIL` / `VITE_SUPPORT_PHONE` are set (the wireframe has an expandable "Contact support" button) and lacks the header's account chip; the rail has no queue or follow-up count badges (queue is P4+) and uses my own section labels; the profile is read-only (the wireframe has Save Changes; editing is P2); several nav icon names were picked by hand and not checked against the font; language switcher placement, the mobile off-canvas rail and the "Coming soon" card are not in any wireframe; spacing, widths and focus styling were not measured. A screenshot-based side-by-side pass is owed (see ROADMAP P1 note).
  - **Hindi text is draft** for native review in P9.
  - **Rate-limit store is in memory per process:** a shared store is needed before the API runs on more than one instance.
  - **A JWKS outage surfaces as 401** (may become 503 later).
  - **Manual M1 walk-through, CI on the PR and the cloud deploy** are not done (see §4 and §6).

# OneSwasth — post-P1 hardening, refactor & cleanup plan

> **Phase:** between P1 and P2 · **Estimate:** 4–5 dev-days · **Status:** ✅ done 20 Dec 2026 (WP0 to WP9 committed on `feat/p1-platform-core`; see Implementation notes)
> **Goal:** a clean, consistent, secure base before P2 adds clinic setup. Remove what is redundant, wrap what is repeated, fix the security gaps found in the post-P1 review, and leave every rule enforced by a tool or a test where possible.
> **Sources of truth:** `CLAUDE.md` (hard rules), `ARCHITECTURE_DECISIONS.md` (ADR), `PROJECT_SUMMARY.md` §4 (frozen invariants), `docs/plans/P1_PLATFORM_CORE.md` (what P1 built, and its deviations).

## 0. Ground rules

- **Branch: `feat/p1-platform-core`** (user decision). The work is more commits on the P1 branch, so P1 and its hardening ship as one PR. One commit per work package (split a large WP). Ask the user before pushing or opening the PR.
- **Commits have the user as sole author.** No Claude co-author trailers (user preference; it overrides the default attribution).
- **No global installs.** Everything runs through `corepack pnpm`.
- **Refactor existing code only** (user decision). No new P2+ primitives such as `expectedVersion` helpers, idempotent-create helpers, `clinic_date` or a `features/` folder. Those arrive with the phase that needs them.
- **Behaviour-preserving by default.** The only intended behaviour changes are the ones in WP1 (hello removed) and WP6 (security), each listed with the tests that prove it. Every WP ends green on `lint`, `typecheck`, `depcruise`, `knip`, `test` and `check:drift`. Run `test:int` after WP2, WP3, WP4, WP5 and WP6.
- **`openapi.json` is a tripwire.** It changes in WP1 (hello removed) and WP6 (`service_unavailable` added to responses). In every other WP it must be byte-identical. Any other diff means an accidental contract change: stop and explain it.
- **Migrations:** only WP6 adds one (`0004`). After WP2 and WP3, `corepack pnpm db:generate` must produce **no** new migration (the enum refactor must not change the schema).
- If an item turns out larger or riskier than described, write it under *Implementation notes*, skip it and move on. Don't expand the scope.

## 1. Decisions taken (20 Dec 2026, with the user)

| Topic | Decision |
|---|---|
| Branch | Same P1 branch, single PR. |
| P0 hello scaffold (`GET /v1/hello`, `HelloPage`, `HelloResponse`) | **Remove it.** `/health` stays for Railway. |
| Revoke old access tokens after a password change/reset | **Yes** (WP6b). |
| Make GoTrue require the current password | **Yes** (WP6c), spike first; needs a Supabase dashboard setting on staging/prod (user step). |
| JWKS outage | **503 `service_unavailable`, not 401** (WP6a). |
| Separate DB role for the admin CLI (`app_admin`) | **Not now.** Residual risk is documented in ADR §2. WP5 adds a cheaper guard: a test confines the lookup settings to one file. |
| Foundations for later phases | **Existing code only** (see ground rules). |

## 2. Baseline (WP0: record before touching anything)

Record in *Implementation notes*, so the close-out can compare:

- `corepack pnpm lint | typecheck | depcruise | knip | test | check:drift`: all green. Note the unit test count per project (shared, api-unit, web) and the depcruise module count.
- `corepack pnpm test:int`: green; note the count.
- `corepack pnpm --filter @oneswasth/web build`: JS/CSS sizes (raw and gzip).
- `shasum -a 256 apps/api/openapi.json apps/web/src/lib/api/schema.d.ts`.
- `git ls-files | wc -l`.

---

## 3. Findings this plan addresses

Collected from a read of all of `apps/`, `packages/`, the migrations, CI and the tests on 20 Dec 2026. Each one maps to a WP.

### Security

| # | Finding | Severity | WP |
|---|---|---|---|
| S1 | `trustProxy: true` (`app.ts`) trusts **every** `X-Forwarded-For` hop, so `req.ip` is the left-most, client-supplied address. Anyone can rotate fake IPs and bypass the global 300/min rate limit. | High | 5 |
| S2 | After "sign out other sessions" (password change) or a CLI password reset, the other sessions' **access tokens stay valid for up to 1 h** (`jwt_expiry`). GoTrue's logout only revokes refresh tokens. The code comment says "success always means the old sessions are gone", which is not true. | High | 6b |
| S3 | Any signed-in user can call GoTrue `PUT /auth/v1/user` directly (the publishable key is public) and **change the password with only an access token**. That skips the current-password check and our audit row. A stolen token is enough to take over the account. | High | 6c |
| S4 | A JWKS fetch failure becomes 401, and the SPA's global handler signs out on 401. A short Supabase blip **signs out every active user**. | Medium (availability) | 6a |
| S5 | `CORS_ORIGIN_PATTERN` is used unanchored. A pattern written without `^…$` would also match `https://x.pages.dev.evil.com`. `credentials: true` is set but the API uses bearer tokens only. | Medium | 5 |
| S6 | Bootstrap default privileges grant **DELETE** on every future `app` table to `app_api` and `app_worker`. "No hard deletes" then depends on each migration remembering a REVOKE. | Medium (defence in depth) | 5 |
| S7 | Fastify's default request log line includes the full URL **with query string**. P3's patient search (`?q=<name or mobile>`) would write PHI to the logs. | Medium (latent) | 5 |
| S8 | `app.lookup_clinic_code` / `app.lookup_mobile` widen RLS for any `app_api` session that sets them. Only depcruise (import of `with-admin-tx.ts`) keeps them out of the API. `set_config` is called from 3 files. | Low (accepted, see §1) | 3, 5 |
| S9 | `VITE_SHOW_DEV_ROUTES` is read with `Boolean(...)`, so `"0"` or `"false"` **enables** the dev routes. | Low | 7 |
| S10 | `write-headers.ts` writes a CSP with empty API/Supabase origins when the build env is missing. That fails closed (the app breaks), but silently. Headers lack `Strict-Transport-Security`, `Cross-Origin-Opener-Policy` and `object-src 'none'`. | Low | 5 |
| S11 | CI uses third-party actions by tag (`pnpm/action-setup@v6`, …), not by commit SHA. | Low (supply chain) | 5 |
| S12 | GoTrue admin paths interpolate `id` without encoding (`/admin/users/${id}`). Callers pass DB UUIDs today. | Low | 4 |
| S13 | No hard timeout on shutdown. A hung `app.close()` or `boss.stop()` keeps the process alive until Railway kills it. | Low | 4 |

### Redundancy and maintainability

- **P0 scaffolding still live:** `/v1/hello`, `HelloPage`, `HelloResponse`, `hello.*` i18n keys, `hello-page.test.tsx`, a role-matrix row, and the i18n test built on `HelloPage`. Dev sticker-sheet strings (`dev.*`) ship inside the `common` namespace.
- **Hand-written literal unions duplicate DB enums:** `"active" | "deactivated"` (users, memberships), `"active" | "inactive"` (subscription), `"en" | "hi"` (`account.repo.ts`), `"owner" | "receptionist" | "doctor"` (`platform.repo.ts`). Only `Role` and `Language` are derived from shared Zod enums.
- **Role ordering is written three times** (`account.service.ts` `ROLE_ORDER`, `platform.service.ts`, `account.int.test.ts`). Clinic access (`active | inactive | suspended`) is derived in `plugins/auth.ts` only, but the CLI re-derives it by hand.
- **Pointless casts:** `MobileE164` is a plain `string`, so `user.mobileE164 as MeResponse[...]` and `as Parameters<typeof loginEmailFor>[0]` do nothing.
- **`AppError(code, status)`:** the status is passed by hand on every throw, although each code has one status. Titles live in the error plugin, statuses at the throw sites.
- **Transaction context:** `set_config(...)` appears in `with-clinic-tx.ts`, `with-admin-tx.ts` and `auth-context.ts`, one round trip per setting. `withClinicTx` with a user costs 2 extra round trips per request.
- **Route boilerplate:** every guarded route repeats `security`, `401: Problem`, `403: Problem`. The account module redefines an `ownAccount` preset. `PATCH /me` writes `{ roles: "any" }` inline instead of `anyRole`. The password route re-parses the bearer token and has an "unreachable" throw.
- **`platform.service.ts` is 520 lines** in one closure. The same unique-violation → `PlatformError` mapping is written 5 times. Input checks are hand-rolled (`nonBlank`, ad hoc `z.email()`). `changeClinic` has unreadable `Parameters<Parameters<…>>` types.
- **CLI:** `yes()` option is defined twice.
- **Web layering is inverted:** `lib/query-client.ts` imports `auth/*` and `app/navigation`, and owns `logout()`. `ProfilePage` imports `ChangePasswordForm` from another page. `ME_KEY` exists but `query-client.ts` uses the literal `["me"]`. `unwrap` and `expectNoContent` duplicate the error parsing. `formatMobile` lives in `ProfilePage`. `Field` and `PasswordField` duplicate label/helper/error wiring. `import.meta.env` is read in 5 files. `VITE_APP_ENV` is declared and documented but unused. `i18n/index.ts` has a stale "P1 moves persistence…" comment.
- **Shared contracts don't mirror API modules:** `api/me.ts` holds the account module's contracts, while `ChangePasswordRequest` sits in `auth/password.ts` beside the password policy.
- **Integration test boilerplate:** `initDb` + `makeTestApp` + `createFixtures` + cleanup is repeated in most `*.int.test.ts` files.

### Considered and kept as is

- `pagination.ts` (`PaginationQuery`, `paginated`): unused by the apps, but it is the ADR §8 list contract that P3 needs; it is tested. Keep.
- Reserved `ProblemCode`s (`stale_version`, `invalid_transition`, `doctor_unavailable`, `duplicate_active_visit`): ADR §8 contract. Keep.
- `supabase/config.jsonc` is mostly the CLI template. Keep it close to upstream so CLI upgrades diff cleanly.
- The Supabase session in `localStorage` (supabase-js default) is accepted for an SPA with a strict CSP.
- The in-memory rate-limit store is fine with one API instance (already documented in the account routes).

---

## 4. Work packages (in order)

### WP0 — Baseline (≈0.1 d)

- Confirm the branch is `feat/p1-platform-core` and the tree is clean. Record the baseline (§2).

### WP1 — Remove the P0 hello scaffold (≈0.25 d) · *behaviour change*

- **API:** delete `helloRoutes` from `modules/system/system.routes.ts`. `systemModule` keeps `/health` only and no longer needs a `/v1` prefix. Drop the `/v1/hello` row from `roles.int.test.ts` `MATRIX` and its case in `system.int.test.ts`.
- **Shared:** delete `src/api/hello.ts` and its export.
- **Web:** delete `pages/HelloPage.tsx`, the `/dev/hello` route and `test/pages/hello-page.test.tsx`. Remove the `hello.*` keys from `en` and `hi` `common.json`.
- **i18n test** (`test/i18n.test.tsx`): rewrite it against `LoginPage`, which has its own `LanguageSwitcher` and needs no API mock. Assert the `<html lang>` on init and the hi ↔ en switch on a login string.
- **Dev strings:** move the `dev.*` keys from `common` into a new `dev` namespace (`en/dev.json`, `hi/dev.json`, registered in `shared/src/i18n/index.ts`). `ComponentsPage` uses `useTranslation("dev")`.
- `corepack pnpm gen`: `openapi.json` and `schema.d.ts` lose `/v1/hello` (expected).
- Commit: `chore: remove the P0 hello scaffold`.

### WP2 — Shared contracts and domain types (≈0.5 d)

- **Domain enums in shared** (new `src/domain/status.ts`, exported from the index): `UserStatus` (`active|deactivated`), `MembershipStatus` (`active|deactivated`), `SubscriptionStatus` (`active|inactive`), `SetupStatus` (`setup_incomplete|pending_activation|active`). Build the Drizzle enums in `db/schema/platform.ts` from them, the same way as `Role` and `Language` (`tuple(X.options)`).
- **`clinicAccessOf({ subscriptionStatus, suspendedAt })`** in shared next to `ClinicAccess` (suspension wins). It replaces `clinicAccess()` in `plugins/auth.ts` and the hand-written derivation in `cli/commands/clinic.ts`.
- **`sortRoles(roles)`** in `auth/roles.ts` (owner, doctor, receptionist). Use it in `account.service.ts`, `platform.service.ts` and `account.int.test.ts`.
- **`formatIndianMobile(e164)`** in `auth/mobile.ts` (`+91 98765 43210`). It replaces `formatMobile` in `ProfilePage`.
- **Replace literal unions** with the shared types: `db/auth-context.ts` (`AuthContext`: derive from the table's `$inferSelect` with `Pick`), `account.repo.ts` (`Language`), `platform.repo.ts` (`Role`, `MembershipStatus`), `scripts/seed-local.ts`, `test/integration/helpers/fixtures.ts`.
- **Remove the no-op casts** around `mobileE164` (`account.service.ts`, `account.routes.ts`).
- **Mirror the API modules:** rename `src/api/me.ts` → `src/api/account.ts` and move `ChangePasswordRequest` there from `auth/password.ts`, which keeps only the `NewPassword` policy. Rule for later phases (goes into CLAUDE.md in WP9): one `shared/src/api/<module>.ts` per API module.
- Tests: shared unit tests for `clinicAccessOf`, `sortRoles` and `formatIndianMobile`. Update the imports in the existing tests.
- Check: `db:generate` produces no migration; `openapi.json` unchanged.
- Commit: `refactor(shared): domain enums, role/access/mobile helpers, contracts per module`.

### WP3 — API core: errors, transaction context, auth plugin (≈1 d)

- **Problem catalog** (`lib/errors.ts`): `PROBLEMS: Record<ProblemCode, { status: number; title: string }>`. Its `Record` type makes a new `ProblemCode` fail typecheck until it gets a status and title. `AppError` becomes `new AppError(code, { detail?, status? })`. The status comes from the catalog; the override exists only for the `fromStatus` path (413, 415, …). The error plugin reads titles from the catalog (delete its `TITLES`). Update every throw site. Unit test: every code has a 4xx/5xx status and a non-empty title.
- **One place sets transaction context** (new `db/tx-context.ts`):
  - `setTxContext(tx, { clinicId?, userId?, lookupClinicCode?, lookupMobile? })` sets every given value in **one** `select set_config(...), set_config(...)` statement. That saves a round trip per `withClinicTx`.
  - Add `withUserTx(userId, fn)` (user-only context, used by `loadAuthContext`).
  - `withClinicTx` and `withAdminLookupTx` call `setTxContext`.
  - Afterwards, `set_config` and the `app.lookup_*` names appear in this file only. WP5 adds the test that keeps it that way.
- **Split `plugins/auth.ts`** into a folder, keeping the public names:
  - `plugins/auth/access.ts`: `RouteAccess`, `publicAccess`, `anyRole`, `requireRole`, and a new **`ownAccount`** preset (moved from the account routes).
  - `plugins/auth/pipeline.ts`: the five steps, unchanged in order.
  - `plugins/auth/schema.ts`: **`guardedSchema({ tags, summary, body?, params?, querystring?, response })`**. It adds `security: [{ bearerAuth: [] }]` plus `401`/`403: Problem`, and `400: Problem` when a body, params or querystring is declared. This beats mutating the schema in an `onRoute` hook, because `@fastify/swagger` registers before the auth plugin.
  - `plugins/auth/index.ts`: the plugin, the type augmentation and the re-exports.
  - The verified bearer token goes on `req.auth.accessToken`, so the password route stops re-parsing the header and drops its "unreachable" throw. `req.auth` is never logged (the logger only serializes `req`).
- **Account routes** use `guardedSchema`, `ownAccount` and `anyRole` (for `PATCH /me`).
- Check: `openapi.json` **byte-identical** (if `guardedSchema` reorders keys, `gen-openapi` already sorts them; any real diff is a bug). `test:int` green.
- Commit: `refactor(api): problem catalog, single tx-context setter, auth plugin split`.

### WP4 — API modules, CLI and small fixes (≈0.75 d)

- **Split `modules/platform/platform.service.ts`** behind the unchanged `createPlatform(deps)` and `Platform` type:
  - `platform.lookup.ts`: `clinicByCode`, `resolveUser`, `needClinic`, `mobileOrThrow`
  - `platform.clinics.ts`: create, subscription, suspend, reinstate, show
  - `platform.users.ts`: create, add role, reset password, deactivate, reactivate, `followUp`
  - `platform.service.ts`: wires them together with the shared `deps`/`scope`
- **`rethrowUnique(err, { [constraint]: () => PlatformError })`** in `platform.errors.ts` replaces the 5 copies of the unique-violation mapping.
- **Zod input schemas** for the platform inputs (`ClinicCode`, a trimmed non-blank `Name`, optional email, IANA timezone refine), parsed once at each service entry and mapped to `PlatformError("invalid", …)` with the same messages as today. `cli.int.test.ts` and `platform.int.test.ts` must pass unchanged. That proves the operator-facing messages are kept.
- **`changeClinic`** typed with `Tx` and `ClinicCtx` directly.
- **CLI:** `cli/options.ts` exports `yesOption()`; `clinic.ts` and `user.ts` use it.
- **`lib/supabase-auth.ts`:** admin paths use `encodeURIComponent(id)`, and the admin methods assert `Uuid` first (S12). Unit test.
- **`db/health.ts`:** clear the ping timeout when the query wins.
- **`lib/shutdown.ts`:** force `process.exit(1)` after 10 s if `stop()` hangs (S13). Unit test with fake timers.
- Commit: `refactor(api): split platform services, unique-violation helper, CLI options, small fixes`.

### WP5 — Security fixes without user-visible change (≈0.75 d)

- **S1 trust proxy:**
  - New env var `TRUST_PROXY_HOPS` (int ≥ 0, default `1`: Railway's edge proxy). It is passed to Fastify as `trustProxy: <n>` (0 → `false`), so only the last *n* hops are trusted.
  - Add it to `.env.example` (local `0`) and the runbook matrix.
  - Unit test (`app.inject` with `remoteAddress` and a spoofed `X-Forwarded-For: 1.1.1.1, 2.2.2.2`): `req.ip` is the right-most hop for 1, and the socket address for 0. Add a rate-limit test showing that rotating spoofed left-most entries does not reset the bucket.
  - Note for the deploy before P4: confirm the hop count on Railway by logging `req.ip` against a known client IP once.
- **S5 CORS:** compile the pattern as `new RegExp(\`^(?:${pattern})$\`)`, so it is always anchored. Set `credentials: false`. Unit tests: an anchored match, a suffix attack rejected, and no `Access-Control-Allow-Credentials` header.
- **S7 PHI-safe request logs:** add a `req` serializer in `lib/logger.ts` that logs `method`, the **path without the query string**, `remoteAddress`, and the request id. Unit test: a request to `/v1/x?q=Sharma` logs no `Sharma`. Also note in `logger.ts`: pino's `*.field` redaction reaches one level deep only, so it is a safety net and not a licence.
- **S6 no DELETE by default** (`db/bootstrap/bootstrap.sql`):
  - Default privileges grant `SELECT, INSERT, UPDATE` only.
  - Add an idempotent `ALTER DEFAULT PRIVILEGES … REVOKE DELETE ON TABLES FROM app_api, app_worker`, so environments that already ran the old bootstrap get fixed too.
  - The P1 tables already have DELETE revoked (0002), so no migration is needed.
  - Integration test (`grants-rls.int.test.ts`): `pg_default_acl` for `app_owner` in schema `app` grants no `d` (DELETE) to the runtime roles, and no `app` table grants DELETE or TRUNCATE to them.
  - Test cleanup connects as `postgres` (`raw-seed.ts`), so it is unaffected.
  - **User step:** re-run the bootstrap on staging (runbook, WP9).
- **S8 confine the lookup settings:** a unit test (`test/unit/tx-context-confinement.test.ts`) scans `apps/api/src/**` and fails if `set_config` or `lookup_clinic_code` / `lookup_mobile` appear outside `db/tx-context.ts` and the migrations. The ADR §2 text states the residual risk (any `app_api` session *could* set them) and why it was accepted.
- **S10 web headers** (`apps/web/scripts/write-headers.ts`):
  - When `CF_PAGES` is set (Cloudflare Pages builds), fail the build if `VITE_API_URL` or `VITE_SUPABASE_URL` is missing. CI and local builds stay lenient.
  - Add `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `Cross-Origin-Opener-Policy: same-origin` and `object-src 'none'` to the CSP.
  - Unit test the header builder: extract a pure `buildHeaders(env)` and test it.
- **S11 CI:** pin `actions/checkout`, `actions/setup-node` and `pnpm/action-setup` to full commit SHAs with a `# vX.Y.Z` comment (look the SHAs up with `gh api`). Dependabot's `github-actions` entry keeps them updated.
- Commit: `fix(security): trusted proxy hops, anchored CORS, PHI-safe request logs, no default DELETE, header hardening`.

### WP6 — Security fixes with behaviour change (≈1 d)

**WP6a — JWKS outage → 503 (S4)**
- Shared: add `ProblemCode` `service_unavailable`, with `en` and `hi` messages in `errors.json` (the parity test enforces both). Add it to the WP3 catalog: 503, "Service unavailable".
- `lib/jwt.ts`: classify failures. Token faults (`JWTExpired`, `JWTClaimValidationFailed`, `JWSSignatureVerificationFailed`, `JWSInvalid`, `JWTInvalid`, `JOSEAlgNotAllowed`, `JWKSNoMatchingKey`, a missing or invalid `sub`/`iat`) throw `InvalidTokenError`. Anything else (`JWKSTimeout`, fetch or network errors, a non-200 JWKS response) throws `VerifierUnavailableError`. The pipeline maps the first to 401 and the second to 503. **Unknown errors map to 503:** still denied, so failing that way is safe.
- Add `503: Problem` to `guardedSchema` (this changes `openapi.json`, as expected).
- Web: no handler change is needed. `routeProblem` ignores the code, the query retries once (5xx), and `Gate` shows its error/retry state. Add a web test: a 503 on `/v1/me` shows retry and does **not** sign out.
- Tests: unit tests (`jwt.test.ts` with an injected `keys` that throws each kind; `auth-pipeline.test.ts`: 401 vs 503).

**WP6b — Revoke access tokens issued before a password change or reset (S2)**
- **Migration `0004`** (`db:generate`): `users.tokens_valid_after timestamptz NULL`. Commit it with its snapshot.
- `lib/jwt.ts`: the verifier returns `{ userId, issuedAt }` (`iat` in seconds; a token without `iat` is invalid). `loadAuthContext` also selects `tokensValidAfter`.
- **Pipeline step 1b**, after membership is loaded: when `tokensValidAfter` is set and `issuedAt + 5 < floor(tokensValidAfter / 1000)`, return 401 `unauthorized`. The 5 s leeway absorbs clock skew between GoTrue and the DB, so a token minted just after the change is never rejected. A token from the few seconds before the change survives (accepted; documented).
- **Writers** set `tokens_valid_after = now()` (DB clock) in the same transaction as their audit row:
  - `markPasswordChanged` (account module)
  - `platform.resetPassword` (CLI). This is a behaviour change: today a reset leaves existing sessions alive but limited to the own-account routes. Now they are signed out, and the user signs in with the temporary password.
  - Deactivation needs nothing: the status check already blocks every request.
- **SPA:** after a successful `POST /v1/me/password`, call `getSupabase().auth.refreshSession()` before refreshing `/me`. The caller's own refresh token survives `logout(scope=others)`, so it gets a new token with a new `iat`. If the refresh fails, sign out with reason `expired` (the user signs in with the new password). This applies to both the forced screen and the profile form.
- Fix the comment in `account.service.ts` ("success always means the old sessions are gone"): now it is true for access tokens too.
- Tests (integration, `account.int.test.ts`):
  - a second session's access token gets 401 right after the change
  - the caller's refreshed token works
  - after a CLI reset, the user's old token gets 401
  - a token issued after the change works
  - Also update the web tests for the refresh call and the refresh-failure sign-out.

**WP6c — GoTrue requires the current password (S3)** · *spike first (≤0.25 d)*
- **Spike (locally):**
  - Set `"require_current_password": true` under `auth.email` in `supabase/config.jsonc`, restart the stack, and call `PUT /auth/v1/user` with and without the current password.
  - Record the exact body field (expected: `current_password`), the error code for a wrong or missing one, and the GoTrue version in *Implementation notes*.
- **If it works:**
  - `updatePassword(accessToken, newPassword, currentPassword)` sends it.
  - Map GoTrue's wrong-password code to `current_password_incorrect` (400).
  - Then **remove the separate password-grant check** in `changePasswordInAuth` (step 2, and its throwaway session), because GoTrue now does that check atomically. One fewer GoTrue round trip.
  - Keep `logout(…, "others")` and its fail-closed behaviour.
  - Update the unit test (`account-service.test.ts`: call order and error mapping) and add an integration test: a direct `PUT /auth/v1/user` with only an access token is rejected.
  - **User step:** turn on the same setting in the Supabase dashboard for staging and prod (runbook, WP9).
- **If it does not work** (setting missing in this GoTrue version, or it also blocks the admin `PUT /admin/users/:id` used by the CLI):
  - Revert the config.
  - Write the residual risk into ADR §4 (a stolen access token can change the password until it expires; WP6b limits the damage, because the password change itself does not revoke the attacker's token, but any later legitimate change or reset does).
  - Keep the current flow.
- Commit(s): `feat(security): 503 on JWKS outage`, `feat(security): revoke access tokens issued before a password change`, `feat(security): GoTrue requires the current password`.

### WP7 — Web refactor (≈0.75 d)

- **Layering:**
  - `lib/` imports only `lib/` and `@oneswasth/shared`.
  - Move `logout()`, the `queryClient` singleton and the problem-routing deps out of `lib/query-client.ts` into `auth/session.ts`. `lib/query-client.ts` keeps only `createQueryClient({ onProblem })`.
  - `app/navigation.ts` stays where it is.
  - Update the imports in `LeftRail`, `ProfilePage`, `InactiveClinicPage`, `ChangePasswordPage`, `AuthProvider` and the tests.
- **New depcruise rules** (in `.dependency-cruiser.cjs`; they guard the structure that exists today):
  - `web-lib-is-leaf`: `apps/web/src/lib/**` → no `auth|app|pages|components`
  - `web-ui-primitives`: `components/ui/**` → only `lib/**`
  - `web-pages-are-leaves`: only `app/router.tsx` (and tests) import `pages/**`; pages don't import other pages
- **`ChangePasswordForm`** moves to `components/ChangePasswordForm.tsx`, so `ProfilePage` no longer imports from `pages/auth/ChangePasswordPage`. Its nested message ternaries become a `code → i18n key` map.
- **`roleLabel`** moves from `app/shell/nav.ts` to `auth/roles.ts` (used by the shell and the profile).
- **Query keys:** `auth/query-keys.ts` exports `ME_KEY`. Every `["me"]` literal (including `query-client.ts`'s `isMeQuery`) uses it.
- **API client** (`lib/api/client.ts`):
  - `unwrap` and `expectNoContent` share one `toApiError(res)`.
  - Add `errorKey(err)` → `errors:<code>` (falls back to `internal_error`), used by `Gate` and `ChangePasswordForm`.
- **Forms:** extract `FieldShell` (label, `aria-describedby`, helper/error text) from `components/ui/input.tsx`. `Field` and `PasswordField` both use it. The DOM output stays the same, and the existing auth-flow tests prove it.
- **Config:** add `src/config.ts`, one typed reader of `import.meta.env`: `apiUrl`, `supabase` (url, key, `isConfigured`), `support` (email, phone), `showDevRoutes` (`DEV || VITE_SHOW_DEV_ROUTES === "1" || === "true"`, fixing S9). It replaces the direct reads in `router.tsx`, `supabase.ts`, `api/client.ts` and `InactiveClinicPage.tsx`. Unit test for `showDevRoutes`.
- **Remove `VITE_APP_ENV`** (unused) from `vite-env.d.ts`, `apps/web/.env.example` and the runbook matrix.
- Remove the stale comment on `setLanguage` in `i18n/index.ts`.
- **`AppShell`:** the arbitrary `shadow-[0_8px_24px_…]` becomes a design token in `styles/tokens.css` (for example `--shadow-drawer`), if the design system defines one; otherwise leave it and note it.
- Commit: `refactor(web): layering rules, session wiring, shared form shell, typed config`.

### WP8 — Test helpers (≈0.25 d)

- `test/integration/helpers/suite.ts`: `useApiSuite({ extend? })` registers `beforeAll`/`afterAll` for `initDb(URLS.api)`, `makeTestApp(extend)`, `createFixtures()` and their cleanup (`fx.cleanup`, `app.close`, `closeDb`). Return a getter object (`suite.app`, `suite.routes`, `suite.fx`). Adopt it in the suites that repeat this (account, auth-pipeline, roles, cross-tenant, audit, platform, clinic-tx, auth-context). Suites that need a different setup stay as they are.
- No test may be lost: the per-file counts before and after must match (WP0 baseline plus the WP1/WP5/WP6 additions and removals).
- Commit: `test(api): shared integration suite setup`.

### WP9 — Docs and close-out (≈0.5 d)

- **ADR:**
  - §2: trusted proxy hops; one tx-context setter; the lookup-setting residual risk and its confinement test; JWKS → 503; token revocation (`tokens_valid_after`, 5 s leeway)
  - §4: the change-password flow after WP6c (or the documented residual risk); a CLI reset now signs out existing sessions
  - §8: `service_unavailable`; the problem catalog; `guardedSchema`
  - §12: PHI-safe request logs; headers; CI action pinning
- **`DATA_MODEL.md`:** `users.tokens_valid_after`; no default DELETE grant.
- **`docs/runbooks/ENVIRONMENTS.md`:** `TRUST_PROXY_HOPS` in the matrix; drop `VITE_APP_ENV`; **user steps:** re-run the bootstrap on staging (default privileges); enable "require current password" in Supabase Auth for staging and prod (if WP6c landed); confirm the Railway hop count at the first deploy.
- **`CLAUDE.md`:**
  - `new AppError(code, { detail })` with the status taken from the catalog
  - `guardedSchema` and the `ownAccount` preset
  - `setTxContext` is the only `set_config`
  - one `shared/src/api/<module>.ts` per module
  - `useApiSuite` for new integration suites
  - the web layering rules
- **`ROADMAP.md`:** a P1 line "✅ Post-P1 hardening (security review, refactor, cleanup): `docs/plans/P1_HARDENING.md`".
- **`docs/plans/P1_PLATFORM_CORE.md`:** add a pointer to this plan in the header's "still owed" note.
- This plan: status ✅, *Implementation notes* filled in (the spike result, deviations, final counts against the baseline).
- Update the auto-memory note for P1 with this plan's pointer and status.
- Run the full definition of done (§5). Commit: `docs: P1 hardening close-out`.

---

## 5. Definition of done

- `corepack pnpm lint | typecheck | depcruise | knip | test | check:drift` green; `corepack pnpm test:int` green; `corepack pnpm --filter @oneswasth/web build` succeeds. Report the bundle size delta against the baseline.
- `openapi.json` diffs against the baseline only by: `/v1/hello` removed (WP1) and `503` responses added (WP6a).
- `db:generate` produces nothing new after migration `0004`. CI's double bootstrap + migrate (idempotency) still passes.
- Every finding in §3 is either fixed with a test, or written up as accepted with a reason (ADR or *Implementation notes*).
- The user steps are listed in the runbook and repeated in the PR description: staging bootstrap re-run, Supabase "require current password", Railway hop check.

## 6. Out of scope

- New P2+ primitives (`expectedVersion` → 409, idempotent-create helper, `clinic_date`, a web `features/` convention). They arrive with the phase that needs them.
- A separate `app_admin` DB role for the CLI (declined for now; see §1).
- Cloud deploy, Playwright E2E, route-level code splitting, the UI-parity visual pass: unchanged from P1 (ROADMAP).
- A shared rate-limit store (only needed with more than one API instance).

## 7. Implementation notes

### Baseline (WP0) and final counts

| | Baseline | Final |
|---|---|---|
| Unit tests (shared + api-unit + web) | 198 in 20 files | 256 in 25 files |
| Integration tests (`test:int`) | 180 in 14 files | 181 in 14 files |
| Web bundle (JS, raw / gzip) | 883.77 kB / 263.25 kB | 890.42 kB / 264.73 kB (+6.65 kB / +1.5 kB: the `dev` namespace and `errorKey` / `ChangePasswordForm` plumbing; no new dependencies) |
| Web bundle (CSS, raw / gzip) | 40.84 kB / 11.69 kB | 40.69 kB / 11.66 kB |
| depcruise | 181 modules, 423 dependencies | 204 modules, 468 dependencies (+3 web rules) |
| `git ls-files` | 243 | 268 (incl. the plan file, untracked at baseline) |
| `openapi.json` sha256 | `9c341a7f…a7a6cb` | `35972e5f…9625409ef` |
| `schema.d.ts` sha256 | `659ee944…d414d29` | `ee5d2a05…0e094e` |

`openapi.json` diff against the baseline: `/v1/hello` removed (WP1) and `503` + `service_unavailable` added (WP6a); nothing else. It was byte-identical after WP2, WP3, WP4, WP5, WP6b, WP6c and WP7. `db:generate` produced no migration after WP2, WP3 and WP4; the only new migration is `0004_user_tokens_valid_after.sql` (WP6b).

Integration count: 180 → 176 after WP1 (hello rows removed) → 178 (WP5 grants tests) → 180 (WP6b) → 181 (WP6c bypass test); WP8 kept it at 181.

### WP6c spike (GoTrue `v2.199.0`, local)

`auth.email.require_current_password: true` in `supabase/config.jsonc` becomes `GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD=true`. `PUT /auth/v1/user` then behaves as follows:

- no `current_password` → `400 current_password_required`
- wrong `current_password` → `400 current_password_invalid`
- right one + weak new password → `422 weak_password`; same password → `422 same_password`; otherwise 200
- the admin `PUT /admin/users/:id` (CLI password reset) is **not** affected.

The body field is `current_password`. The spike worked, so the flow was changed as planned: one GoTrue call checks the current password, the password-grant step and its throwaway session are gone, and the setting is on in `supabase/config.jsonc`, so CI covers it. The integration test `GoTrue requires the current password` sends a direct `PUT /auth/v1/user` with only an access token and expects `current_password_required`. **User step:** turn the same setting on in the Supabase dashboard for staging and prod (runbook §1).

### Deviations and decisions made while executing

- **WP1:** the i18n test renders `LoginPage` inside a `MemoryRouter` (it reads the router, not the API). Tests that used `/v1/hello` only for a request id or "the app builds" now use `/health`.
- **WP3:** the verified bearer token is `req.auth.accessToken` (part of `AuthSummary`). `Tx` is defined in `db/tx-context.ts` and re-exported from `with-clinic-tx.ts`. `guardedSchema` keeps the caller's own `response` entries over its defaults.
- **WP4:** `rethrowUnique` is used at the 4 write sites that map a constraint (clinic code, mobile, one-receptionist x3). Platform input checks are Zod schemas in `platform.input.ts`; the operator-facing messages are unchanged (`cli.int` and `platform.int` pass untouched). `AdminAuth` and a small `PlatformCtx` live in `platform.lookup.ts`.
- **WP5:** Fastify 5 ignores a numeric `trustProxy`, so `TRUST_PROXY_HOPS` is applied as `(address, hop) => hop < n`. `gh` is not installed here, so the action SHAs came from `git ls-remote` (`actions/checkout` v7.0.1, `pnpm/action-setup` v6.1.1, `actions/setup-node` v7.2.0). The CORS pattern in the runbook no longer needs `^…$` (it is added). The request log serializer logs `method`, `url` (path only) and `remoteAddress`; Fastify adds `reqId` itself.
- **WP6a:** besides the listed jose errors, `JWEInvalid` and `JWEDecryptionFailed` count as token faults. `JWKSTimeout`, a generic `JOSEError` (non-200 JWKS), network errors and anything unknown are `VerifierUnavailableError` (503). The `Gate` retry screen now shows the code-specific message (`errorKey`, WP7), so a 503 reads "temporarily unavailable".
- **WP6b:** two integration tests wait 6 s so a token is older than the 5 s leeway (a revocation test cannot work with fresher tokens). `markPasswordChanged` and `resetPassword` both set `tokens_valid_after = now()` (DB clock) in the same transaction as the audit row. A failed GoTrue call in `resetPassword` still rolls everything back, `tokens_valid_after` included (tested).
- **WP7:** the new depcruise rules found 3 real violations that were fixed rather than excepted: `components/Icon.tsx` moved to `components/ui/icon.tsx` (the UI primitives use it) and `pages/ComingSoonPage.tsx` moved to `app/shell/ComingSoon.tsx` (the shell used a page). **Skipped:** the `AppShell` `shadow-[0_8px_24px_…]` token. The design system only says "a subtle ambient shadow" and defines no value, so it stays a literal (the dialog uses the same one).
- **WP8:** `useApiSuite` is used by `roles` and `cross-tenant`, and `useDb` by `clinic-tx` and `auth-context`. `account`, `auth-pipeline`, `platform`, `audit` and `system` keep their own setup: they build the app with different env or overrides, or use `rawSeed` rather than `createFixtures`, so a shared helper would only add options.

### Findings (section 3): status

| # | Result |
|---|---|
| S1 | Fixed (WP5): `TRUST_PROXY_HOPS`; unit tests with a spoofed `X-Forwarded-For` and a rate-limit run. Hop count to confirm on Railway (runbook). |
| S2 | Fixed (WP6b): `tokens_valid_after`, pipeline step 1b, SPA refresh; unit and integration tests. |
| S3 | Fixed (WP6c): GoTrue `require_current_password`; user step for staging and prod. |
| S4 | Fixed (WP6a): 503 `service_unavailable`; unit tests and a web test (no sign-out). |
| S5 | Fixed (WP5): anchored pattern, `credentials: false`; tests. |
| S6 | Fixed (WP5): default privileges without DELETE, idempotent REVOKE; grants tests. User step: re-run the bootstrap on staging and prod. |
| S7 | Fixed (WP5): request logs without the query string; test. |
| S8 | Accepted, documented in ADR §2; confined by a unit test and `setTxContext` (WP3, WP5). |
| S9 | Fixed (WP7): `"0"` and `"false"` no longer enable the dev routes; unit test. |
| S10 | Fixed (WP5): strict CF Pages build, HSTS, COOP, `object-src 'none'`; `buildHeaders` is unit-tested. |
| S11 | Fixed (WP5): actions pinned to commit SHAs. |
| S12 | Fixed (WP4): admin paths assert a UUID and encode it; unit test. |
| S13 | Fixed (WP4): forced exit after 10 s; unit test with fake timers. |

### User steps (also in the runbook and for the PR description)

1. Re-run `apps/api/db/bootstrap/bootstrap.sql` on staging (and prod when it exists).
2. Turn on "Require current password when updating" in Supabase Auth for staging and prod.
3. At the first deploy, confirm `TRUST_PROXY_HOPS` (default `1`) by checking the logged client IP against a known one.

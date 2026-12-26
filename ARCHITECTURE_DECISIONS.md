# OneSwasth — Architecture & Tech Stack Decisions

**Status:** finalised in the architecture review on 18 Dec 2026. Treat everything here as decided unless the user reopens it.
**Context:** a solo developer, with Claude Code writing most of the code. The goals are simple managed hosting and minimal devops.
Product context is in `PROJECT_SUMMARY.md`, the build order is in `ROADMAP.md`, and tables and constraints are in `DATA_MODEL.md`.

---

## 1. Decisions at a glance

| Area                           | Decision                                                                                                                                                                                                                                                                                         | Why                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Language                       | **TypeScript end to end** (strict), Node 24 LTS                                                                                                                                                                                                                                                  | One language, with shared types and validation                                                                         |
| Shape                          | **React SPA (Vite)** + **Fastify API as a modular monolith** + a separate **worker** process. No microservices and no SSR                                                                                                                                                                        | A login-gated, interactive realtime app needs no SSR, and one codebase is easiest for a solo developer                 |
| API framework                  | **Fastify** + `fastify-type-provider-zod` + `@fastify/swagger` (OpenAPI). One Fastify plugin per domain module                                                                                                                                                                                   | Light and fast. Types come straight from the shared Zod schemas, and plugin encapsulation gives the module boundaries  |
| API style                      | **REST** (`/v1`, JSON). The web app uses a typed **`openapi-fetch`** client generated from the OpenAPI spec                                                                                                                                                                                      | Conventional HTTP semantics (409 on conflicts), easy to call with curl, ready for future mobile or integration clients |
| ORM / validation               | **Drizzle ORM** (postgres.js driver) + **Zod**, with schemas in `packages/shared`                                                                                                                                                                                                                | Typed SQL with committed SQL migrations, and validation shared with the web app                                        |
| API modules                    | auth/tenancy, clinic-settings, staff, patients, calendar (slots, flags and appointment status; no routes), appointments, queue (visit commands), visits (visit detail, notes, history), follow-up-links (status and links of follow-ups; no routes), follow-ups, documents, notifications, audit | Mirrors the domain                                                                                                     |
| Database                       | **Supabase Postgres (Singapore, `ap-southeast-1`)**. App tables live in a **private `app` schema**, with `clinic_id` on every clinic-owned row. **RLS is the backstop and backend authorization is authoritative**                                                                               | Managed and cheap. Isolation is enforced twice                                                                         |
| Auth                           | **Supabase Auth**, with the **mobile number as the login ID** and a password (see §4). Membership, role, status and the must-change-password flag live in our own tables                                                                                                                         | Delegates hashing, sessions and refresh. No SMS or SMTP is needed                                                      |
| Accounts                       | No invitations and no reset emails in the MVP. The platform admin creates accounts with a one-time temporary password, which must be changed at first login. Forgot password goes to support                                                                                                     | The simplest path that still means the owner never knows another user's password                                       |
| Platform admin                 | No UI. **Admin CLI scripts** (`apps/api/src/cli`) create clinics and users, set subscription Active/Inactive, suspend or reinstate, and reset passwords. Each one writes an audit entry                                                                                                          | The PRD has no admin console in the MVP                                                                                |
| Real-time                      | **Supabase Realtime private broadcast channels** (`clinic:<id>`) as a **PHI-free change signal**. Clients refetch through the API. A live/reconnecting indicator, refetch on reconnect and on focus, and a stale-data banner. **No polling**                                                     | The backend stays authoritative and the client is honest about stale data                                              |
| Background jobs                | **pg-boss** (Postgres-backed) run by the worker                                                                                                                                                                                                                                                  | No Redis. Jobs survive restarts and cron is built in                                                                   |
| WhatsApp                       | Appointment and follow-up reminders, sent by the worker **behind a provider interface** (a stub/log provider for dev and staging). A failure never fails or rolls back the originating workflow                                                                                                  | Fire-and-forget, and the provider stays swappable                                                                      |
| Documents                      | **Supabase Storage private bucket**, direct upload with a signed URL, then a confirm call. Metadata lives in Postgres. Reads use 60s signed URLs. **Images are compressed in the browser** and PDFs go up as-is                                                                                  | Secure. Fast uploads on clinic 4G, and storage lasts                                                                   |
| API hosting                    | **Railway (Singapore)**: two services from one repo, the API and the worker                                                                                                                                                                                                                      | Same region as the DB, usage-based pricing, PR environments, a pre-deploy command for migrations                       |
| SPA hosting                    | **Cloudflare Pages**, from root `apps/web`                                                                                                                                                                                                                                                       | Free for commercial use, CDN edges in India, PR previews                                                               |
| Supabase plan                  | **Free during build.** **Prod moves to Pro before the first pilot clinic**                                                                                                                                                                                                                       | Free has no backups, a 1 GB storage cap and pausing. Pro brings daily backups                                          |
| Frontend                       | React 19, **React Router v7** (library mode), **TanStack Query**, **React Hook Form** + zodResolver, **Tailwind v4 + shadcn/ui** (Radix) themed with the OneSwasth tokens, **date-fns + @date-fns/tz**, self-hosted Material Symbols                                                             | Mainstream, well-documented choices. shadcn components live in the repo, so the tokens map cleanly                     |
| Client                         | Responsive web app (desktop and tablet first), **PWA-installable** (`vite-plugin-pwa`, which caches **static assets only, never API responses**). No native app. Phone camera upload goes through the browser                                                                                    | Matches the PRD. Shared reception PCs keep no cached PHI                                                               |
| i18n                           | **i18next, English + Hindi**, with every string externalised from day one. **Noto Sans Devanagari** as the fallback font (Red Hat Display and Commissioner have no Devanagari)                                                                                                                   | Required by the pre-reqs                                                                                               |
| Repo                           | **pnpm workspaces**: `apps/web`, `apps/api` (API + worker + CLI entrypoints), `packages/shared` (Zod schemas, enums, types, i18n keys). **Biome** for lint and format                                                                                                                            | Shared contracts, one fast toolchain                                                                                   |
| CI/CD                          | **GitHub Actions**: typecheck, lint, unit and integration tests, migration check. Railway and Cloudflare deploy from `main` (prod) and `staging`                                                                                                                                                 | A lightweight pipeline                                                                                                 |
| Guardrails for AI-written code | A root **`CLAUDE.md`** with the module template and rules, a hand-polished **reference module (patients)** to copy, **`withClinicTx()` as the only DB entry point for routes** (enforced by `dependency-cruiser` boundary rules), and the cross-tenant test suite                                | Consistency comes from written conventions and tests, not from framework ceremony                                      |

> **Toolchain note (19 Dec 2026):** the toolchain is project-local, with no global installs. pnpm runs through **corepack**, pinned by `packageManager` (`pnpm@10.34.10`). Node 24 comes from `devEngines` (`onFail: download`), so `pnpm exec node -v` prints v24.x whatever the machine has. The **Supabase CLI is a devDependency**, and root scripts call `corepack pnpm …`.

---

## 2. Request pipeline, tenancy & RLS

Every protected request runs these steps in Fastify hooks, in the frozen order:

1. **Authenticate.** Verify the Supabase access token **locally** against the project JWKS (`jose`, with the key set cached; ES256, issuer `{SUPABASE_URL}/auth/v1`, audience `authenticated`). A bad token is `401`. If the key set cannot be fetched (JWKS timeout, network error, anything unexpected) the request is denied as **`503 service_unavailable`, never 401**: the SPA signs out on 401, and a short Supabase blip must not sign out every active user.
2. **Clinic membership.** **One user-scoped query** loads the user's row, all their active memberships (roles) and the clinic's subscription and suspension status. It runs inside a transaction that sets only `app.user_id`, and the `users`, `clinic_memberships` and `clinics` RLS policies let a user read their own rows and their own clinic. **The pipeline uses no security-definer function, and there is no BYPASSRLS role** (the only two security-definer functions belong to realtime, §5). A deactivated user returns `403 account_deactivated`. No membership returns `403 forbidden`. If `must_change_password` is set, only the own-account routes are allowed (`403 password_change_required`). **Token revocation (step 1b):** `users.tokens_valid_after` is set to the DB clock by a password change and by a CLI password reset. A token whose `iat` is more than 5 s older than that value gets `401`. GoTrue's logout only revokes refresh tokens, so without this the old access tokens would live on for up to an hour. The 5 s leeway absorbs clock skew between GoTrue and the DB, so a token minted right after the change is never refused; a token from the last few seconds before the change survives (accepted). Deactivation needs nothing extra: the status check already blocks every request.
3. **Subscription / suspension.** If the subscription is Inactive or the clinic is Suspended, return `403` with code `clinic_inactive` (the SPA then shows the inactive-clinic screen). No data is touched. `GET /v1/me` and the change-password route are exempt, so the SPA can still learn the access state and a user can still change their password. **Setup mode (P2):** a route declared with `setupAccess(...roles)` (`allowInactiveFor: ["owner"]`) also admits a user holding the **owner** role while the clinic is _inactive_, so the owner can set the clinic up before activation. The role check (step 5) still applies, a **suspended** clinic admits nobody, and the web Gate shows the owner the shell with only the owner section and a status banner (`isSetupMode`: inactive and owner). Everyone else sees the inactive-clinic screen. Activation (`clinic:subscription active`) needs a complete setup checklist (five items, `setupChecklist` in `packages/shared`) unless the operator passes `--force` (audited).
4. **Clinic-scoped resource.** Every query runs inside `withClinicTx(ctx, fn)`. It:
   - opens a transaction,
   - sets `app.clinic_id` and `app.user_id` with **one** `select set_config(..), set_config(..)` statement (`setTxContext` in `db/tx-context.ts`, the only file that calls `set_config`),
   - runs `fn` with a Drizzle `tx`.

   Repositories always filter on `clinic_id` explicitly. **RLS** policies (`clinic_id = current_setting('app.clinic_id', true)::uuid`) are the backstop. A missing ID gives `404`, never `403`, so no other clinic's ID is leaked.
5. **Role.** A per-route `requireRole(...)` and permission helpers follow the matrix in PROJECT_SUMMARY §7. A user holding several roles passes a route if **any** of their roles is allowed.

**Route access guard (P1).** Every `/v1` route must declare `config.access` (`publicAccess`, `anyRole`, `requireRole(...)` or, for the owner's setup routes, `setupAccess(...)`, plus the own-account flags `allowPasswordChangeRequired` and `allowInactiveClinic`). A route without it **fails the app's boot**. The pipeline is attached to each route by an `onRoute` hook, so it cannot be forgotten. The one exemption is `/v1/openapi.json`.

**Directory lookups for support tooling.** The admin CLI takes a clinic code or a mobile number, which RLS would hide. Migration `0003_platform_lookup.sql` adds two transaction-local settings, `app.lookup_clinic_code` and `app.lookup_mobile`. They widen **SELECT only**, for exactly one row each, and only `withAdminLookupTx` (CLI code, enforced by the `admin-tx-cli-only` depcruise rule) sets them. They add no new table reference, so the policies cannot recurse. **Residual risk (accepted):** any `app_api` session could set these two settings and so read one clinic or user row; nothing in the API does. Three things confine them: only `db/tx-context.ts` names them (a unit test scans `apps/api/src` and fails otherwise), only `withAdminLookupTx` calls the setter, and depcruise keeps that file out of routes. A separate DB role for the CLI (`app_admin`) was considered and declined for now.

**Client address and rate limiting.** `TRUST_PROXY_HOPS` (default `1`: Railway's edge) is the number of reverse-proxy hops trusted for `X-Forwarded-For`. Only the last N entries count, so `req.ip` cannot be chosen by the client and rotating fake left-most addresses does not reset the rate-limit bucket. Locally it is `0`. Confirm the hop count on Railway at the first deploy by logging `req.ip` against a known client address. **Limits:** a signed-in route allows 300 requests a minute **per user**, counted after authentication over all such routes together, because everyone at a clinic shares one address and each live update makes every open screen read again. Password change, patient search and the duplicate check have their own, separate limit per user. In front of every signed-in route a ceiling of 1,200 a minute per address also counts requests that fail authentication. Public routes allow 300 a minute per address. `/health` allows 60 a minute per address, and simultaneous probes share one DB ping.

Because step 2 checks the user's status on every request, **a deactivated user is blocked immediately**, even with a valid JWT. On deactivation the CLI or owner action also **bans the user in Supabase Auth**, so refresh tokens stop working.

**Search under RLS (P3).** The tenant tables force RLS, and Postgres only uses an index for a condition if its operator is leakproof. `LIKE` and trigram operators are not, so a `pg_trgm` GIN index would never be used for `app_api`. Patient search therefore filters one clinic's rows through the `(clinic_id, patient_number)` index. Measured with 20,000 patients in one clinic (local, 24 Dec 2026): search p95 under 10 ms, duplicate check 36 ms, registration 47 ms. If a clinic outgrows this, `starts_with` is leakproof and allows a word-prefix index. When a name search finds nobody, the same call suggests similar names (`strict_word_similarity` per typed word, at least 0.33; about 20 ms on 20,000 patients).

**Supabase lockdown**

- App tables live in the `app` schema, which is **not exposed** by the Supabase Data API. All privileges are revoked from `anon` and `authenticated`.
- The browser uses Supabase's `auth-js` and `realtime-js` (not the full `supabase-js`, PERF-WEB-7) **only** for sign-in, refresh and sign-out, and for the realtime subscription. All data goes through the API.

**DB connections**

| Client           | Connection                                                                        | Role                                                   |
| ---------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------ |
| API              | Supavisor **transaction pooler** (port 6543), postgres.js with `prepare: false`   | `app_api`: no BYPASSRLS, DML only on `app.*`           |
| Worker (pg-boss) | Supavisor **session pooler** (port 5432). pg-boss needs LISTEN and advisory locks | `app_worker`: owns `pgboss`, no rights on `app` tables |
| Migrations       | Session pooler                                                                    | `app_owner` (DDL)                                      |

The direct Supabase connection is IPv6-only, and Railway egress is IPv4, so we always go through the pooler.

**Bootstrap vs migrations (roles and schemas)**

- **Bootstrap** (`apps/api/db/bootstrap/bootstrap.sql`) is run once per environment as `postgres`, and is idempotent. It creates the `NOLOGIN` roles `app_owner`, `app_api` and `app_worker`, the schemas (`app`, `drizzle`, `pgboss`) with their owners, and the grants lockdown. It also installs `pg_trgm` in the `extensions` schema and lets the runtime roles use that schema (P3: `similarity()` in the duplicate check), because `app_owner`, which runs migrations, has no rights there. It contains **no passwords**. Locally `pnpm db:bootstrap` sets dev passwords. On staging and prod you paste the file into the Supabase SQL editor, then set each role's login password separately (see `docs/runbooks/ENVIRONMENTS.md`).
- **Migrations** run as `app_owner` and hold only app objects: tables, RLS policies, and the `app.current_clinic_id()` and `app.current_user_id()` helpers (`0000_app_helpers.sql`). They never create roles or touch passwords.
- The pg-boss schema is owned by bootstrap, so the worker starts with `createSchema: false` and `app_worker` has no database-level `CREATE`.

---

## 3. Concurrency & data integrity (queue and visits)

- **Every queue mutation goes through one transaction.** That covers add to queue, reorder, reassign, Mark Consulting, complete, cancel and corrections. The transaction:
  1. takes its locks in one fixed order: the clinic (`FOR KEY SHARE`), the doctor's profile (change of availability only), the clinic's `visit_counters` row (create, add to queue, close and reopen the day), then the `doctor_queue_days` rows in ID order (`SELECT … FOR UPDATE`), then the visits, then appointments in ID order,
  2. checks preconditions,
  3. writes,
  4. writes the status event and the audit event,
  5. emits the realtime signal.

  The counter row makes "add a patient" and "close the day" take turns. A change of availability locks that doctor's queue day, so it cannot race an assignment.

  **Appointments (P6)** extend the same order: clinic → `doctor_profiles` → `visit_counters` → queue days → visits → membership → appointments by ID.
  - Booking, rescheduling and "back to scheduled" take the clinic `FOR SHARE` and the doctor's profile `FOR NO KEY UPDATE`. The first makes them take turns with the owner's changes (which lock the clinic `FOR UPDATE`), so no booking slips past a flag refresh. The second serialises one doctor's slots without blocking new visits.
  - **Follow-ups (P7)** come after the appointments, by ID, always last. A visit that completes, or is corrected, updates the follow-ups linked to it in the same transaction. Document commands lock only the document row.
  - Queue commands take the clinic `FOR KEY SHARE` first. Their inserts would take that lock anyway through the foreign keys, but late, and could then deadlock with an owner's change.
- **Flags on appointments** are refreshed in the transaction of the change: the whole clinic for weekly hours and holidays, one doctor for schedule, leave, deactivation and reactivation, one doctor's day for Absent. Measured with 2,000 upcoming appointments (local, 26 Dec 2026): 72 ms if all of them change, 25 ms if none does.
- **`calendar` and `appointments` are two modules** because the owner's changes and the queue must update appointments, while Confirm Arrival needs the queue. `clinic`, `staff` and `queue` use `calendar`, never `appointments`. **`follow-up-links` and `follow-ups`** are split for the same reason (P7): the queue, appointments, patients, visits and staff use only `follow-up-links`.
- **Optimistic versioning:** `visits.version` (and `appointments.version`). The client sends `expectedVersion`. A mismatch returns `409 stale_version`, and the client refetches and shows the latest state. Two commands also say what the user saw around the visit: start consulting sends `expectedConsultingVisitId` (so when reception and the doctor both press "next", the second press cannot complete the patient who just went in), and a move sends its direction and the neighbour's ID. A move does not raise `version`: quick repeated moves would fail, and the neighbour check already protects them.
- **DB-enforced invariants:**
  - one active visit (Waiting or Consulting) per patient per clinic
  - one Consulting visit per **queue day** (Mark Consulting auto-completes the previous one in the same transaction). Not per doctor: yesterday's unfinished consultation must neither block today's first patient nor be completed by them
  - one position per Waiting visit in a queue: a deferrable **exclusion constraint** (Postgres cannot defer a partial unique index), so a swap is one `UPDATE`
- **Queue order** is an integer `position` per `doctor_queue_days`. An up/down move swaps neighbours under the lock. New entries go to `max + 1` (FCFS); a visit corrected back to Waiting goes to `min - 1`. People see the rank, never `position`, so gaps and negatives are fine.
- **Idempotent creates:** the client generates a **UUIDv7** for every create. A retried request hits `ON CONFLICT (id) DO NOTHING` and returns the existing row, so a double-click never registers a patient twice.
- **Possible duplicates (P3):** `POST /v1/patients` carries `acknowledgedDuplicateIds`. The API recomputes the matches inside the transaction, under the clinic's `patient_counters` lock, and answers `409 possible_duplicate` if one was not acknowledged. The client then shows the current matches; one more click registers. So two people registering the same patient at once cannot both pass unseen. Each match says whether it is `likelySame`; the extra "different person" step for those is the web form's, not an API rule.
- **Nothing automatic**, except that a consultation ends when the next one starts, and an appointment completes with its visit. State machines live in `packages/shared` (allowed transitions per role). The API rejects any other transition with `409 invalid_transition`.

---

## 4. Auth & accounts (MVP)

- **Login ID = the mobile number** (E.164, `+91…`), together with a password.
  - Behind the scenes, each user is a Supabase Auth email/password user with a derived internal address `<e164-digits>@users.oneswasth.internal`. Email confirmation is off and the address is never shown or mailed.
  - The login form asks for "Mobile number" and "Password". The SPA normalises the number and derives the address before calling `signInWithPassword`.
  - Mobile numbers are **unique per user** across the platform.
- **Account creation:**
  - The platform admin CLI creates the auth user with a random one-time **temporary password** and creates the `users` and `clinic_memberships` rows with `must_change_password = true`.
  - The admin hands the temporary password **directly to that user** (in person or by phone). The owner never sees it.
- **First login** forces a password change before anything else can be used.
- **Change password** is available in Profile/Account and asks for the current password. The API sends the new and the current password to GoTrue in **one** call with the caller's own token; GoTrue checks the current password itself (`require_current_password`, a Supabase Auth setting that must be on in every environment). That makes the check atomic and also stops anyone holding only a stolen access token from changing the password by calling GoTrue directly. The API then **revokes the other sessions** (fail-closed: if that fails the request is a 500 and `must_change_password` stays set), then clears the flag, sets `tokens_valid_after` and writes the audit event in one transaction. Every access token issued before that moment stops working, including the caller's own, so the SPA immediately trades its surviving refresh token for a new access token (if that fails it signs out and the user signs in with the new password). It is limited to 5 attempts a minute **per user** (in-memory per process; a shared store is needed before the API runs on more than one instance). Passwords are 8 to 72 characters with a letter and a digit, enforced in `packages/shared` and in Supabase Auth (`letters_digits`).
- **Forgot password:** the user contacts support. The admin CLI issues a new temporary password, sets `must_change_password`, revokes the user's existing access tokens (`tokens_valid_after`, so existing sessions are signed out at once) and writes an audit entry. **Email/SMS reset is post-MVP.**
- **Sessions:** a Supabase access token (1h default) with refresh. Logout calls `signOut` and empties the SPA's query cache and `oneswasth.*` storage (except the language). Sign-in is rate-limited by Supabase Auth's built-in limits, and the API has its own limits (§2).
- **Idle timeout:** **2 hours without user input** ends the session (pointer, keyboard and touch only; polling, refetches and tab visibility do not count). The last activity is kept in localStorage so every tab shares one clock, and a stale record found at app start signs the device out before any data is fetched. There is no absolute session cap in the MVP, and server-side session limits (Supabase Pro) are post-MVP.
- **Keys:** the API holds only the **publishable** key. The Supabase **secret (service-role) key is CLI-only**: it lives on the operator's machine for the admin CLI and in tests, and is never set on Railway or in the API or worker process.
- **Multi-clinic:** the schema allows many memberships per user across clinics. **MVP provisioning allows one clinic per user**, and there is no clinic switcher. Within that clinic a user can hold several roles (one membership per role). The MVP allowlist for role sets is single roles plus owner + doctor (`ALLOWED_ROLE_SETS` in `packages/shared`), and extending it is a shared-code change. **No acting role is sent on writes in the MVP:** the client sends no role, audit rows store every role the actor held (`actor_roles`), and a capacity, if one is needed later, is derived by the server from the route.
- The email field on the profile is optional and stored only as contact data. A user edits their own **name and email** (`PATCH /v1/me`; the audit row records only the field names, never the values); the mobile number is the login ID and changes through the CLI.
- **Who deactivates what (P2):** the **owner** deactivates and reactivates a doctor's or receptionist's **role** (the membership), never the user account: the person's next request gets `403 forbidden` (no active membership), their profile, schedule and history are kept, and reactivation is refused while the account itself is deactivated. Deactivating the **account** (and the Supabase Auth ban) stays a CLI action. Staff accounts are created only by the CLI.

---

## 5. Real-time

- **One private channel per clinic,** `clinic:<clinic_id>`, using **Realtime Authorization**. An RLS policy on `realtime.messages` lets a user subscribe only to the channel of a clinic where they have an active membership.
- The API emits the signal **inside the business transaction** via `realtime.send(payload, event, topic, private => true)`, so it is delivered **only if the transaction commits**.
- **Two security-definer functions** in the private schema `live`, both created by `bootstrap.sql` with an empty `search_path`. They are the one exception to §2, because the alternative is to open the `app` schema to `authenticated`.
  - `live.signal(entity, id, doctor_id)`, for `app_api` and `app_worker` only. It takes the clinic from `app.current_clinic_id()`, so a caller cannot signal another clinic.
  - `live.can_join(topic)`, for `authenticated` only, used by the SELECT policy on `realtime.messages`. It needs an active user with an active membership in an active, unsuspended clinic. There is no INSERT policy: browsers cannot broadcast.
- `realtime.send` turns every failure into a Postgres warning. The API logs that as `realtime.signal_failed`, without the payload; the change itself is saved, and clients catch up on focus or reconnect.
- **The payload carries no PHI:** `{ entity: 'visit' | 'queue' | 'availability' | 'appointment', id, doctorId }`. The client refetches the queue data through the API (signals that arrive together cause one refetch). The API sends it with `sendSignal` (`db/live-signal.ts`).
- **Client behaviour:**
  - a live/reconnecting indicator,
  - a refetch on reconnect and on window focus,
  - a stale-data banner with Refresh when disconnected for more than a few seconds,
  - no polling.
- Free-tier limits (about 200 concurrent connections) are well above pilot needs.

---

## 6. Background jobs & notifications

- **The worker is a second entrypoint in `apps/api`** (`src/worker.ts`) that shares the module code, deployed as its own Railway service.
- **Reminder scheduling uses a scan, not a per-appointment delayed job.**
  - A pg-boss **cron (every ~10 min)** finds reminders that are due (appointment or follow-up, using clinic-local time and the configured offset).
  - When sending, it **re-checks eligibility** (status still Scheduled or Active, a WhatsApp-eligible mobile, consent given and no opt-out).
  - It then enqueues one `send-whatsapp` job per message, with a singleton key, so the same reminder is never queued twice.

  Edits and cancellations therefore never leave stale jobs behind.
- **`communication_events`** records every attempt: `queued → submitted | failed | skipped(reason)`, with the provider message id. **The UI may say "Reminder scheduled" or "Sent to WhatsApp", never "Delivered".**
- **Failures are logged** server-side. (Error tracking in Sentry is post-MVP.) There is no retry engine beyond pg-boss's small built-in retry with backoff, and no dashboard.
- **Provider interface:** `WhatsAppProvider.sendTemplate({ to, template, lang, params })`. It has a `LogProvider` (dev and staging) and a real provider later. The leaning is the **Meta Cloud API directly, with a single OneSwasth sender number** and the clinic name in the template variables. This is to be confirmed on the launch track.
- **Other jobs:** a nightly sweep of files that were uploaded but never confirmed and are older than 24 h. Until the worker runs it (P8), it is the CLI command `documents:sweep`.

---

## 7. Documents

1. The browser turns a photo into a JPEG of at most 2000px on the long edge, with its own canvas (`lib/image.ts`). This also drops the place where it was taken. PDFs go up unchanged.
2. `POST /v1/documents/upload-url` (patient, document id, file id, type, size). The API checks access, type (JPEG, PNG, WebP, PDF) and size (≤ 10 MB) and returns a signed upload URL for `clinic/<clinic>/patient/<patient>/<document>/<file>`.
3. The browser sends the file straight to Storage.
4. `POST /v1/documents` confirms it. The API builds the path itself from the ids, reads the stored size, type and first bytes, and only then inserts the rows. A failed upload leaves no record.
5. `GET /v1/documents/:id/url` checks access, writes `document.viewed` and returns a **60s signed URL**. The web fetches it with `cache: "no-store"` and shows the file from memory, because Storage sends no `Cache-Control` with signed downloads.

- **Storage account (P7).** The API does not hold the Supabase secret key. It signs in to Storage as a service account whose RLS policies allow only SELECT and INSERT in the `documents` bucket: it cannot overwrite, move or delete a file. The account is marked in `app_metadata`, has no `users` row (our API refuses its token) and is created by the CLI (`storage:setup`). Users have no rights on the bucket. S3 keys were rejected: they bypass every policy.
- **Measured with storage-api v1.112.4:** an upload URL lives for 2 hours; a path that has a file refuses a second one, also with a valid URL and `x-upsert`. So every attempt uses a new file id.
- **Corrections** (type, name, document date, visit), **replacements** and **entered in error** keep what was there before. An entry in error cannot be opened until it is restored. The file and the upload date never change.

---

## 8. API conventions

- **Base and versioning:** base `/v1`, JSON only, camelCase in JSON, snake_case in the DB.
- **Errors:** RFC 9457 `application/problem+json` with a stable `code`, for example `validation_failed`, `not_found`, `unauthorized`, `forbidden`, `clinic_inactive`, `password_change_required`, `account_deactivated`, `current_password_incorrect`, `weak_password`, `stale_version`, `invalid_transition`, `doctor_unavailable`, `duplicate_active_visit`, `receptionist_already_active`, `date_exception_exists`, `slot_unavailable`, `possible_duplicate`, `rate_limited`, `service_unavailable` (auth backend unreachable, 503) and `internal_error`. The last three auth additions in P1 are `account_deactivated`, `current_password_incorrect` and `weak_password`. **The problem catalog** (`PROBLEMS` in `apps/api/src/lib/errors.ts`) is a `Record<ProblemCode, { status, title }>`: a new code fails typecheck until it has a status and a title, and `new AppError(code, { detail })` takes its status from it. **`guardedSchema`** (`plugins/auth/schema.ts`) adds `security` and the pipeline's own `401`/`403`/`503` (and `400` when the route validates input) to every route schema behind the pipeline. The web app maps each `code` to an i18n message, and one global handler turns `unauthorized`, `account_deactivated`, `password_change_required` and `clinic_inactive` into sign-out or redirect.
- **Pagination:** cursor (keyset) lists: `?cursor=&limit=` (default 50, max 100), and the response has the shape `{ items, nextCursor? }` (`nextCursor` is omitted on the last page). The cursor is an opaque base64url encoding of the sort key plus `id` (UUIDv7 sorts by time). Each endpoint has one fixed sort; there is no `total` unless a screen needs it (then a separate `…/count` endpoint). Contracts: `CursorQuery` and `cursorPage` in `packages/shared/src/pagination.ts`; the API helper is `apps/api/src/lib/cursor.ts` (`encodeCursor`, `decodeCursor`, `pageOf`; a query fetches `limit + 1` rows), built in P2 for the doctor, receptionist and holiday lists. Unique and foreign-key violations are mapped to problems with `mapDbError` (`lib/db-errors.ts`).
- **Request IDs:** an `x-request-id` is accepted or generated, echoed back, and logged and stored on audit events.
- **Dates:** `timestamptz`, sent as ISO 8601 UTC. Calendar days are a `clinic_date` (`YYYY-MM-DD`) computed in the clinic's timezone (default `Asia/Kolkata`) on the server (`apps/api/src/lib/clinic-date.ts`). Wall-clock schedule times are `HH:MM` strings in 5-minute steps and weekdays are ISO (Monday = 1). The web shows every date and time through `lib/format.ts` in the clinic's timezone.
- **Contracts:** Zod schemas for every request and response live in `packages/shared`. The OpenAPI spec is generated from the routes, and the web client types are generated from the spec in CI. A spec drift check fails CI.

---

## 9. Audit

- **`audit_events` is append-only** and written **in the same transaction** as the change (application-level, not triggers). It records the actor user, the role, the clinic, the action (e.g. `visit.reassigned`), the entity type and ID, a `before` and `after` JSON diff with no document contents, the request ID and the time. `actor_roles` is an array because a user can hold several roles in the clinic; the diff helper redacts secret-like keys (booleans such as `mustChangePassword` are kept).
- A flag refresh writes one `appointment.flagged` row with the IDs grouped by reason, not one row per appointment. The reason of an appointment is never in an audit row.
- `UPDATE` and `DELETE` are revoked from all app roles.
- Domain history tables keep their own detail:
  - `visit_status_events`
  - `appointment_events` (statuses, moves, and the decisions to keep a flagged one)
  - `consultation_notes` (the notes themselves: every entry is kept as written)
  - `follow_up_events` (statuses, edits, links and phone calls)
  - `document_files` and `document_events` (every file, and every correction, replacement and error)
- Opening a file writes `document.viewed` before the link is issued. Instructions, titles and reasons are never in an audit row.
- Admin CLI actions are audited with actor `platform_admin`.

---

## 10. Environments, CI/CD & secrets

| Env     | DB / Auth / Storage                                                                                 | API + worker                  | SPA                                         |
| ------- | --------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------- |
| local   | Supabase CLI (`supabase start`, Docker)                                                             | `pnpm dev`                    | Vite dev server                             |
| staging | Supabase **Free** project (Singapore). It pauses after a week idle, so resume it from the dashboard | Railway `staging` environment | Cloudflare Pages preview / `staging` branch |
| prod    | Supabase project (Singapore). **Free until the first pilot clinic, then Pro**                       | Railway `production`          | Cloudflare Pages `main`                     |

- **Domains:** `app.<domain>` points to Cloudflare Pages and `api.<domain>` to Railway. The CORS allowlist covers prod, staging and the Pages preview pattern. **PR previews call the staging API and staging DB.**
- **Migrations:**
  - Drizzle Kit generates SQL, which is committed. Supabase-specific SQL (schema grants, roles, RLS, realtime policies, buckets) lives in custom migrations.
  - Migrations are applied by Railway's **pre-deploy command** (`node apps/api/dist/migrate.js`, see `railway.api.json`).
  - The Supabase CLI is used only for the local stack.
- **CI (GitHub Actions)**, on every PR:
  - install, typecheck, Biome
  - unit tests
  - integration tests against `supabase start`
  - an OpenAPI drift check
  - migrations applied to a fresh DB
- **Secrets:**
  - Railway variables: DB URLs, the Supabase service key (used by the CLI and admin operations only), provider keys.
  - Cloudflare variables: only the public Supabase URL and anon key, and the API URL.
  - GitHub secrets for CI.
  - Nothing is committed, and `.env.example` documents the keys.

> **Note (19 Dec 2026):** until P9, `main` deploys to the **staging** environment (Railway `staging` + Cloudflare Pages production branch `main`). The `staging`/`main` split with a prod deploy comes with P9 "Production environment". See `docs/runbooks/ENVIRONMENTS.md`.

---

## 11. Testing strategy

- **Unit (Vitest):** state machines, permission helpers, reminder eligibility, time/clinic-date logic.
- **Integration (Vitest + local Supabase):** routes tested against a real Postgres with RLS on. This includes:
  - **An automatic cross-tenant suite.** For every registered route, it calls with clinic A's token and clinic B's resource IDs and expects 404.
  - **A role matrix suite** that checks PROJECT_SUMMARY §7.
  - **Concurrency tests:** parallel Mark Consulting, reorder and reassign calls on the same queue, which must keep the invariants.
- **Web (Vitest + Testing Library + MSW):** component and flow tests mock the network with MSW handlers typed from the generated OpenAPI `paths`, so a contract change breaks the mock at typecheck. An unhandled request fails the test. Reference: `apps/web/test/features/auth/auth-flow.test.tsx`; rules in `docs/standards/testing.md`.
- **E2E (Playwright):** the M2 walk-in day (register → queue → consult → complete → Close Clinic Day), login and first-login password change, and the inactive clinic. Built in P4 (`apps/web/e2e`, `pnpm e2e`): the real API, the production web build and the local Supabase stack, with reception and the doctor in two browsers. Each run creates its own clinics and removes them (`apps/api/test/e2e/serve-data.ts`). In CI it runs in the integration job, on the same stack.
- **Built in P1:** the cross-tenant harness (`cross-tenant.int.test.ts`: every route with a path parameter needs a fixture or a reasoned exemption, or the test fails; ID tampering; an RLS backstop test) and the role matrix (`roles.int.test.ts`: every `/v1` route × receptionist, doctor, owner, owner + doctor, and every route must have a row). Later phases add a fixture or a matrix row with each new route.

---

## 12. Observability & security

- **Error tracking (Sentry) is post-MVP.** Until then, errors are logged server-side. **Pino** logs (Fastify's default) **redact PHI**: patient name, mobile, notes and request bodies on patient routes. Logs carry IDs and the request ID only. Database errors are logged without their values (Drizzle and Postgres put query parameters in the message), as SQL text, code, table and constraint. **The request log line carries the path without its query string** (a search such as `?q=<name or mobile>` is PHI); pino's `*.field` redaction reaches one level deep only, so it is a safety net, not a licence.
- **Health and uptime:** `/health` (DB ping) on the API and a heartbeat for the worker, watched by a free uptime monitor (e.g. Better Stack or UptimeRobot).
- **API security:** `@fastify/helmet`, a strict CSP on the SPA (Cloudflare `_headers`, plus HSTS, COOP and `object-src 'none'`; a Cloudflare Pages build fails if the API or Supabase URL is missing), HTTPS only, the CORS allowlist (the optional pattern is always matched whole, and credentials are off: the API uses bearer tokens only) and `@fastify/rate-limit`. Every response says `Cache-Control: no-store`, so patient data does not stay in the browser cache of a shared PC, and a request body may have at most 128 KiB. **Least privilege for the worker:** `app_worker` has no rights on `app` tables or sequences (migration `0011`); the migration that gives it a job grants what that job needs. **No hard deletes by default:** the bootstrap grants the API role `SELECT, INSERT, UPDATE` on future `app` tables, never `DELETE`, so the rule does not depend on each migration remembering a REVOKE (a test checks the grants). **CI** pins third-party GitHub Actions to commit SHAs; Dependabot keeps them current.
- **Time limits:** every transaction sets `statement_timeout` (10 s) and `lock_timeout` (5 s) for itself, which works through the transaction pooler. Calls to GoTrue stop after 10 s. These, and a database that cannot be reached, answer 503 `service_unavailable` and are logged.
- **Unstorable input:** NUL characters and unpaired surrogates in a body or query string are a 400 for every route.
- **Dependencies:** `pnpm audit` and Dependabot.
- **Shared reception PCs:** the PWA never caches API data, and logout clears the TanStack Query cache and storage.

---

## 13. Cost snapshot (build → pilot)

- **Build phase:** Supabase Free ×2 ($0) + Railway Hobby (~$5–10, usage-based) + Cloudflare Pages ($0). Total is about **$5–10/mo**.
- **Pilot:** prod Supabase Pro (+$25) plus Railway usage (~$10–20) plus WhatsApp per-message charges from Meta. Total is about **$40–50/mo** plus messaging.

---

## 14. Scope changes from these decisions

- **All invitations are post-MVP** (WhatsApp and email). This overrides the Platform Pre-Req doc and IA §6.9:
  - There are no Invitation Pending/Expired states and no "resend invitation".
  - The `auth_invitation_account_activation` wireframe is not built.
  - User status is **Active / Deactivated** only.
- **Self-service password reset by email or SMS is post-MVP.** The MVP offers a forced first-login change, a self-service change in Profile and support-led reset via the CLI.
- **Login is the mobile number + password**, not email.
- **Backups:** none during build (Free tier). **Prod moves to Pro, with daily backups, before the first pilot clinic.** PITR, off-site dumps and a restore drill are post-MVP.
- Owners can still deactivate and reactivate the receptionist and doctors per the IA.

## 15. Rejected alternatives (don't reopen without a new reason)

| Option                                 | Why not                                                                                                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NestJS                                 | Its structure doesn't enforce our real guardrails (tenancy, audit in the same transaction, versioning). It adds DI and decorator indirection and Zod friction. Consistency comes from `CLAUDE.md`, the reference module and lint rules instead          |
| Next.js / SSR                          | The app is login-gated with no SEO and is a realtime SPA, and a separate API and worker already exist. SSR would add a second server holding PHI. A future marketing site can be its own small site. React Router v7 framework mode is the escape hatch |
| tRPC / ts-rest                         | REST + OpenAPI keeps standard HTTP semantics and stays open to non-TS clients                                                                                                                                                                           |
| Render                                 | No India region (Singapore only), like Railway but pricier per instance. Previews and pre-deploy need paid plans                                                                                                                                        |
| Fly.io Mumbai                          | Keeps data in India, but there are reported capacity and routing issues in `bom` and more hands-on ops                                                                                                                                                  |
| Vercel Hobby                           | Non-commercial use only. Pro costs $20/seat. Cloudflare Pages is free for commercial use                                                                                                                                                                |
| Supabase Data API from the browser     | Would make RLS the only line of defence. All data goes through the API instead                                                                                                                                                                          |
| Per-appointment delayed reminder jobs  | Go stale when appointments are edited or cancelled. A periodic scan re-checks eligibility instead                                                                                                                                                       |
| Polling for queue updates              | We use a realtime signal + refetch with an honest stale-data state                                                                                                                                                                                      |
| Offset pagination (`?page=&pageSize=`) | Rows shift under concurrent inserts on busy queues (duplicates or skipped rows between pages), and `OFFSET` gets slower with depth. Keyset pagination is stable and uses the sort index. A `total` is a separate count only when a screen needs it      |

## 16. Still open (to decide later)

1. **WhatsApp provider and sender model.** The leaning is the Meta Cloud API with a single OneSwasth number, pending business verification and template approval. Reminder timing and templates also need deciding (launch track, before P8).
2. **Revisit India data residency** if pilot clinics or legal review require it (moving Supabase and Railway to Mumbai-capable hosting is a migration).
3. Product items that don't block the architecture are tracked in the ROADMAP open-decisions register: doctor-requested priority changes, QR check-in, unassigned follow-up ownership, document correction/deletion permissions, and sensitive-document visibility.

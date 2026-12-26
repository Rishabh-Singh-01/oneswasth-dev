# Environments runbook (staging now, prod in P9)

**Branch model (until P9):** `main` deploys to **staging**. The `staging`/`main` split with a prod deploy arrives with P9 "Production environment".

Never paste secrets into chat, issues or commits. Put them straight into the Railway, Cloudflare or Supabase dashboards.

## 1. First-time setup checklist

1. **GitHub:** create a private repo, push `main`. Optionally enable Dependabot alerts. Enable branch protection on `main` with both CI checks (`checks`, `integration`) required.
2. **Supabase** (one project per env: `oneswasth-staging`, `oneswasth-prod`; Free tier, **ap-southeast-1 Singapore**; keep the DB password in a password manager):
   - Auth (Authentication settings; local equivalents are in `supabase/config.toml`):
     - **Sign-ups off** (users are created only by the admin CLI), **email confirmations off**.
     - **Minimum password length 8** and password requirements **letters and digits** (`letters_digits`). The API and SPA enforce the same rule in `packages/shared`.
     - **Asymmetric JWT signing keys** (ES256). The API verifies tokens against `{SUPABASE_URL}/auth/v1/.well-known/jwks.json`, so a project still on the legacy shared secret will return 401 for every request.
     - **Require the current password when updating a password** ("Require current password when updating" under the Email provider; `require_current_password` locally). The API sends the current password to GoTrue on every change, and with this on a stolen access token alone cannot change a password by calling GoTrue directly. **Turn it on for staging and prod** (the local stack and CI already have it). It does not affect the admin CLI's password reset.
     - Leave the rate limits at their defaults (the local config raises sign-in limits only for tests).
   - Data API: confirm schema `app` is **not** exposed.
   - SQL editor: run `apps/api/db/bootstrap/bootstrap.sql`, then the role logins (section 3). It also creates the private `documents` bucket and its policies. **A project that was bootstrapped before P7 needs the file run once more** (it is safe to repeat).
   - From your laptop: `corepack pnpm cli storage:setup` creates the Storage account of the API (section 3d).
   - Note down: project ref, project URL, **publishable key** and **secret key** (Project Settings → API keys; the secret key is for your laptop's CLI only), and the pooler host. Note **both** poolers (Project → Connect): the **transaction pooler** (port 6543, used by the API) and the **session pooler** (port 5432, used by the worker and migrations).
3. **Railway:** project in region **Singapore**, source = the GitHub repo, environment `staging`.
   - Service `api`: config path `apps/api/railway.api.json`. Generate a public domain.
   - Service `worker`: config path `apps/api/railway.worker.json`. No public domain.
   - Set variables per the matrix in section 2.
4. **Cloudflare Pages:** project `oneswasth-web` from the repo. Root = repo root, build command `pnpm --filter @oneswasth/web build`, output `apps/web/dist`, production branch `main`. Set variables per the matrix (Production and Preview). If the build picks the wrong tooling, add `NODE_VERSION=24` (and `PNPM_VERSION=10.34.10`).
5. Put the Pages URL into Railway `CORS_ORIGINS` and the preview regex into `CORS_ORIGIN_PATTERN`, then redeploy `api`.
6. **Launch track (parallel):** pick the WhatsApp path (leaning Meta Cloud API) and start Meta business verification.

## 2. Env var matrix

| Variable | local | staging | prod (P9) | Where |
|---|---|---|---|---|
| `APP_ENV` | `local` | `staging` | `prod` | api, worker |
| `PORT` | 3000 | injected by Railway | injected | api |
| `LOG_LEVEL` | info | info | info | api, worker |
| `DATABASE_URL_API` | direct `app_api` @ 54322 | transaction pooler 6543, `app_api.<ref>` | same pattern | api |
| `DATABASE_URL_WORKER` | direct `app_worker` | session pooler 5432, `app_worker.<ref>` | same | worker |
| `DATABASE_URL_MIGRATE` | direct `app_owner` | session pooler 5432, `app_owner.<ref>` | same | **api** (pre-deploy) |
| `SUPABASE_URL` | `http://127.0.0.1:54321` | project URL | project URL | api |
| `SUPABASE_PUBLISHABLE_KEY` | `supabase status -o env` → `PUBLISHABLE_KEY` | publishable key | publishable key | api (required) |
| `SUPABASE_SECRET_KEY` | `supabase status -o env` → `SECRET_KEY` | **laptop only** (CLI) | **laptop only** | **never on Railway**; admin CLI, seed and tests only |
| `SUPABASE_STORAGE_PASSWORD` | any 16+ characters (`.env.example`) | long random | long random | api (**required: the API does not start without it**) and your laptop's CLI |
| `CORS_ORIGINS` | `http://localhost:5173` | Pages URL | app domain | api |
| `CORS_ORIGIN_PATTERN` | empty | `https://[a-z0-9-]+\.oneswasth-web\.pages\.dev` (always matched whole, `^…$` is added for you) | empty | api |
| `TRUST_PROXY_HOPS` | `0` | `1` (Railway edge; confirm at the first deploy) | `1` | api (reverse-proxy hops trusted for `X-Forwarded-For`; default `1`) |
| `VITE_API_URL` | `http://localhost:3000` | Railway api URL | api domain | Pages |
| `VITE_SUPABASE_URL` | local | project URL | project URL | Pages |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `supabase status -o env` → `PUBLISHABLE_KEY` | publishable key | publishable key | Pages |
| `VITE_SUPPORT_EMAIL`, `VITE_SUPPORT_PHONE` | optional | optional | set | Pages (shown on the inactive-clinic screen; a row is hidden when empty) |
| `VITE_SHOW_DEV_ROUTES` | unset | `1` (optional) | unset | Pages |

Pooler connection string shapes (same user format; only the port differs):

- API, transaction pooler: `postgres://app_api.<project_ref>:<password>@<pooler-host>:6543/postgres`
- Worker and migrations, session pooler: `postgres://<role>.<project_ref>:<password>@<pooler-host>:5432/postgres`

**The worker must never use 6543** (see section 5).

**Each URL must use its own role and that role's own password.** A copy-paste mix-up is easy and fails confusingly: `app_worker` in the migrate URL gives `permission denied for database`, and a non-worker role in the worker URL gives `permission denied for schema pgboss`.

The worker needs only `DATABASE_URL_WORKER`; the API process needs only `DATABASE_URL_API`; the migrate URL is read only by the pre-deploy command. Set it on `api` only, and never on `worker`.

## 3. Role logins (per Supabase project)

`bootstrap.sql` creates the roles as `NOLOGIN` with no passwords. In the SQL editor, run (generate three different long random passwords; avoid `'` and `@`/`:`/`/` characters so the URL needs no escaping):

```sql
ALTER ROLE app_owner  LOGIN PASSWORD '<new>';
ALTER ROLE app_api    LOGIN PASSWORD '<new>';
ALTER ROLE app_worker LOGIN PASSWORD '<new>';
```

### Rotating a password

1. Run `ALTER ROLE <role> LOGIN PASSWORD '<new>';` in the SQL editor.
2. Update the matching `DATABASE_URL_*` in Railway and redeploy the service.
3. Existing pooled connections drop on the next restart. Do the worker last (it holds a pg-boss lock).

## 3b. Local development

1. `corepack pnpm db:start` generates the GoTrue signing key (`supabase/signing_keys.json`, **private and gitignored; never commit or share it**) and starts the local stack. Then `db:bootstrap`, `db:migrate`, and `db:seed` for demo data.
2. `apps/api/.env`: copy `.env.example`, then fill `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from `corepack pnpm exec supabase status -o env`. `apps/web/.env.local`: copy `.env.example` and fill `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. `corepack pnpm dev`, then sign in at `http://localhost:5173` (demo users and password are listed in `apps/api/.env.example`).
   - Browser tests: `corepack pnpm --filter @oneswasth/web e2e:install` once (the browser stays inside `node_modules`), then `corepack pnpm e2e`. They need the local stack, not `dev`; they use ports 3100 and 5174.
4. In CI the integration job exports `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from `supabase status -o env` (masked); the signing key comes from `db:start`.

## 3d. Documents in Storage

The API uses a Storage account that can only add and read files in the `documents` bucket. It never has the secret key.

- **Create it, or change its password:** put the new `SUPABASE_STORAGE_PASSWORD` in `apps/api/.env` (with that project's `SUPABASE_URL` and `SUPABASE_SECRET_KEY`), run `corepack pnpm cli storage:setup`, then set the same value on Railway `api` and redeploy. Between the two steps uploads and previews fail with 503; everything else works.
- **Files that were uploaded but never confirmed:** `corepack pnpm cli documents:sweep` lists those older than 24 hours, `--delete` removes them. It refuses to touch files of a clinic it does not know. Run it now and then until the worker does it (P8).
- **Free plan:** 1 GB of files, about 2,000 photos.

## 3c. Provisioning a clinic with the CLI

Run from a laptop that has `SUPABASE_SECRET_KEY` and the right `DATABASE_URL_MIGRATE` in `apps/api/.env`. Every command is audited with actor `platform_admin`.

1. `corepack pnpm cli clinic:create --code <slug> --name "<Clinic name>"`
2. `corepack pnpm cli user:create --clinic <slug> --name "<Full name>" --mobile "<98765 43210>" --role owner [--role doctor]`. The one-time temporary password is printed **once**: hand it to that person directly (in person or by phone). The owner never sees other users' passwords. Users must change it at first login.
3. Repeat for the doctor(s) and the receptionist (one receptionist per clinic). Allowed role sets: a single role, or owner + doctor.
4. **Hand over to the owner.** The clinic is inactive and *setup incomplete*: the owner signs in and sees setup mode (the shell with the setup section and a status banner), while the doctor and receptionist still see the inactive-clinic screen. The owner fills in the clinic profile, operating hours (and holidays), contact settings, and each doctor's profile and weekly schedule. `clinic:show` prints the setup status (`setup_incomplete`, `pending_activation` or `active`).
5. `corepack pnpm cli clinic:subscription --clinic <slug> --status active` once the setup is `pending_activation` (all five checklist items done). It **refuses an incomplete setup** and names what is missing; `--force` activates anyway (a warning is printed and the audit row records `forced` and the missing items). Activation sets the setup status to `active`.
6. Check with `corepack pnpm cli clinic:show --clinic <slug>`.

Support actions: `user:reset-password` (new temporary password, forced change, audited), `user:deactivate` / `user:reactivate` (bans or unbans in Supabase Auth; the user's open tab is signed out on its next API call), `clinic:suspend` / `clinic:reinstate`, `clinic:subscription --status inactive|active [--force]`, `user:add-role`. (The clinic owner can deactivate and reactivate a doctor's or receptionist's *role* in the app; deactivating the *account* stays a CLI action.) Deactivation is database-first and can report a `partial` failure with exit code 2: re-run the same command to finish.

## 4. Verifying a deploy

- `GET <railway-api>/health` returns `{"status":"ok","db":"ok","version":"<sha>"}` (DB reached through the pooler as `app_api`).
- The Pages URL loads the login page, and signing in works with no CORS or CSP errors in the console.
- Worker logs show `worker alive` once a minute.
- **Client IP (user step, once):** make one request to the API from a machine whose public IP you know and check that the logged `remoteAddress` is that IP. If it is a Railway address, `TRUST_PROXY_HOPS` is too low; if it is something you did not send, it is too high. Rate limiting keys on this address.
- **Deferred check (user step):** staging was only verified on port 5432. Re-run `corepack pnpm --filter @oneswasth/api cli db:ping --as api` against staging with `DATABASE_URL_API` on port 6543, once the Railway services exist.
- If `/health` says `db: down`: check the pooler username format (`app_api.<ref>`), that the role has `LOGIN` and a password, and the host/port.

**Speed checks (once, after the first deploy; they cannot be checked locally):**

- A file under `/assets/` answers with `Cache-Control: public, max-age=604800`, and `/` does not.
- In the browser's network tab, a queue read repeated within two hours sends no new `OPTIONS` request.
- Whether API responses have a `Content-Encoding`. If they do not, measure the queue response on 4G before adding compression.
- After a second deploy, a tab left open from the first one opens a page it had not loaded before (it reloads once).

## 5. Gotchas

- **Free Supabase projects pause after about a week idle.** Resume from the dashboard; the API will report `db: down` until then.
- Migrations run as Railway's pre-deploy command. A failing migration blocks the deploy; the old version keeps serving.
- The first `worker` start creates pg-boss tables in the `pgboss` schema (owned by `app_worker`); it needs session-mode pooling (LISTEN/advisory locks). Do not point it at the transaction pooler (port 6543).
- **The worker has no rights on clinic tables** (migration `0011_worker_least_privilege.sql`, which also changes the defaults for new tables, so an existing environment needs no bootstrap re-run for it). `permission denied for table …` in the worker log means that a job needs a grant in its own migration.
- PR previews on Pages call the **staging** API and DB.
- **Rate-limit counters are in memory per API process** (signed-in routes: 300 a minute per user, 5 password changes or 120 searches a minute per user, and 1,200 a minute per IP in total; public routes: 300 a minute per IP; `/health` 60 a minute per IP, so an uptime monitor must stay below that). Running more than one API instance multiplies the limits; add a shared store before scaling out.
- **Check once on each new Supabase project:** a password change must revoke the user's other sessions. The API calls the revoke explicitly and also sets `users.tokens_valid_after`, which makes the API refuse access tokens issued before the change at once. Staging and prod have not been verified end to end.
- **Before deploying P3 (user step on every existing environment):** re-run `apps/api/db/bootstrap/bootstrap.sql` in the SQL editor (idempotent). It installs `pg_trgm` and lets the API role use it; without it every patient registration fails with a 500.
- **Before deploying P4 (user steps on every existing environment):** (1) re-run `apps/api/db/bootstrap/bootstrap.sql` **before** the migrations: it creates the `live` schema and the realtime policy, and without them every queue change fails; (2) in Supabase, Realtime settings, turn off public access to channels; (3) sign in as reception and as a doctor in two browsers, add a patient, and check that the doctor's screen updates by itself. A log line `realtime.signal_failed` means the change was saved but nobody was told. Hosted Supabase has not been tested yet: trying steps 1 and 3 on staging early, with a local API and web pointed at it, is worth it.
- **After the post-P1 hardening (user steps on every existing environment):** (1) re-run `apps/api/db/bootstrap/bootstrap.sql` (idempotent; it removes DELETE from the default privileges of future tables); (2) turn on "Require current password when updating" in Supabase Auth (section 1); (3) set `TRUST_PROXY_HOPS` (default `1`) and do the client-IP check in section 4. Migration `0004` (`users.tokens_valid_after`) runs with the normal pre-deploy. A CLI password reset now signs the user out everywhere at once.

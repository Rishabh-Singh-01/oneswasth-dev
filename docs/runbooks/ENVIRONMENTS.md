# Environments runbook (staging now, prod in P9)

**Branch model (until P9):** `main` deploys to **staging**. The `staging`/`main` split with a prod deploy arrives with P9 "Production environment".

Never paste secrets into chat, issues or commits. Put them straight into the Railway, Cloudflare or Supabase dashboards.

## 1. First-time setup checklist

1. **GitHub:** create a private repo, push `main`. Optionally enable Dependabot alerts. Enable branch protection on `main` with both CI checks (`checks`, `integration`) required.
2. **Supabase** (one project per env: `oneswasth-staging`, `oneswasth-prod`; Free tier, **ap-southeast-1 Singapore**; keep the DB password in a password manager):
   - Auth: **disable sign-ups**, **email confirmations off**, switch to **asymmetric JWT signing keys** (needed for the P1 JWKS check).
   - Data API: confirm schema `app` is **not** exposed.
   - SQL editor: run `apps/api/db/bootstrap/bootstrap.sql`, then the role logins (section 3).
   - Note down: project ref, project URL, publishable (anon) key, and the pooler host. Note **both** poolers (Project → Connect): the **transaction pooler** (port 6543, used by the API) and the **session pooler** (port 5432, used by the worker and migrations).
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
| `CORS_ORIGINS` | `http://localhost:5173` | Pages URL | app domain | api |
| `CORS_ORIGIN_PATTERN` | empty | `^https://[a-z0-9-]+\.oneswasth-web\.pages\.dev$` | empty | api |
| `VITE_API_URL` | `http://localhost:3000` | Railway api URL | api domain | Pages |
| `VITE_SUPABASE_URL` | local | project URL | project URL | Pages |
| `VITE_SUPABASE_ANON_KEY` | n/a | publishable key | publishable key | Pages |
| `VITE_APP_ENV` | `local` | `staging` | `prod` | Pages |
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

## 4. Verifying a deploy

- `GET <railway-api>/health` returns `{"status":"ok","db":"ok","version":"<sha>"}` (DB reached through the pooler as `app_api`).
- Pages URL shows the hello message from the API, with no CORS or CSP errors in the console.
- Worker logs show `worker alive` once a minute.
- **Deferred check (user step):** staging was only verified on port 5432. Re-run `corepack pnpm --filter @oneswasth/api cli db:ping --as api` against staging with `DATABASE_URL_API` on port 6543, once the Railway services exist.
- If `/health` says `db: down`: check the pooler username format (`app_api.<ref>`), that the role has `LOGIN` and a password, and the host/port.

## 5. Gotchas

- **Free Supabase projects pause after about a week idle.** Resume from the dashboard; the API will report `db: down` until then.
- Migrations run as Railway's pre-deploy command. A failing migration blocks the deploy; the old version keeps serving.
- The first `worker` start creates pg-boss tables in the `pgboss` schema (owned by `app_worker`); it needs session-mode pooling (LISTEN/advisory locks). Do not point it at the transaction pooler (port 6543).
- PR previews on Pages call the **staging** API and DB.

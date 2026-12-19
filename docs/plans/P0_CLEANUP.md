# OneSwasth — post-P0 cleanup & maintenance plan

> **Phase:** between P0 and P1 · **Estimate:** 1.5–2 dev-days · **Status:** ✅ done on branch `chore/p0-cleanup` (19 Dec 2026); PR pending the user's go-ahead
> **Goal:** a clean, lean, consistent repo before P1 adds real modules. No behaviour changes or new features. Everything that ships stays the same apart from the bug fixes listed here.
> **Sources of truth:** `CLAUDE.md` (hard rules), `ARCHITECTURE_DECISIONS.md` (ADR), `PROJECT_SUMMARY.md` §4.

## 0. Ground rules

- **One branch:** `chore/p0-cleanup`, cut from an up-to-date `main`. One commit per work package (more if a WP is large), and a single PR at the end. Confirm with the user before pushing or opening the PR.
- **Commits have the user as sole author.** No Claude co-author trailers (user preference, overrides default attribution).
- **No global installs.** New tools are root devDependencies run through `corepack pnpm`.
- **Behaviour-preserving by default.** Every WP ends green on `lint`, `typecheck`, `depcruise`, `test` and `check:drift`. Run `test:int` (Docker plus local Supabase) after WP3, WP4 and WP6.
- **`openapi.json` must not change** unless a WP says why. A diff in it is a red flag for an accidental contract change.
- If an item turns out larger or riskier than described, write it in *Implementation notes*, skip it and move on. Don't expand the scope.

## 1. Decisions taken (19 Dec 2026, with the user)

| Topic | Decision |
|---|---|
| API DB connection in staging/prod | **Supavisor transaction pooler, port 6543** (ADR §2 stays). The runbook and `.env.example` are wrong and get fixed. The worker and migrations stay on the session pooler (5432). |
| Binaries (`Docs/*.docx`, `Designs/`) | **Keep as reference and prune the duplicates.** No docx→md conversion, nothing moved out of the repo. |
| `Docs/` vs `docs/` | **Rename to `docs/`** (matches CLAUDE.md, ROADMAP and the P0 plan). `Designs/` stays as is (not asked; avoids churn). |
| Delivery | **Single branch**, multiple commits. |

## 2. Baseline (WP0, record before touching anything)

Record these numbers in *Implementation notes* so the close-out can compare:

- `corepack pnpm lint | typecheck | depcruise | test | check:drift`: all green. Expect 23 unit tests and 79 depcruise modules.
- `corepack pnpm test:int`: green, 16 tests.
- `corepack pnpm --filter @oneswasth/web build`: JS/CSS sizes (raw + gzip) from Vite's output.
- `git ls-files | wc -l` (currently 136) and `du -sh` of tracked content.
- `sha256sum apps/api/openapi.json apps/web/src/lib/api/schema.d.ts`.

---

## 3. Work packages (in order)

### WP0 — Branch, baseline, stale branches (≈0.1 d)

- Create `chore/p0-cleanup` from `main` and record the baseline (§2).
- Stale branches whose work is already merged: `chore/wp9-env-config` and `fix/ci-integration-env`, both local and on `origin`. Check with `git branch --merged main`, delete the local ones, and **ask the user before deleting the remote ones** (that is outward-facing).

### WP1 — Repo layout & binaries (≈0.25 d)

- **Rename `Docs/` → `docs/`.** macOS is case-insensitive, so it takes two steps: `git mv Docs docs_tmp && git mv docs_tmp docs`. Then update every reference (`git grep -n "Docs/"`):
  - `ARCHITECTURE_DECISIONS.md` (bootstrap paragraph in §2, the note in §10)
  - `PROJECT_SUMMARY.md` (intro and naming note)
  - `apps/api/.env.example` (header) and `apps/api/db/bootstrap/bootstrap.sql` (header comment only; it is not a migration, so editing it is safe)
  - `biome.json` `"!Docs"` → `"!docs"`
  - In `docs/plans/P0_SCAFFOLDING.md`, the WP9 note about "the repo folder is `Docs/`" gets a short "(renamed to `docs/` in the cleanup)" suffix. Do not rewrite the history in that plan otherwise.
- **Designs: prune the duplicates.**
  - Delete `Designs/wireframe_mvp_v1/healthos_design_system.md`. It is the old HealthOS copy of `oneswasth_design_system.md` and differs only in the name.
  - Brand images: `Designs/logos/OneSwasth Healthcare Brand Identity.png` and `Designs/wireframe_mvp_v1/oneswasth_healthcare_brand_identity_34109d.png/screen.png` are both 1536×1024 with different bytes (likely re-exports). Open both. If they are the same artwork, keep the `logos/` one renamed to `Designs/logos/oneswasth-brand-identity.png` (no spaces) and delete the odd `…_34109d.png/` folder. If they differ visibly, ask the user which to keep.
  - Update `PROJECT_SUMMARY.md` (drop "`healthos_design_system.md` is a stale duplicate; ignore it") and §8 if it lists either file.
- **`supabase/README.md`** is the CLI's generic boilerplate. Replace it with 3–4 repo-specific lines: local stack only, started with `pnpm db:start`, config in `config.jsonc`, the `app` schema is deliberately not exposed in `[api] schemas`.
- Commit: `chore: rename Docs to docs, prune duplicate design assets`.

### WP2 — Doc accuracy: one source of truth (≈0.25 d)

Fix the docs that contradict each other or the code:

- **Pooler (decision above).**
  - `docs/runbooks/ENVIRONMENTS.md`: §1 setup says to note the *session* pooler host. Note both the transaction pooler (6543, API) and the session pooler (5432, worker + migrate). In the §2 matrix, `DATABASE_URL_API` becomes "transaction pooler 6543". Show both connection-string shapes, and keep the warning that the worker must never use 6543.
  - `apps/api/.env.example`: the comment above the DB URLs becomes per-URL: API → transaction pooler 6543; worker and migrate → session pooler 5432.
  - Add a deferred check to the ROADMAP P0 cloud item and the runbook: "re-run `cli db:ping --as api` against staging on port 6543". Staging was only verified on 5432. **This is the user's step** (needs the staging password); do not block the branch on it.
- **ADR §10** says migrations run via `pnpm --filter api db:migrate`, but `railway.api.json` runs `node apps/api/dist/migrate.js` → fix the ADR to match the config.
- **ADR §11** says the cross-tenant suite expects "404/403". This contradicts the hard rule "a foreign clinic's ID returns 404, never 403" → change it to 404.
- **`PROJECT_SUMMARY.md` intro** still says "Status: greenfield, no code yet. Next phases: brainstorm → plan → build" → replace with "Status: see `ROADMAP.md`."
- **`docs/plans/P0_SCAFFOLDING.md` header:** status becomes "closed 19 Dec 2026; open WP9 items are tracked in ROADMAP P0 (cloud environments)". It stays as the historical record.
- **`CLAUDE.md` doc map:** add `docs/runbooks/` (environments) and set "current plan" to this file (P1's plan replaces it later).
- **`apps/api/src/db/client.ts` doc comment** lists who may import it (`src/db/**`, worker, cli, migrate). That doesn't match depcruise or reality: worker/cli/migrate don't import it, and `app.ts` does. WP4 fixes the rule and the comment together.
- Commit: `docs: fix pooler, migration and cross-tenant drift; refresh doc map`.

### WP3 — Dependencies (≈0.25 d)

- **Remove unused deps from `apps/api`:** `openapi-types` and `uuid` (no imports; `uuid` arrives via `@oneswasth/shared`). If `typecheck` fails without `openapi-types` (e.g. `app.swagger()` typing), keep it and note why.
- **pnpm catalog for shared versions.** Move versions used by more than one package into `catalog:` in `pnpm-workspace.yaml`: `zod`, `@types/node`, `tsx`, `vitest`. Packages then reference `"catalog:"`, so a bump happens in one place. Check that Dependabot still opens PRs for catalog entries (it supports pnpm catalogs). If it doesn't, revert and note it.
- **Rule, written in CLAUDE.md:** the root holds only repo-wide CLIs (Biome, dependency-cruiser, Supabase, TypeScript, Vitest, knip). A package declares everything it imports.
- **Add `knip`** (root devDependency, `knip.json` with the three workspaces and the entrypoints listed in `.dependency-cruiser.cjs` `no-orphans`) plus the `corepack pnpm knip` script. Fix what it finds: unused exports, files and deps. Expected candidates:
  - `buttonVariants` export
  - `getDb`/`Db` exports, if nothing outside `db/` uses them after WP4
  - `FieldIssue` type
  - `paginated`, which is used only by tests until P3: keep it and add it to knip's `ignore` with a reason

  Never delete an exported contract in `packages/shared` just because knip flags it. It is there for P1+.
- **`pnpm audit --prod`:** run it once and record the result. A CI step follows in WP5.
- Commit: `chore(deps): drop unused deps, add pnpm catalog and knip`.

### WP4 — Code refactors and small fixes (≈0.5 d)

**API**

- **Tighten depcruise `no-db-client-outside-db`** into an allow-list: from `^apps/api/src/`, with `pathNot` `^apps/api/src/(db/|app\.ts$)`. Rewrite the `client.ts` comment to say the same. Re-run the "deliberate bad import" check from P0 (import `db/client` from a module, expect a depcruise error, revert).
- **Split the local-DB script helpers.** Move `DEV_PASSWORDS`, `LOCAL_ADMIN_URL`, `assertLocal` and `bootstrapLocal` into `apps/api/scripts/lib/local-db.ts`. Then:
  - `db-bootstrap.ts` and `db-reset.ts` become thin entrypoints, which removes the brittle `import.meta.url === \`file://${process.argv[1]}\`` guard (it breaks on paths with spaces or symlinks).
  - `test/integration/env.ts` imports the passwords and admin URL from there instead of hard-coding a second copy.
  - In `bootstrapLocal`, escape `'` in passwords (`pw.replaceAll("'", "''")`). CI values are hex, but a hand-set local password shouldn't break the SQL.
- **CLI `db:ping --as`:** use commander's `Option(...).choices(["api","worker","migrate"])`. Today a typo silently tests `api`.
- **Graceful shutdown:** `server.ts` and `worker.ts` each repeat the SIGINT/SIGTERM block. Extract `onShutdown(log, stop)` into `src/lib/shutdown.ts`.
- **Shared `AppEnv`:** the enum `["local","staging","prod"]` is written twice (`config/env.ts` and `shared/api/hello.ts`). Export `AppEnv` from `packages/shared` and use it in both. `openapi.json` must stay identical.
- **Vitest:** drop `passWithNoTests` from `api-unit` (it has tests now).

**Shared**

- **Naming convention.** A Zod schema and its inferred type share one name with no `Schema` suffix, as `PaginationQuery`, `HelloResponse` and `ProblemCode` already do. Rename `ProblemSchema` → `Problem`, `FieldIssueSchema` → `FieldIssue` and `UuidSchema` → `Uuid`, and update the importers (errors plugin, web client, tests). Write the convention in CLAUDE.md. `check:drift` must stay clean.
- **i18n namespaces:** derive the namespace list from `resources.en` instead of hard-coding `["common","errors"]` (web `initI18n` and the shared key-parity test). Export `namespaces` from `@oneswasth/shared/i18n`.

**Web**

- **Bug:** `initI18n` doesn't set `document.documentElement.lang`, so a user with `hi` stored loads with `<html lang="en">` until they switch. Set it in `initI18n` and add a test.
- **Hard-coded UI strings** in `pages/dev/ComponentsPage.tsx` (`Asha Verma`, `Ravi Kumar`, token labels) → `dev.*` i18n keys in `en` + `hi`. Then check whether Biome 2.6's `noJsxLiterals` exists (nursery). If it does, enable it for `apps/web/src/**` as the guardrail for the "no hard-coded UI strings" rule. If it doesn't, note that.
- **`vite-env.d.ts`:** remove the redundant `interface ImportMeta` block (`vite/client` already declares it).
- **Test layout** (sets the pattern for P1):
  - Split `test/web.test.tsx` into `test/components/button.test.tsx`, `test/pages/hello-page.test.tsx` and `test/i18n.test.tsx`.
  - Add `test/render.tsx` with `renderWithProviders()`.
  - Let `Providers` accept an optional `queryClient` prop so the tests reuse the real provider tree instead of rebuilding it.
- Consistency nit: `TableHeader`/`TableBody` become `function` components like the rest of `ui/`.

**Explicitly not changed (considered and rejected):** a helper for the "offline API env" used by `gen-openapi.ts` and `app.test.ts` (only two uses); a separate tsconfig to keep jest-dom types out of `src` (more files for little gain); the English `TITLES` map in the errors plugin (it holds developer-facing RFC 9457 titles, not UI strings).

- Commits: `refactor(api): …`, `refactor(shared): …`, `refactor(web): …` (one each).

### WP5 — Tooling & CI (≈0.25 d)

- **Composite action** `.github/actions/setup/action.yml` (checkout is done by the job; this does pnpm setup, setup-node with cache, and `install --frozen-lockfile`). Both jobs use it, which removes the duplicated steps.
- **New CI steps in `checks`:** `pnpm knip`, and `pnpm audit --prod --audit-level high`. If audit is noisy because of an upstream advisory with no fix, make it `continue-on-error` and note why.
- **GitHub Actions majors** (open since WP8): look up the current majors (`gh api repos/<owner>/<repo>/releases/latest` for checkout, setup-node and pnpm/action-setup), bump them in the composite action, and make sure CI stays green. Dependabot stays as configured (minor and patch grouped, majors as separate PRs).
- **Biome:** drop `!**/dist` and `!**/node_modules` from `files.includes`. They are redundant with `useIgnoreFile` and `.gitignore`. Confirm `lint` still ignores them.
- **Scripts:** the `typecheck` scripts run `tsc --noEmit`, but `tsconfig.base.json` already sets `noEmit`, so make them plain `tsc`.
- Commit: `ci: composite setup action, knip and audit steps, bump actions`.

### WP6 — Keep-it-lean guardrails & close-out (≈0.25 d)

- **CLAUDE.md**, kept short:
  - Add `knip` to the Commands list and to the Definition of done.
  - Add the naming convention (WP4) and the dependency-placement rule (WP3).
  - Add one line: "plans live in `docs/plans/`, runbooks in `docs/runbooks/`".
- **ROADMAP:**
  - Add a short "Maintenance checklist (end of every phase)": `knip` clean, `pnpm audit` reviewed, `pnpm outdated` triaged, merged branches deleted, doc drift checked (ADR vs runbook vs `.env.example`), and the plan's status header updated.
  - Record this cleanup under P0 as ✅ with a link to this plan.
- **Re-verify** with the §4 checklist against the §2 baseline, and fill in *Implementation notes*.
- Push the branch and open the PR **after asking the user**. CI must be green on GitHub.
- Commit: `docs: cleanup close-out, maintenance checklist`.

---

## 4. Verification (exit checklist)

- [ ] `lint`, `typecheck`, `depcruise` (no violations; the deliberate bad import is caught), `knip`, `test`, `check:drift` green locally.
- [ ] `test:int` green locally; the bootstrap and migrate idempotency run twice.
- [ ] `apps/api/openapi.json` and `schema.d.ts` hashes identical to the baseline (or the diff is explained).
- [ ] Unit test count ≥ the baseline (new: html `lang` on init). Web bundle size ≤ the baseline.
- [ ] `git grep -n "Docs/\|healthos_design_system\|greenfield"` shows nothing outside the historical notes.
- [ ] `git grep -n "6543\|5432"` agrees across the ADR, the runbook and `.env.example`.
- [ ] `corepack pnpm dev` starts. The SPA shows hello, and `/dev/components` renders in both languages.
- [ ] Both CI jobs green on the PR.

## 5. Out of scope

- P1 work, the deferred cloud deploy (Railway, Cloudflare, Supabase prod), and the 6543 re-check on staging (user step).
- Converting the `.docx` files, moving binaries out of the repo, renaming `Designs/`.
- Upgrading to TypeScript 7 (blocked by `openapi-typescript` per the P0 notes). Just check whether that is still true and note it.
- New lint rules beyond `noJsxLiterals`; Playwright; coverage thresholds.

## Implementation notes
**Baseline (WP0, before any change) → after**

| Item | Baseline | After |
|---|---|---|
| lint, typecheck, depcruise, test, check:drift | green | green (+ `knip` green) |
| Unit tests | 23 | 24 (new: `<html lang>` on init; verified to fail without the fix) |
| Integration tests | 16 | 16 (bootstrap and migrate run twice, plus `db:reset`) |
| depcruise modules | 79 | 85 (new files) |
| Web JS | 571.90 kB / 177.55 kB gzip | 572.22 kB / 177.66 kB gzip |
| Web CSS | 38.65 kB / 11.17 kB gzip | unchanged |
| Tracked files | 136 | 143 |
| `openapi.json` sha256 | `9f24a087…ab5b7f` | identical |
| `schema.d.ts` sha256 | `12a9b38b…768168` | identical |

**Deviations and decisions**

- **Web bundle is +0.32 kB raw (+0.11 kB gzip), not ≤ baseline.** The cause is the new i18n keys (`dev.sample*`) and the `lang` line. Accepted.
- **Stale branches:** `git branch --merged` does not list them because the PRs were squash-merged. `chore/wp9-env-config` (41667e3) has the same tree as `main`, and `fix/ci-integration-env` (7a64320) is PR #4. Both are deleted locally, and the remote copies are left for the user to confirm.
- **`pnpm add` and Node:** `pnpm add` runs under the host Node 22.14, and `tsup@9` needs 22.18 or later with `engine-strict`. `knip` was installed with `npm_config_engine_strict=false` for that single command. Scripts run under the pinned Node 24 and are unaffected.
- **Brand images:** both PNGs show the same artwork, so the `logos/` one was kept as `oneswasth-brand-identity.png`.
- **`supabase/README.md`:** migrations are in `apps/api/db/migrations/`.
- **knip:** `redactPaths`, `buttonVariants` and the `WorkerEnv`/`MigrateEnv` types were un-exported. `Input` and `makeQueryClient` were first kept with `@public`; after the test helper no longer needed `makeQueryClient` it was made module-private. Fonts, `material-symbols` and `tailwindcss` are ignored because they are only imported from CSS. `paginated` needs no ignore, since its test counts as an entrypoint. `getDb`/`Db` are used by `withClinicTx` and the tests.
- **Dependabot and the catalog:** pnpm catalogs are supported by Dependabot ([GitHub changelog, 4 Feb 2025](https://github.blog/changelog/2025-02-04-dependabot-now-supports-pnpm-workspace-catalogs-ga/)). This is from the docs, not observed on this repo yet; check the first Dependabot run.
- **`pnpm audit --prod`:** no known vulnerabilities. The CI step is strict (`--audit-level high`, no `continue-on-error`).
- **Actions bumped:** `checkout@v7`, `setup-node@v7`, `pnpm/action-setup@v6` (latest majors on 19 Dec 2026). **Not yet run on GitHub**, so the PR's CI run is the real check.
- **`noJsxLiterals`:** exists in Biome 2.6.11 (`style` group) and is enabled for `apps/web/src/**`. It also caught the sample token labels and the badge count, which became `dev.sample*` keys.
- **Worker shutdown log:** the message changed from "worker shutting down" to the shared "shutting down".
- **TypeScript 7:** still blocked. `openapi-typescript` declares a `typescript@^5.x` peer, so TypeScript stays at 6.0.3.

**Not done (user steps)**

- Delete the remote branches `origin/chore/wp9-env-config` and `origin/fix/ci-integration-env`.
- Re-run `cli db:ping --as api` against staging on port 6543.
- Push the branch and open the PR, then confirm both CI jobs are green.

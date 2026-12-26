# Security coding rules (`SEC-`)

These add to the tenancy and pipeline rules in `CLAUDE.md` and ADR §2, §12.

### SEC-INPUT-1 · Parse every external input at the edge  `[review]`
**Rule.** Parse with Zod at the boundary: route schemas, worker payloads, webhook bodies and `localStorage` reads. Inside, trust the types. NUL characters and unpaired surrogates, which Postgres cannot store, are refused for every body and query string by `apps/api/src/plugins/input-guard.ts` (400, naming the field and never the value).
**Why.** Unvalidated input is the root of most injection and crash bugs.
**Do / Don't.** `Language.safeParse(localStorage.getItem(…))` / `localStorage.getItem(…) as Language`.
**Exceptions.** none.

### SEC-PHI-1 · No PHI outside the database  `[review]` (log query strings: `[test: security.test.ts]`)
**Rule.** No PHI in URLs, query strings, logs, realtime payloads, analytics, error `detail`, or i18n interpolation that is logged.
**Why.** These channels have different retention and audiences than the database.
**Do / Don't.** IDs and versions only; see BE-LOG-1, API-PHI-1.
**Exceptions.** none.

### SEC-WEB-1 · No dangerous DOM or code evaluation  `[biome: security/noDangerouslySetInnerHtml]`
**Rule.** No `dangerouslySetInnerHTML`, `eval` or `new Function`. Links to user-provided URLs use `rel="noopener noreferrer"`.
**Why.** XSS and code injection.
**Do / Don't.** Render text through React / inject HTML.
**Exceptions.** none.

### SEC-AUTHZ-1 · The backend decides  `[test: roles.int.test.ts]`
**Rule.** Authorization is decided only in the backend pipeline. Role checks in the UI are for display and are never trusted.
**Why.** The client is under the user's control.
**Do / Don't.** Hide a button for display, and still protect the route with `requireRole`.
**Exceptions.** none.

### SEC-SECRET-1 · Secrets stay in config  `[review]` (env parsing: `[test: env.test.ts]`)
**Rule.** Read secrets only through the config modules. Never log the config object. The Supabase secret key is CLI-only and never set on Railway.
**Why.** One audited place for secrets.
**Do / Don't.** `config.x` / `console.log(process.env)`.
**Exceptions.** none.

### SEC-STORE-1 · Browser storage holds no PHI  `[review]`
**Rule.** No PHI in `localStorage`, `sessionStorage`, IndexedDB or cache storage. Logout clears the query cache and storage. The service worker never caches API responses.
**Why.** Clinic devices are shared.
**Do / Don't.** Store the language preference / store a patient name.
**Exceptions.** none.

### SEC-DEP-1 · New dependencies need a reason  `[ci]` `pnpm audit`
**Rule.** A PR that adds a dependency states why. It must be actively maintained, licensed MIT/Apache/BSD/ISC, and have no install scripts unless reviewed. `pnpm audit` runs in CI; third-party GitHub Actions are pinned by SHA.
**Why.** Supply-chain risk.
**Do / Don't.** Prefer the platform or an existing dependency.
**Exceptions.** none.

### SEC-UPLOAD-1 · Uploads are checked on the server  `[test: documents.int.test.ts, storage.int.test.ts]`
**Rule.** File type and size are checked on the server after the upload, by the stored first bytes and not only the declared type (`documents.storage.ts`), and files are never served from the API origin (ADR §7). The path in Storage is always built from ids by the API. Signed links are never logged or stored; the web reads files with `cache: "no-store"` and keeps them in memory only.
**Why.** Uploaded content can carry scripts.
**Do / Don't.** Signed storage URLs on a separate origin.
**Exceptions.** none.

### SEC-RATE-1 · Rate-limit unauthenticated and expensive routes  `[test: rate-limit.test.ts]`
**Rule.** `plugins/rate-limit.ts` limits every route by itself: a signed-in one per user (300 a minute), a public one per address (300 a minute). An expensive route sets a limit of its own with `rateLimit: perUserLimit(max)`. Every signed-in route also has a ceiling per address (1,200 a minute) that runs **before** authentication, so a flood of bad tokens is limited too. No route sets `rateLimit: false`.
**Why.** Credential guessing and cost abuse.
**Do / Don't.** `config: { access: anyRole, rateLimit: perUserLimit(AS_YOU_TYPE) }` / a hand-written `keyGenerator`.
**Exceptions.** none.

### SEC-CACHE-1 · API responses are never stored  `[test: security.test.ts]`
**Rule.** Every API response carries `Cache-Control: no-store`, errors included (`plugins/security.ts`). No route overrides it.
**Why.** Reception PCs are shared: patient data must not stay on disk after sign-out.
**Do / Don't.** Keep server data in the query cache, which sign-out empties / `Cache-Control: private, max-age=60` on a patient route.
**Exceptions.** none.

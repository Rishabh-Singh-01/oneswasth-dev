# Performance (`PERF-`)

Target device: a low-end Android tablet on 4G at the front desk.

## Web

### PERF-WEB-1 · Initial JS budget  `[ci]` `apps/web` `check:bundle`
**Rule.** The gzipped initial JS must not exceed the budget in `apps/web/bundle-budget.json`; CI fails above it. The long-term target is ≤ 200 KB gzip. The check measures with its own gzip (`scripts/bundle-size.ts`, kB of 1000 bytes), which read 239 kB on 25 Dec 2026; the budget is 241 kB. Lower it when the size drops, never raise it.
**Why.** Load time on 4G is the first thing a clinic notices.
**Do / Don't.** Check `dist` sizes before adding a heavy dependency.
**Exceptions.** none.

### PERF-WEB-2 · Lazy routes  `[depcruise: web-pages-lazy]`
**Rule.** Every page except login is a lazy route chunk, made with `lazyPage` (`app/lazy-page.ts`). `lazyPage` also marks a failed download, so that `PageError` can reload a tab that is older than the last deploy.
**Why.** A page's code loads only when it is used.
**Do / Don't.** `lazy: lazyPage(() => import("../pages/patients/PatientListPage"), "PatientListPage")` / a static import in `router.tsx`.
**Exceptions.** none.

### PERF-WEB-3 · Large lists  `[review]`
**Rule.** Lists over 100 rows are virtualized or paginated.
**Why.** Hundreds of DOM rows make a low-end tablet stutter.
**Do / Don't.** Cursor-paginated list / render 2,000 rows.
**Exceptions.** none.

### PERF-WEB-4 · Memoize only with a measurement  `[review]`
**Rule.** `memo`, `useMemo` and `useCallback` only with a measured reason, stated in a comment.
**Why.** Premature memoization adds code and stale-closure bugs.
**Do / Don't.** Profile first.
**Exceptions.** Stable references that a hook's dependency list requires.

### PERF-WEB-5 · Images  `[review]`
**Rule.** Images have width and height and load lazily.
**Why.** Avoids layout shift and wasted bandwidth.
**Do / Don't.** `<img loading="lazy" width height>`.
**Exceptions.** The logo above the fold.

### PERF-WEB-6 · Font and total size budget  `[ci]` `apps/web` `check:bundle`
**Rule.** The largest font and all built files together (raw size, without source maps) stay within `bundle-budget.json`. Raise the total only for a real feature, with the reason in the PR; never for a font or an image that could be smaller.
**Why.** The JS budget did not see a 4 MB icon font that every clinic downloaded.
**Do / Don't.** Subset a font to what is used / import a whole icon set.
**Exceptions.** none.

### PERF-WEB-7 · Only the Supabase parts we use  `[ci]` `check:bundle`
**Rule.** The web uses `@supabase/auth-js` and `@supabase/realtime-js` through `lib/supabase.ts`, never `@supabase/supabase-js`. Keep both at the same version. Realtime loads after sign-in.
**Why.** The full client also brings its database, storage and functions clients. Leaving them out and loading realtime later took 33 kB off the first load.
**Do / Don't.** `getSupabase().auth` / `createClient(...)`.
**Exceptions.** none.

## API

### PERF-API-1 · Latency targets  `[review]`
**Rule.** p95 ≤ 300 ms for reads and ≤ 500 ms for writes on staging data volume. Tagged `[review]` until monitoring lands.
**Why.** A queue screen must feel instant.
**Do / Don't.** Measure new list endpoints on seeded data.
**Exceptions.** none.

### PERF-API-2 · Queries are indexed and keyset-paged  `[review]`
**Rule.** Every new list query has an index for its filter and sort, with `EXPLAIN` output in the PR. Use the keyset predicate `(sort_key, id) < ($1, $2)`, not `OFFSET`. No N+1 (BE-QRY-2).
**Why.** Seq scans and `OFFSET` degrade as clinics grow.
**Do / Don't.** `WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT $3`.
**Exceptions.** Tables that stay tiny.

### PERF-RT-1 · Realtime payloads are IDs and versions  `[review]` (P4)
**Rule.** Realtime messages carry IDs and versions only; the client refetches.
**Why.** No PHI on the wire and no stale data embedded in events.
**Do / Don't.** `{ queueDayId, version }` / the patient's name.
**Exceptions.** none.

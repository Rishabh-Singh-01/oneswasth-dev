# OneSwasth: speed pass and guardrails before P6

## Context

You asked whether an extra refactor (smaller, faster, stricter standards, same product) is worth it. Measured on `718f9af`:

- **A broad refactor is not worth it.** Files average 44–70 lines, 2 of 429 are over 250, there are no TODOs, and #16 has just cleaned the code. Queries take under 1 ms with 20,000 visits.
- **A small speed pass is.** The app ships a 4 MB icon font for about 80 icons, lets browsers repeat CORS checks, loads Supabase code it never uses, and sets no cache time for built files.

**Decided (25 Dec 2026):** speed fixes plus guardrails; include recovery after a deploy; icons keep their size adjustment and look the same.

**Outcome:** a much lighter first visit, fewer round trips, and CI checks that keep it so. No change to the API contract, database, texts or workflows, except the new recovery screen (WP5).

## Ground rules

- Branch `perf/pre-p6-speed`, one PR, one commit per work package. The first commit saves this plan as `docs/plans/PRE_P6_PERFORMANCE.md`.
- `openapi.json`, `schema.d.ts` and `apps/api/db/` stay byte-identical.
- Existing assertions do not change. Test setup may change in WP3 (Supabase mocks).
- You are the sole author: no attribution lines. Ask before pushing or opening the PR.

## WP1: Icon font, 4,033 kB → about 22 kB

The size was measured with Google's subset service: about 100 names, keeping the `opsz` (size) axis.

- `components/ui/icon-names.ts`: the `ICONS` list and an `IconName` type. Use `IconName` for every `icon`/`name` prop typed `string` today (`icon.tsx`, `button`, `badge`, `alert`, `dialog`, `icon-button`, `empty-state`, `SideNavItem`, `BrandPanel`, `QueryState`, `ConfirmDialog`, `BoardNotice`, `shell/nav.ts`).
- `scripts/update-icons.ts` (run by hand as `icons:update`): downloads the subset and commits the font, its licence note and a manifest of its names. It sends only public icon names. Builds and CI need no network.
- `styles/icons.css` replaces `material-symbols/outlined.css` with the same class rules and `layer(base)`. Preload the font in `index.html`. Remove the `material-symbols` dependency and its knip exception.
- Unit test: `ICONS` equals the manifest, and every listed name is used.
- Check first: no icon relies on a weight or fill other than the default, because those axes are dropped.

## WP2: Fewer round trips

- **CORS** (`apps/api/src/plugins/security.ts`): `maxAge: 7200`. Without it browsers keep a preflight for about 5 seconds. The cache is per URL, so repeated reads such as the queue gain most. Extend `security.test.ts`.
- **Built files** (`apps/web/scripts/headers.ts`): `/assets/*` gets `Cache-Control: public, max-age=604800`. Seven days, not a year: `_redirects` answers a missing file with `index.html`, and a long cache could keep that wrong answer after a rollback. `index.html` keeps being rechecked. Extend `headers.test.ts`.

## WP3: Supabase, only what is used

Measured alone, gzipped: the full client is 60 kB, auth plus realtime 42 kB, auth 25 kB.

- `lib/supabase.ts`: build the auth client from `@supabase/auth-js`, with the same URL, headers, storage key (`oneswasth.auth`) and options, so signed-in users stay signed in.
- `lib/realtime.ts`: load `@supabase/realtime-js` on demand after sign-in. Pass the current token to it, and update it on token refresh and sign-out, as `SupabaseClient` does today. A failed download behaves like a failed join: the screen turns stale and Refresh retries.
- Declare both packages at the current version (2.120.1) and drop `@supabase/supabase-js` from web.
- **Gate:** keep this only if the real build saves at least 15 kB and all auth and realtime tests pass. Otherwise revert the commit and record why.

## WP4: Guardrails

| Check | How |
|---|---|
| Fonts and total build size | Extend `bundle-size.ts`, `check-bundle-size.ts` and `bundle-budget.json`: largest single font, and total `dist/assets` without source maps. Budget = measured + 10% |
| Initial JS | Lower the budget from 273 kB to measured + about 2 kB |
| Icon names | `IconName` (tsc) and the manifest test |
| Lazy pages (PERF-WEB-2) | A depcruise rule: `app/router.tsx` may import only `LoginPage` statically |

Prove each one by breaking it once locally.

## WP5: Recovery after a deploy

Today a tab from before a deploy asks for a page file that is gone, and nothing handles the failure.

- `lazyPage` in `app/router.tsx` wraps a failed import in a `PageLoadError`.
- A root `errorElement` reloads **once** for that error (time-stamped flag in `sessionStorage`). If it fails again, or offline, it shows a short message with a Reload button (new `en` and `hi` keys). Other errors show the same screen and never reload by themselves.
- **Unsaved work:** do not use Vite's global `vite:preloadError`, which could fire while a form is open. The error screen appears only after navigation, when `lib/use-unsaved-guard.ts` has already asked.
- Tests: reloads once, then shows the message; no reload offline; an unsaved note still prompts first.

## WP6: Docs

- `performance.md` (new numbers, asset budget, lazy-page tag), `frontend.md` (how to add an icon), `CLAUDE.md` (icons, Supabase split), the runbook (checks after the first deploy).
- `ROADMAP.md`: add this block and correct the P5–P6 refactor's "waiting for its PR" (merged as #16).
- Implementation notes with a before/after table in the plan.

## Verification

1. Each work package: typecheck, lint, depcruise, knip, unit and web tests, `check:drift`. At the end also `test:int`, web build, `check:bundle` and `e2e`.
2. Icons: before/after screenshots of `/dev/components`, login, queue, setup and visit detail, in English and Hindi. No icon may show as text.
3. Live updates on the local stack: two browsers, a queue change in one appears in the other; still live after a token refresh and after going offline and back; sign-out in one tab signs out the other.
4. Deploy recovery: open the built app, rebuild with changed file names, then navigate in the old tab.
5. Compare first-load transfer and time on throttled 4G, before and after.

**Only checkable after the cloud deploy:** Cloudflare cache headers, preflight caching across domains, and whether Railway compresses responses. These go in the runbook.

## Risks

- **WP3 touches sign-in.** It is its own commit, keeps the same stored session, and has a gate.
- **Google's icon drawings may be newer than our package's.** The screenshots catch it. If any differ visibly, subset the packaged font instead.

## Not doing

- Caching the membership check: a deactivated user must be blocked on every request.
- Replacing Zod, the router or React to reach the 200 kB target. Expect about 237–254 kB.
- Splitting files by length, new dependencies for speed, or optional extras such as response compression before it can be measured on staging.

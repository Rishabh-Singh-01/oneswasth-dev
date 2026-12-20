# Testing (`TEST-`)

## What goes where

### TEST-SCOPE-1 · Pick the cheapest level that proves it  `[review]`
**Rule.**
- **Unit** (`apps/api/test/unit`, `packages/shared/test`, `apps/web/test`): pure logic such as state machines, cursor encode/decode, formatters, `routeProblem`.
- **Integration** (`apps/api/test/integration`): every route against real Postgres with RLS, including a cross-tenant fixture and a role-matrix row.
- **Web:** behaviour through the DOM.
- **E2E:** deferred to P4 (ADR §11).
**Why.** Fast tests where possible, real database where tenancy matters.
**Do / Don't.** Test a transition table as a unit; test a route's 404 for a foreign clinic as an integration test.
**Exceptions.** none.

### TEST-REQ-1 · What a change must include  `[review]`
**Rule.** Every new route: an integration happy path plus its problem paths. Every domain rule: a unit or integration test. Every bug fix: a regression test that fails before the fix.
**Why.** The test is the proof the behaviour exists and the guard against its return.
**Do / Don't.** Add the failing test first, then the fix.
**Exceptions.** none.

### TEST-REQ-2 · Cross-tenant and role coverage  `[test: cross-tenant.int.test.ts, roles.int.test.ts]`
**Rule.** A route with a path parameter has a cross-tenant fixture (or a reasoned `NO_TENANT_RESOURCE` entry); every route has a role-matrix row. Both suites fail otherwise.
**Why.** A forgotten route is a tenancy or authorization hole.
**Do / Don't.** Extend the existing fixtures.
**Exceptions.** none.

## Style

### TEST-STYLE-1 · Readable tests  `[review]`
**Rule.** `describe("<unit>")`, then `it("<does X> when <Y>")`. Arrange, act, assert; one behaviour per test. No shared mutable state between tests.
**Why.** A failing name should say what broke.
**Do / Don't.** `it("returns 404 when the patient belongs to another clinic")` / `it("works")`.
**Exceptions.** none.

### TEST-STYLE-2 · Deterministic  `[review]`
**Rule.** Control time (`vi.useFakeTimers` or an injected clock) and IDs. Snapshots only for generated contracts.
**Why.** Tests that depend on the clock or on random data fail at midnight.
**Do / Don't.** Fixed `clinicDate` in the fixture / `new Date()` in an assertion.
**Exceptions.** none.

### TEST-STYLE-3 · Flaky tests are bugs  `[review]`
**Rule.** Fix a flaky test, or quarantine it with an issue link in the same PR. Never add retries in CI.
**Why.** A suite people re-run is a suite people stop reading.
**Do / Don't.** `it.skip` with `TODO(#123)` / `retry: 3`.
**Exceptions.** none.

## Fixtures and helpers

### TEST-FIX-1 · Use the shared harnesses  `[review]`
**Rule.** API: `useApiSuite` / `useDb` from `test/integration/helpers/suite.ts` and `helpers/fixtures.ts`. Build data with factory functions, not copy-pasted literals. Web: `apps/web/test/render.tsx`.
**Why.** DB, app and fixture setup is written once.
**Do / Don't.** `useApiSuite(...)` / a new `beforeAll` that builds its own app.
**Exceptions.** none.

## Web tests

### TEST-WEB-1 · Query like a user  `[review]`
**Rule.** Testing Library queries by role, label or text. `data-testid` only when nothing else works. Use `user-event` for interaction.
**Why.** Tests then survive refactors and prove accessibility basics.
**Do / Don't.** `getByRole("button", { name: … })` / `getByTestId("btn-3")`.
**Exceptions.** none.

### TEST-WEB-2 · Mock the network, not your modules  `[test: apps/web/test/setup.ts]`
**Rule.** Mock the API with MSW using the typed handlers in `apps/web/test/msw/http.ts` (`server.use(mockApi.get("/v1/me", () => …))`, built on the generated `paths`). `setup.ts` starts the server with `onUnhandledFrame: "error"` (the msw 3 name), so a request with no handler fails the test. Do not mock modules you own, except `lib/supabase` (the auth SDK boundary). Existing tests that mock `lib/api/client` move to MSW when they are next touched.
**Why.** A contract change then breaks the mock at typecheck, and tests exercise the real client.
**Do / Don't.** `server.use(mockApi.get("/v1/me", () => me({})))`, `problem("rate_limited", 429)` for errors / `vi.mock("../lib/api/client")`. `shell.test.tsx` still mocks the client and moves when next touched.
**Exceptions.** none.

# OneSwasth engineering standards

Version 1 · 20 Dec 2026 · plan: [`docs/plans/ENGINEERING_STANDARDS.md`](../plans/ENGINEERING_STANDARDS.md)

These standards say what good code looks like in this repo. They are for the people and the Claude sessions that write feature code from P2 onwards. Read the file for the area you touch **before** you write code, and cite rule IDs (`BE-SVC-1`) in PRs and reviews.

| File | Area | ID prefix |
|---|---|---|
| [`general.md`](general.md) | Clean code, both apps | `GEN-` |
| [`backend.md`](backend.md) | `apps/api` layers, DB, errors, logging | `BE-` |
| [`api-design.md`](api-design.md) | HTTP contract semantics | `API-` |
| [`frontend.md`](frontend.md) | `apps/web` layout, state, forms, styling, i18n | `FE-` |
| [`testing.md`](testing.md) | What to test and how | `TEST-` |
| [`security.md`](security.md) | Security coding rules beyond tenancy | `SEC-` |
| [`performance.md`](performance.md) | Budgets and query rules | `PERF-` |
| [`domain.md`](domain.md) | Money, phone, names, dates, IDs, statuses | `DOM-` |
| [`git-workflow.md`](git-workflow.md) | Branches, commits, PRs, docs | `GIT-` |

## Precedence

1. Frozen invariants (`PROJECT_SUMMARY.md` §4)
2. `ARCHITECTURE_DECISIONS.md` (ADR)
3. `CLAUDE.md` hard rules
4. These standards
5. Local style of the surrounding code

If two sources disagree, the higher one wins and the lower one gets fixed in the same PR.

## Rule format

```md
### BE-SVC-3 · Title  `[tag]`
**Rule.** One or two imperative sentences.
**Why.** The maintenance cost it prevents.
**Do / Don't.** Short TS snippets in this codebase's style.
**Exceptions.** …or "none".
```

An ID is never reused. A retired rule is struck through (`~~BE-SVC-3~~`), not deleted.

### Enforcement tags

| Tag | Meaning |
|---|---|
| `[biome: <rule>]` | A Biome lint rule fails `pnpm lint` |
| `[tsc]` | The TypeScript compiler (`strict` settings) |
| `[depcruise: <rule>]` | A rule in `.dependency-cruiser.cjs` |
| `[test: <file>]` | A unit or integration test enforces it |
| `[ci]` | A CI step or script |
| `[review]` | No tool checks it; reviewers (and Claude's self-review) do |

A tag with a dagger, such as `[depcruise: web-feature-public-api]†`, names tooling this plan adds in a later work package (WP2 Biome rules, WP3 depcruise rules, WP5 MSW, WP6 CI scripts). Until that work package lands, treat the rule as `[review]`. The dagger is removed when the tool is live.

## Exceptions

An exception is allowed only with a reason, right where it happens:

```ts
// standards-exception: GEN-FN-2 — the Fastify hook signature fixes four positional parameters
```

or, for Biome: `// biome-ignore lint/<group>/<rule>: <ID> — <reason>`. An exception without an ID and a reason fails review.

## Changing a rule

Open a PR that changes `docs/standards/` with the rationale **and** the tooling change (lint rule, depcruise rule, test) in the same PR. Changing a pattern in code without changing the standard is not allowed (GEN-CONS-1).

## Future list (parked, not forgotten)

- Accessibility baseline (keyboard, focus, contrast, labels)
- Sentry / error reporting conventions
- Playwright E2E conventions (starts P4, ADR §11)

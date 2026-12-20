# Git workflow (`GIT-`)

### GIT-BR-1 · Branch names  `[review]`
**Rule.** `<type>/<scope>-<short-desc>`, with type one of `feat|fix|chore|docs|refactor|test` (`feat/p2-clinic-settings`).
**Why.** The branch tells the reader what kind of change it is.
**Do / Don't.** `fix/queue-stale-version` / `rishabh-work`.
**Exceptions.** none.

### GIT-PR-1 · PR titles are Conventional Commits  `[ci]` `scripts/check-pr-title.mjs`
**Rule.** `type(scope): subject`.
- Types: `feat fix refactor perf test docs chore ci build deps`.
- Scopes: `api web shared db ci docs deps`, or a module name (`patients`, `queue`).
- `!` marks a breaking change.
**Why.** With squash merge the PR title becomes the commit on `main`, so history stays readable. The `PR title` workflow (`.github/workflows/pr-title.yml`) checks it on open, edit and push; Dependabot PRs get the `deps:` / `ci:` prefix from `dependabot.yml`. A merge-queue or `Revert "…"` title does not match: retitle it.
**Do / Don't.** `feat(patients): register a patient` / `update stuff`.
**Exceptions.** none.

### GIT-MERGE-1 · Squash merge only  `[review]`
**Rule.** Merge with squash; the default commit message is the PR title. Commits inside a PR are free-form but meaningful. This is a GitHub repository setting (a user step).
**Why.** One commit per change on `main`.
**Do / Don't.** Squash / merge commits.
**Exceptions.** none.

### GIT-PR-2 · One concern per PR  `[review]`
**Rule.** One concern per PR; aim for ≤ 400 changed lines excluding generated files and migrations. Split a phase into work packages along this line.
**Why.** Big PRs get shallow reviews.
**Do / Don't.** A migration PR and a feature PR / one PR for a whole phase.
**Exceptions.** Mechanical changes (a rename, a formatter rule), in a PR of their own.

### GIT-PR-3 · PR description  `[review]` `.github/pull_request_template.md`
**Rule.** Use the template: what and why, the standards IDs touched, screenshots for UI, migration and env notes, and the definition-of-done checklist from `CLAUDE.md`.
**Why.** Reviewers see the intent and the checks at once.
**Do / Don't.** Fill every section or write "n/a".
**Exceptions.** none.

### GIT-AUTH-1 · Commit attribution  `[review]`
**Rule.** The repository owner is the sole author: no Claude co-author trailers on commits and no Claude attribution line on PRs.
**Why.** Project preference. It overrides tool defaults.
**Do / Don't.** Plain commit message / `Co-Authored-By: …`.
**Exceptions.** none.

### GIT-DOCS-1 · Docs are code  `[review]`
**Rule.** Write an ADR entry for a new cross-cutting decision or when reversing one; a phase plan in `docs/plans/`; a runbook in `docs/runbooks/`. Update the `ROADMAP.md` marker in the PR that finishes the item.
**Why.** Decisions need a home that outlives chat sessions.
**Do / Don't.** Update the doc in the same PR as the code.
**Exceptions.** none.

### GIT-REVIEW-1 · Self-review checklist  `[review]`
**Rule.** Before asking for a PR, walk through the `[review]` rules for the areas touched, and the definition of done: typecheck, lint, depcruise, knip, tests green; `check:drift` clean; migration committed if the schema changed; ROADMAP markers updated. Reviewers use the same list.
**Why.** Rules with no tool are only as good as the habit of checking them.
**Do / Don't.** Cite rule IDs in review comments (`BE-LAYER-1`).
**Exceptions.** none.

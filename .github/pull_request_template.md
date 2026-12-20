## What and why

<!-- What changes, and why now. Link the plan, roadmap item or issue. -->

## Standards touched

<!-- Rule IDs from docs/standards/ that this change follows or changes (e.g. BE-LAYER-2, FE-DATA-1). "n/a" if none. -->

## Screenshots

<!-- UI changes: before and after, in en and hi where text changed. "n/a" if none. -->

## Migration and environment notes

<!-- New migration? New or changed env vars (and the ENVIRONMENTS runbook)? Deploy order? "none" if none. -->

## Definition of done

- [ ] `typecheck`, `lint`, `depcruise`, `knip` and tests are green
- [ ] `check:drift` is clean (`openapi.json` and `schema.d.ts` regenerated if the API changed)
- [ ] Migration committed if the schema changed
- [ ] ROADMAP markers updated
- [ ] The PR title is a Conventional Commit (`type(scope): subject`)

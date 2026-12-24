# General: clean code and maintainability (`GEN-`)

Applies to `apps/api`, `apps/web` and `packages/shared`. Where a number is given as "guidance" (lines, parameters), a reviewer may accept more with a reason; the point is one idea per unit.

## Naming

### GEN-NAME-1 · Use the domain vocabulary  `[review]`
**Rule.** Name things with the words of `PROJECT_SUMMARY.md`: patient, visit, queue day, clinic date, doctor, front desk. Do not invent synonyms.
**Why.** Two names for one concept make code, tickets and the UI drift apart.
**Do / Don't.**
```ts
const queueDay = await selectQueueDay(tx, clinicId, doctorId, clinicDate); // Do
const todaysList = await getList(tx, docId, day);                         // Don't
```
**Exceptions.** none.

### GEN-NAME-2 · No abbreviations  `[review]`
**Rule.** Spell words out. The only short forms are `id`, `url`, `ctx`, `tx`, `db`, `i18n`, `req`, `res`.
**Why.** Abbreviations are read differently by each reader and are not searchable.
**Do / Don't.** `registerPatient`, `appointmentCount` / `regPat`, `apptCnt`.
**Exceptions.** Loop indexes `i`, `j` in short loops; established library names.

### GEN-NAME-3 · Booleans read as questions  `[review]`
**Rule.** Booleans start with `is`, `has`, `can` or `should`.
**Why.** `if (active)` hides whether it is a flag, a status or an object.
**Do / Don't.** `isDeactivated`, `hasOpenVisit` / `deactivated`, `openVisit` (for a boolean).
**Exceptions.** Fields that mirror an external contract.

### GEN-NAME-4 · Units go in the name  `[review]`
**Rule.** A number with a unit carries it: `timeoutMs`, `amountPaise`, `durationMin`.
**Why.** A bare `timeout` has caused every unit bug ever shipped.
**Do / Don't.** `idleTimeoutMs = 30 * 60_000` / `idleTimeout = 1800`.
**Exceptions.** none.

### GEN-NAME-5 · Plural collections, verbs for functions  `[review]`
**Rule.** Collections are plural (`patients`), maps keyed by id are `xById`. Functions are verbs (`listPatients`), values are nouns.
**Why.** The call site then reads as a sentence.
**Do / Don't.** `const patientById = new Map(...)` / `const patientMap`.
**Exceptions.** none.

## Functions

### GEN-FN-1 · One thing at one level of abstraction  `[biome: complexity/noExcessiveCognitiveComplexity]`
**Rule.** A function does one thing. Guidance: ≤ 40 lines (Biome fails at 60; a declarative table may carry a reasoned `biome-ignore`), cognitive complexity ≤ 15. Split by responsibility, not to hit a number.
**Why.** Long functions hide the second thing they do and are hard to test.
**Do / Don't.** A service function reads like a recipe: validate, load, decide, write, audit, map. Don't mix HTTP, SQL and formatting in one body.
**Exceptions.** Declarative tables (a route list, a schema) may be long. Say so in a `biome-ignore` reason.

### GEN-FN-2 · Few parameters, no flag arguments  `[review]`
**Rule.** At most 3 positional parameters; beyond that take one object parameter. No boolean flag parameters: split the function or name a field in an options object.
**Why.** `f(a, true, false)` cannot be read at the call site.
**Do / Don't.** `listPatients(tx, { clinicId, limit })` / `listPatients(tx, clinicId, 50, true, false)`.
**Exceptions.** Framework signatures (Fastify hooks, React callbacks).

### GEN-FN-3 · Guard clauses, shallow nesting  `[biome: style/noNestedTernary, style/useBlockStatements]`
**Rule.** Return early on the failing case. Keep nesting to 3 levels. No nested ternaries. Every `if`, `else` and loop body has braces.
**Why.** The happy path stays on the left edge and is easy to follow.
**Do / Don't.**
```ts
if (!patient) {
  throw new AppError("not_found");
}
return toPatientResponse(patient);
// Don't wrap the whole body in `if (patient) { ... } else { throw ... }`
```
**Exceptions.** none.

### GEN-FN-4 · Queries and commands are separate  `[review]`
**Rule.** A function either changes state or returns data, not both. A create that returns the created row is the one exception.
**Why.** Callers can then call a query twice without side effects.
**Do / Don't.** `findOpenVisit()` and `closeVisit()` / `closeVisitAndReturnNext()`.
**Exceptions.** Create-returning-row; `FOR UPDATE` reads inside a command.

### GEN-FN-5 · Pure core, I/O at the edges  `[review]`
**Rule.** Put decisions in pure functions; do I/O in route → service → repo.
**Why.** Pure functions are tested without a database or a DOM.
**Do / Don't.** A state-transition table in `shared/domain` plus a thin service call. Don't read the clock or the DB inside a rule.
**Exceptions.** none.

### GEN-FN-6 · Do not reassign parameters  `[biome: style/noParameterAssign]`
**Rule.** Never assign to a parameter; copy to a local.
**Why.** The caller's mental model of the argument breaks.
**Do / Don't.** `const name = input.name.trim()` / `input.name = input.name.trim()`.
**Exceptions.** none.

## Types

### GEN-TYPE-1 · Make illegal states unrepresentable  `[review]`
**Rule.** Use discriminated unions instead of bags of optional fields.
**Why.** Optional-field soups allow combinations that the code never handles.
**Do / Don't.**
```ts
type Slot = { kind: "walk_in" } | { kind: "booked"; startsAt: string }; // Do
type Slot = { kind: string; startsAt?: string };                       // Don't
```
**Exceptions.** none.

### GEN-TYPE-2 · Exhaustive switches  `[review]`
**Rule.** A `switch` over a union ends with `default: return value satisfies never`.
**Why.** Adding a status becomes a compile error at every place that must handle it (the `satisfies never` check is what makes tsc enforce it).
**Do / Don't.** See `satisfies never` above; don't use a silent `default: return null`.
**Exceptions.** none.

### GEN-TYPE-3 · No casts and no `!` without a reason  `[biome: style/noNonNullAssertion]`
**Rule.** No `as X` and no `!` outside boundary code (parsing, test setup). Each one needs a comment saying why it is safe. `as const` and `satisfies` are fine.
**Why.** A cast turns the compiler off exactly where bugs live.
**Do / Don't.** Parse with Zod and use the inferred type / `JSON.parse(x) as Patient`.
**Exceptions.** Tests (the `!` rule is off in `test/**`).

### GEN-TYPE-4 · One schema, one type, one name  `[review]`
**Rule.** Infer types from Zod; never write the same shape twice. The schema and its type share one name, with no `Schema` suffix (`Problem`, `MeResponse`, `Uuid`).
**Why.** Hand-written twins drift apart.
**Do / Don't.** `export const Problem = z.object(...); export type Problem = z.infer<typeof Problem>;`
**Exceptions.** none.

### GEN-TYPE-5 · `readonly` inputs, `T[]` arrays  `[biome: style/useConsistentArrayType]`
**Rule.** Mark input collections `readonly` (`readonly Role[]`). Write arrays as `T[]` (shorthand).
**Why.** The function cannot mutate the caller's data, and style stays uniform.
**Do / Don't.** `roles: readonly Role[]` / `roles: Array<Role>`.
**Exceptions.** none.

## Errors

### GEN-ERR-1 · Fail fast, never swallow  `[biome: suspicious/noEmptyBlockStatements]`
**Rule.** `catch` only to translate (into `AppError` or `ApiError`), retry or clean up. An empty `catch {}` needs a comment saying why ignoring is right.
**Why.** A swallowed error becomes a silent data bug.
**Do / Don't.** `catch (e) { throw new AppError("service_unavailable", { detail: "auth upstream" }); }` / `catch {}`.
**Exceptions.** Best-effort cleanup (logout, `finally`) with a comment.

### GEN-ERR-2 · Expected outcomes are values  `[review]`
**Rule.** Do not use exceptions as control flow for expected results. Return `undefined` or a result union; throw for real failures and rule violations that the API reports as a problem.
**Why.** Exceptions are slow, hard to type and easy to leak across layers.
**Do / Don't.** `findPatient()` returns `undefined`; the service decides whether that is `not_found`.
**Exceptions.** none.

## Constants and state

### GEN-CONST-1 · No magic values  `[review]`
**Rule.** Name numbers and strings that carry meaning. Put the constant next to its owner, or in shared `domain/` when both apps use it. Domain enums use `z.enum([...])` plus the inferred type with the same name (see `packages/shared/src/domain/status.ts`).
**Why.** A literal `30` is not searchable and has no reason attached.
**Do / Don't.** `const IDLE_TIMEOUT_MS = 30 * 60_000` / `setTimeout(fn, 1800000)`.
**Exceptions.** `0`, `1`, `-1`, `100` for percentages, and test data.

### GEN-STATE-1 · Immutable by default  `[review]`
**Rule.** Prefer `const`; do not mutate arguments; return new objects. Mutating locals the function owns is fine.
**Why.** Aliasing bugs disappear when nothing is shared and mutable.
**Do / Don't.** `return { ...row, status }` / `row.status = status; return row`.
**Exceptions.** Accumulators in a loop; React refs.

## Duplication and abstraction

### GEN-DRY-1 · Extract on the third repetition  `[review]`
**Rule.** Copy once; extract on the third occurrence. Prefer a little duplication to the wrong abstraction.
**Why.** Early abstractions are shaped by two examples and break on the third.
**Do / Don't.** Two similar repo queries stay as they are; three become one helper.
**Exceptions.** Security-sensitive code (tenancy filters) is shared at once.

### GEN-DRY-2 · No speculative code  `[ci]` knip
**Rule.** No option, hook, parameter or helper without a current caller. A domain helper is specified in the standards first and built in the phase that first uses it.
**Why.** Unused code still has to be read, tested and kept compatible.
**Do / Don't.** knip fails on unused exports, files and dependencies. Delete rather than comment out.
**Exceptions.** none.

## Modules and files

### GEN-MOD-1 · Small public surface  `[depcruise: module-public-api-only]`
**Rule.** `index.ts` exports only what other modules use. Import another module only through its `index`, never a deep path.
**Why.** A narrow surface lets a module change inside without breaking others.
**Do / Don't.** `import { recordAudit } from "../audit"` / `from "../audit/audit.service"`.
**Exceptions.** none.

### GEN-MOD-2 · Named exports only  `[biome: style/noDefaultExport]`
**Rule.** No default exports.
**Why.** Named exports keep renames and auto-imports consistent and greppable.
**Do / Don't.** `export function PatientList()` / `export default function () {}`.
**Exceptions.** Tool config files (`vite.config.ts`, `vitest.config.ts`, `drizzle.config.ts`, `*.config.ts`).

### GEN-MOD-3 · One responsibility per file  `[review]`
**Rule.** Guidance: ≤ 300 lines per file. Split by responsibility, not by line count.
**Why.** A file that does two things changes for two reasons.
**Do / Don't.** Move pure helpers out of a long service file; don't create `utils2.ts`.
**Exceptions.** Generated files, schema and contract files that are one long list.

### GEN-MOD-4 · Consistent file names  `[biome: style/useFilenamingConvention]`
**Rule.** API and shared: kebab-case with dot-separated parts (`account.routes.ts`). Web: PascalCase for component `.tsx` files, kebab-case for everything else (`use-me.ts`); `components/ui/*` stays lowercase.
**Why.** One scheme means no search for "was it useMe or use-me".
**Do / Don't.** `PatientList.tsx`, `use-patients.ts` / `patientList.tsx`, `usePatients.ts`.
**Exceptions.** `*.d.ts`.

## Comments

### GEN-DOC-1 · Comments explain why  `[review]`
**Rule.** Say why, never what. One-line JSDoc on every exported function or type whose name does not say it all. No commented-out code. A `TODO` links an issue: `TODO(#123)`.
**Why.** "What" comments rot; commented code confuses; unlinked TODOs are never done.
**Do / Don't.** `/** A foreign clinic's id is a 404, never a 403 (existence must not leak). */` / `// loop over rows`.
**Exceptions.** none.

## Consistency and change

### GEN-CONS-1 · Follow the existing pattern  `[review]`
**Rule.** Match the pattern in the surrounding code even if you would write it differently. Changing a pattern is a PR to these standards (and to the code, in one go).
**Why.** Ten styles in one codebase cost more than one imperfect style.
**Do / Don't.** Copy the shape of the `account` module for a new module.
**Exceptions.** none.

### GEN-CONS-2 · Boy-scout inside touched files only  `[review]`
**Rule.** Clean up a file you are already changing. Do not sweep unrelated files. Refactors go in their own commit, separate from behaviour changes.
**Why.** Unrelated churn hides the real change in review and in `git blame`.
**Do / Don't.** `refactor(patients): …` and `feat(patients): …` as two commits.
**Exceptions.** none.

### GEN-CONS-3 · Delete dead code  `[ci]` knip
**Rule.** Delete unused code, files and dependencies; git keeps history.
**Why.** Dead code still gets read and still breaks refactors.
**Do / Don't.** knip must be clean to merge.
**Exceptions.** none.

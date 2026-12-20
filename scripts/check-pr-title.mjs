// GIT-PR-1: PR titles are Conventional Commits, because squash merge makes the title the commit
// on `main`. Usage: `node scripts/check-pr-title.mjs "<title>"` or `--self-test`.
// The title comes in as an argument, never interpolated into a shell command (see the workflow).

const TYPES = ["feat", "fix", "refactor", "perf", "test", "docs", "chore", "ci", "build", "deps"];
const MAX_LENGTH = 100;
// type(scope)!: subject. The scope is optional: `api web shared db ci docs deps` or a module name.
const PATTERN = new RegExp(`^(${TYPES.join("|")})(\\(([a-z][a-z0-9-]*)\\))?(!)?: (\\S.*)$`);

/** Returns a list of problems; empty when the title is valid. */
export function titleProblems(title) {
  const problems = [];
  if (title.length > MAX_LENGTH) {
    problems.push(`longer than ${MAX_LENGTH} characters (${title.length})`);
  }
  if (!PATTERN.test(title)) {
    problems.push(
      `expected "type(scope)!: subject" with type one of ${TYPES.join(", ")}; scope is lowercase kebab-case and optional`,
    );
  } else if (title.endsWith(".")) {
    problems.push("the subject must not end with a period");
  }
  return problems;
}

function selfTest() {
  const valid = [
    "feat(patients): register a patient",
    "fix: stop the queue from skipping a token",
    "refactor(web)!: rename the feature folder",
    "deps: Bump zod from 4.6.6 to 4.6.7",
    "ci: pin actions by SHA",
    "chore(standards): engineering standards, lint tightening, web features layout",
  ];
  const invalid = [
    "update stuff",
    "Feat(web): capital type",
    "feat(Web): capital scope",
    "feat(web) missing colon",
    "feat(web):no space",
    "feat(web): ",
    "feature(web): unknown type",
    "feat(web): ends with a period.",
    `feat: ${"x".repeat(MAX_LENGTH)}`,
    "",
  ];
  const wrong = [
    ...valid.filter((t) => titleProblems(t).length > 0).map((t) => `should pass: ${t}`),
    ...invalid.filter((t) => titleProblems(t).length === 0).map((t) => `should fail: ${t}`),
  ];
  if (wrong.length > 0) {
    console.error(wrong.join("\n"));
    process.exit(1);
  }
  console.log(`self-test ok (${valid.length} valid, ${invalid.length} invalid titles)`);
}

const arg = process.argv[2];
if (arg === "--self-test") {
  selfTest();
} else if (arg === undefined) {
  console.error('usage: check-pr-title.mjs "<title>" | --self-test');
  process.exit(2);
} else {
  const problems = titleProblems(arg);
  if (problems.length > 0) {
    console.error(`PR title "${arg}" is not a Conventional Commit:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`PR title ok: ${arg}`);
}

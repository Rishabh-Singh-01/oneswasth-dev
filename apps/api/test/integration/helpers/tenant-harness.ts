import { type CollectedRoute, routeKey } from "./test-app";

/** True when the path has a parameter such as `/v1/patients/:id`. */
export const hasParams = (url: string): boolean => /\/:[A-Za-z]/.test(url);

/**
 * The coverage rule (ADR §11): every route with a path parameter needs a cross-tenant fixture or
 * a reasoned exemption, and neither list may name a route that no longer exists. Returns the
 * problems found; an empty list means the rule holds.
 */
export function coverageProblems(
  routes: CollectedRoute[],
  fixtures: Record<string, unknown>,
  exempt: Record<string, string>,
): string[] {
  const parameterised = routes.flatMap((r) =>
    hasParams(r.url) ? r.methods.map((m) => routeKey(m, r.url)) : [],
  );
  const problems: string[] = [];
  for (const key of parameterised) {
    if (!(key in fixtures) && !(key in exempt)) {
      problems.push(`${key} has no cross-tenant fixture and no NO_TENANT_RESOURCE entry`);
    }
  }
  for (const [key, reason] of Object.entries(exempt)) {
    if (!reason.trim()) {
      problems.push(`${key} is exempt without a reason`);
    }
    if (key in fixtures) {
      problems.push(`${key} is both fixtured and exempt`);
    }
  }
  const known = new Set(parameterised);
  for (const key of [...Object.keys(fixtures), ...Object.keys(exempt)]) {
    if (!known.has(key)) {
      problems.push(`${key} is listed but is not a parameterised route`);
    }
  }
  return problems;
}

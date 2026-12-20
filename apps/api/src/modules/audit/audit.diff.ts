export type Fields = Record<string, unknown>;

const SENSITIVE = /(password|passwd|secret|token|otp|note)/i;
const REDACTED = "[redacted]";

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const redact = (o: Fields | undefined): Fields | undefined => {
  if (!o) {
    return o;
  }
  return Object.fromEntries(
    Object.entries(o).map(([k, v]) => [
      k,
      SENSITIVE.test(k) && typeof v !== "boolean" ? REDACTED : v,
    ]),
  );
};

/**
 * Shallow diff for audit rows: keeps only the keys that changed, so rows stay small and never
 * carry untouched data. With only `after` (a create) or only `before` (a removal), it keeps that
 * side whole. Values under password/secret/token/otp/note-like keys are replaced with
 * "[redacted]" as a safety net; callers must still not pass secrets.
 * Booleans are kept: a flag such as `mustChangePassword` cannot carry a secret and the trail needs it.
 */
export function diffChanged(
  before: Fields | null | undefined,
  after: Fields | null | undefined,
): { before: Fields | null; after: Fields | null } {
  if (!before || !after) {
    return {
      before: redact(before ?? undefined) ?? null,
      after: redact(after ?? undefined) ?? null,
    };
  }
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (k) => !same(before[k], after[k]),
  );
  const pick = (o: Fields) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
  return { before: redact(pick(before)) ?? null, after: redact(pick(after)) ?? null };
}

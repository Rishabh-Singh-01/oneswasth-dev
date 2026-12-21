import { useEffect } from "react";
import type { FieldValues, Resolver, UseFormWatch } from "react-hook-form";
import type { z } from "zod";

/**
 * A react-hook-form resolver that validates with the **shared request schema** (FE-FORM-1): the
 * form's values are turned into the request, parsed, and each issue lands on the form field of
 * the same name as the first segment of the issue's path.
 */
export function requestResolver<V extends FieldValues>(
  schema: z.ZodType,
  toRequest: (values: V) => unknown,
): Resolver<V> {
  return async (values) => {
    const parsed = schema.safeParse(toRequest(values));
    if (parsed.success) {
      return { values, errors: {} };
    }
    const errors: Record<string, { type: string; message: string }> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "root");
      errors[field] ??= { type: issue.code, message: issue.message };
    }
    return { values: {}, errors } as never;
  };
}

/**
 * The PATCH body for the fields whose text changed (API-FIELD-1: omitted = unchanged, `null` =
 * cleared). `convert` turns a non-empty text into the value the API wants (a phone into E.164).
 */
export function changedFields<K extends string>(
  now: Record<K, string>,
  before: Record<K, string>,
  convert: Partial<Record<K, (text: string) => unknown>> = {},
): Partial<Record<K, unknown>> {
  const out: Partial<Record<K, unknown>> = {};
  for (const key of Object.keys(now) as K[]) {
    const text = now[key].trim();
    if (text !== before[key].trim()) {
      out[key] = text === "" ? null : (convert[key]?.(text) ?? text);
    }
  }
  return out;
}

/**
 * Runs `clear` when the user edits a field, so an old "could not save" or "Saved." message goes
 * away as soon as they start changing things again (a subscription, so an effect is right here).
 * Values replaced by the server's copy after a save are not edits.
 */
export function useClearOnEdit<V extends FieldValues>(watch: UseFormWatch<V>, clear: () => void) {
  useEffect(() => {
    const subscription = watch((_values, info) => {
      if (info.type === "change") {
        clear();
      }
    });
    return () => subscription.unsubscribe();
  }, [watch, clear]);
}

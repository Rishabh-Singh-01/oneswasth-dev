import type { FieldIssue } from "@oneswasth/shared";
import fp from "fastify-plugin";
import { AppError } from "../lib/errors";

/** With the `u` flag a proper pair is one code point, so this matches only halves of a pair. */
const LONE_SURROGATE = /\p{Surrogate}/u;

/** Postgres refuses NUL in `text`, and both in `jsonb`: valid JSON that can never be stored. */
const isUnstorable = (s: string): boolean => s.includes("\0") || LONE_SURROGATE.test(s);

type Node = { value: unknown; path: string };

/** Real field paths are short. Past this they stop growing, so a deep body stays cheap. */
const MAX_PATH = 200;
const childPath = (path: string, key: string): string => {
  if (path.length > MAX_PATH) {
    return path;
  }
  return path ? `${path}.${key}` : key;
};

/** A bad key counts against its parent, because the key itself must not be repeated. */
const isBad = ({ value }: Node): boolean =>
  typeof value === "string"
    ? isUnstorable(value)
    : typeof value === "object" && value !== null && Object.keys(value).some(isUnstorable);

/** The path of the first unstorable string, or `null`. Not recursive: a client picks the depth. */
function findUnstorable(input: unknown): string | null {
  const stack: Node[] = [{ value: input, path: "" }];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (isBad(node)) {
      return node.path;
    }
    if (typeof node.value === "object" && node.value !== null) {
      for (const [key, value] of Object.entries(node.value)) {
        stack.push({ value, path: childPath(node.path, key) });
      }
    }
  }
  return null;
}

/**
 * SEC-INPUT-1: text the database cannot store is a `400` on every route, present and future. Runs
 * after the auth pipeline (`onRequest`), so 401 and 403 still win. The value is never repeated.
 */
export const inputGuardPlugin = fp(async (app) => {
  app.addHook("preValidation", async (req) => {
    for (const input of [req.body, req.query]) {
      const path = findUnstorable(input);
      if (path !== null) {
        const issue: FieldIssue = { path, message: "Unsupported characters" };
        throw new AppError("validation_failed", { errors: [issue] });
      }
    }
  });
});

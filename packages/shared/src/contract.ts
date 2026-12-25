import { z } from "zod";
import { NAME_MAX } from "./limits";

/** Pieces the request contracts in `api/` are built from. Not exported from the package. */

/** The version of a record that is edited with `expectedVersion`. */
export const Version = z.number().int().min(1);

/** A moment: ISO 8601 in UTC (ADR §8). */
export const Instant = z.iso.datetime();

/** Required text: trimmed, not empty. */
export const text = (max: number) => z.string().trim().min(1).max(max);

/** A person's name (DOM-NAME-1). The API collapses inner spaces with `cleanName`. */
export const FullName = text(NAME_MAX);

/** For `.refine(...NOT_EMPTY)`: an edit must change at least one field besides the version. */
export const NOT_EMPTY = [
  (v: Record<string, unknown>) =>
    Object.keys(v).some((k) => k !== "expectedVersion" && v[k] !== undefined),
  { message: "empty_update" },
] as const;

import { Writable } from "node:stream";
import * as shared from "@oneswasth/shared";
import pino from "pino";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { loggerOptions } from "../../src/lib/logger";

/** Text fields of the API contracts that say nothing about a person, so they may be logged. */
const SAFE = new Set([
  // The clinic itself, not a person.
  ...["code", "name", "timezone", "city", "locationUrl"],
  // A doctor's work details.
  ...["specialization", "doctorSpecialization", "room", "registrationNumber"],
  // Dates and times of day.
  ...["date", "clinicDate", "dueDate", "documentDate", "opensAt", "closesAt", "startsAt", "endsAt"],
  // A number, a date or an id, encoded.
  ...["cursor", "nextCursor"],
  // A fixed header value.
  "cache-control",
  // Parts of an error, which never repeat what was typed.
  ...["path", "message", "type", "detail", "requestId"],
]);

/** Formats that are ids, times or fixed values, never something a person typed. */
const SAFE_FORMATS = new Set(["uuid", "datetime"]);

/** What a field holds, without "optional", "nullable", "list of" or a transform around it. */
function bare(schema: z.ZodType): z.ZodType {
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable) {
    return bare(schema.unwrap() as z.ZodType);
  }
  if (schema instanceof z.ZodArray) {
    return bare(schema.element as z.ZodType);
  }
  return schema instanceof z.ZodPipe ? bare(schema.in as z.ZodType) : schema;
}

/** The names of every free-text field in a contract, however deep. */
function textFields(schema: z.ZodType): string[] {
  if (!(schema instanceof z.ZodObject)) {
    return [];
  }
  return Object.entries(schema.shape).flatMap(([key, value]) => {
    const field = bare(value as z.ZodType);
    const { type, format } = field.def as { type: string; format?: string };
    const isText = type === "string" && !SAFE_FORMATS.has(format ?? "");
    return isText ? [key] : textFields(field);
  });
}

const fields = new Set(
  Object.values(shared).flatMap((v) => (v instanceof z.ZodType ? textFields(v) : [])),
);

const logged = (row: Record<string, string>) => {
  let line = "";
  const stream = new Writable({
    write(chunk, _enc, cb) {
      line += String(chunk);
      cb();
    },
  });
  pino(loggerOptions("info"), stream).info({ row }, "x");
  return JSON.parse(line).row as Record<string, string>;
};

describe("log redaction", () => {
  it("covers every free-text field of the contracts, or the field is listed as safe", () => {
    expect(fields.size).toBeGreaterThan(15);
    const row = logged(Object.fromEntries([...fields].map((f) => [f, "typed"])));
    const readable = [...fields].filter((f) => row[f] === "typed" && !SAFE.has(f));
    expect(readable).toEqual([]);
  });

  it("covers the columns behind them too", () => {
    const row = logged({ nameSearch: "asha", preview: "fever", patientName: "Asha" });
    expect(new Set(Object.values(row))).toEqual(new Set(["[redacted]"]));
  });

  it("the safe list has no leftovers", () => {
    expect([...SAFE].filter((f) => !fields.has(f))).toEqual([]);
  });
});

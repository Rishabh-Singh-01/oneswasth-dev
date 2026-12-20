import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(import.meta.dirname, "../../src");
const ALLOWED = "db/tx-context.ts";
const FORBIDDEN = /set_config|lookup_clinic_code|lookup_mobile/;

function* sources(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* sources(path);
    } else if (/\.(ts|tsx|sql)$/.test(entry.name)) {
      yield path;
    }
  }
}

describe("transaction context confinement (ADR §2)", () => {
  it("only db/tx-context.ts calls set_config or names the app.lookup_* settings", () => {
    const offenders = [...sources(SRC)]
      .map((file) => relative(SRC, file))
      .filter((file) => file !== ALLOWED)
      .filter((file) => FORBIDDEN.test(readFileSync(join(SRC, file), "utf8")));
    expect(offenders).toEqual([]);
  });

  it("the allowed file really contains them (the scan is not vacuous)", () => {
    expect(readFileSync(join(SRC, ALLOWED), "utf8")).toMatch(FORBIDDEN);
  });
});

import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import inFont from "../src/assets/icons/material-symbols.json";
import { ICONS } from "../src/components/ui/icon-names";

const SRC = resolve(import.meta.dirname, "../src");
const NOT_USES = ["icon-names.ts", "schema.d.ts"];

const source = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file) && !NOT_USES.some((name) => file.endsWith(name)))
  .map((file) => readFileSync(resolve(SRC, file), "utf8"))
  .join("\n");

describe("the icon font", () => {
  it("holds exactly the icons of the list (else run icons:update)", () => {
    expect(inFont).toEqual([...ICONS].sort());
  });
  it("has no icon that the app does not use", () => {
    expect(ICONS.filter((name) => !source.includes(`"${name}"`))).toEqual([]);
  });
});

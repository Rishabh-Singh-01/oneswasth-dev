import { describe, expect, it } from "vitest";
import { cleanName } from "../src";

describe("cleanName", () => {
  it("trims, collapses every kind of whitespace and keeps the case", () => {
    expect(cleanName("  Vandana \t  de  Souza\n")).toBe("Vandana de Souza");
    expect(cleanName("आशा   राव")).toBe("आशा राव");
  });
});

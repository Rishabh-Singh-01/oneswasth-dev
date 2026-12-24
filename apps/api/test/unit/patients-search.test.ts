import { describe, expect, it } from "vitest";
import {
  containsPattern,
  normalizeName,
  parseSearch,
} from "../../src/modules/patients/patients.search";

describe("normalizeName", () => {
  it.each([
    ["  Ramesh   PATIL ", "ramesh patil"],
    ["José D’Souza", "jose d’souza"],
    ["सुनीता देवी", "सुनीता देवी"], // vowel signs are combining marks and must survive
  ])("%s", (name, want) => {
    expect(normalizeName(name)).toBe(want);
  });

  it("is the same for composed and decomposed input", () => {
    expect(normalizeName("Jos\u00e9")).toBe(normalizeName("Jose\u0301"));
  });
});

describe("containsPattern", () => {
  it("takes LIKE's own characters literally", () => {
    expect(containsPattern("50%_a\\")).toBe("%50\\%\\_a\\\\%");
  });
});

describe("parseSearch", () => {
  it.each([
    ["", []],
    ["   ", []],
    ["Patil ram", [name("patil"), name("ram")]],
    ["PAT-1042", [{ kind: "digits", patientNumber: 1042 }]],
    ["pat 1042", [{ kind: "digits", patientNumber: 1042 }]],
    ["pat", [name("pat")]],
    ["1042", [digits("1042", 1042)]],
    ["42", [{ kind: "digits", patientNumber: 42 }]],
    ["98230 44121", [digits("9823044121")]],
    ["+91 98230-44121", [digits("9823044121")]],
    ["919823044121", [digits("9823044121")]],
    ["09823044121", [digits("9823044121")]],
    ["ramesh 98230", [name("ramesh"), digits("98230", 98230)]],
    ["+", [name("+")]],
  ])("%j", (query, want) => {
    expect(parseSearch(query)).toEqual(want);
  });
});

function name(text: string) {
  return { kind: "name", text };
}
function digits(mobile: string, patientNumber?: number) {
  return { kind: "digits", mobile, ...(patientNumber === undefined ? {} : { patientNumber }) };
}

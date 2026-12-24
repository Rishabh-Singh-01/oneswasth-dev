import { describe, expect, it } from "vitest";
import { valuesFromSearch } from "../../../src/features/patients/patient-form";

describe("valuesFromSearch", () => {
  it.each([
    ["sunita  kale", "Sunita Kale", ""],
    ["Sunita McKale", "Sunita McKale", ""],
    ["सुनीता देवी", "सुनीता देवी", ""],
    ["98230 44120", "", "+91 98230 44120"],
    ["+91 98230-44120", "", "+91 98230 44120"],
    ["ramesh 98230 44120", "Ramesh", "+91 98230 44120"],
    ["ramesh 9823", "Ramesh", ""], // part of a mobile
    ["1042", "", ""],
    ["PAT-1042", "", ""],
    ["pat 1042", "", ""],
    ["", "", ""],
  ])("%s", (typed, fullName, mobileE164) => {
    expect(valuesFromSearch(typed)).toMatchObject({ fullName, mobileE164 });
  });
});

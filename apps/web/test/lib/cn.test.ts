import { describe, expect, it } from "vitest";
import { cn } from "../../src/lib/utils";

describe("cn", () => {
  it("keeps a type-scale token next to a text colour", () => {
    expect(cn("text-label-lg", "text-primary")).toBe("text-label-lg text-primary");
  });

  it("lets a later type-scale token replace an earlier one", () => {
    expect(cn("text-body-md", "text-label-sm")).toBe("text-label-sm");
  });

  it("keeps an icon-size token next to a colour", () => {
    expect(cn("text-icon-sm", "text-error")).toBe("text-icon-sm text-error");
  });

  it("lets the last radius win", () => {
    expect(cn("rounded", "rounded-lg")).toBe("rounded-lg");
  });
});

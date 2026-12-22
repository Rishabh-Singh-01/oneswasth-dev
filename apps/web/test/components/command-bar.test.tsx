import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CommandBar } from "../../src/components/layout/CommandBar";

describe("CommandBar", () => {
  it("has the page's one h1, the monogram without the honorific, and every slot", () => {
    render(
      <CommandBar
        title="Dr. Ananya Rao"
        monogram="Dr. Ananya Rao"
        leading={<a href="/back">Back</a>}
        status={<span>Active</span>}
        meta="General Physician · Room 2"
        actions={<button type="button">Save</button>}
        tabs={<nav aria-label="Sections">Tabs</nav>}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Dr. Ananya Rao" })).toBeInTheDocument();
    expect(screen.getByText("AR")).toHaveAttribute("aria-hidden", "true");
    for (const text of ["Back", "Active", "General Physician · Room 2", "Save", "Tabs"]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });
});

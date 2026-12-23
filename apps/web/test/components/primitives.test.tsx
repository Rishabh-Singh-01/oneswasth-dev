import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Avatar, initialsOf } from "../../src/components/ui/avatar";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardRow,
  CardTitle,
} from "../../src/components/ui/card";
import { CountBadge } from "../../src/components/ui/count-badge";
import { Dialog, DialogContent, DialogHeader, DialogTrigger } from "../../src/components/ui/dialog";
import { EmptyState } from "../../src/components/ui/empty-state";
import { Field } from "../../src/components/ui/field";
import { SegmentedControl } from "../../src/components/ui/segmented-control";
import { Select } from "../../src/components/ui/select";
import { Table, TableBody, TableEmpty, TablePagination } from "../../src/components/ui/table";
import { TabItem, Tabs } from "../../src/components/ui/tabs";
import { Textarea } from "../../src/components/ui/textarea";

describe("Field", () => {
  it("wires label, helper/error text, aria-invalid and the required marker", () => {
    render(<Field label="Mobile" error="Too short" required />);
    const input = screen.getByLabelText(/mobile/i);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription("Too short");
    expect(screen.getByText("*")).toHaveAttribute("aria-hidden", "true");
  });

  it("renders leading and trailing adornments around the input", () => {
    render(<Field label="Mobile" leading={<span>+91</span>} trailing={<span>ok</span>} />);
    expect(screen.getByText("+91")).toBeInTheDocument();
    expect(screen.getByLabelText("Mobile")).toBeInTheDocument();
  });
});

describe("Tabs", () => {
  it("marks the active tab with aria-current and shows its count", () => {
    render(
      <Tabs aria-label="Sections">
        <TabItem href="#a" active count={3}>
          Due
        </TabItem>
        <TabItem href="#b">Done</TabItem>
      </Tabs>,
    );
    expect(screen.getByRole("link", { name: /due/i })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /done/i })).not.toHaveAttribute("aria-current");
    expect(screen.getByText("3")).toBeInTheDocument();
  });
});

describe("Dialog", () => {
  it("has a labelled close button that closes it", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent>
          <DialogHeader title="Title" description="Body" closeLabel="Close dialog" />
        </DialogContent>
      </Dialog>,
    );
    await user.click(screen.getByText("Open"));
    await user.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("CountBadge", () => {
  it("can be named, or hidden when a sibling already announces the count", () => {
    const { rerender } = render(<CountBadge count={4} label="4 waiting" />);
    expect(screen.getByRole("img", { name: "4 waiting" })).toBeInTheDocument();
    rerender(<CountBadge count={4} decorative data-testid="c" />);
    expect(screen.getByTestId("c")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("Avatar", () => {
  it("derives initials from the name", () => {
    expect(initialsOf("Ramesh Kumar")).toBe("RK");
    expect(initialsOf("  priya ")).toBe("P");
    expect(initialsOf("")).toBe("");
    expect(initialsOf("Dr. Ananya Rao")).toBe("AR");
    expect(initialsOf("Dr Asha Rao")).toBe("AR");
    expect(initialsOf("dr.Meera Deshmukh")).toBe("MD");
    expect(initialsOf("डॉ. अनन्या राव")).toBe("अर");
    // only a title at the start counts: a name that merely begins with "Dr" is kept
    expect(initialsOf("Drishti Shah")).toBe("DS");
    render(<Avatar name="Asha Rao" data-testid="a" />);
    expect(screen.getByTestId("a")).toHaveTextContent("AR");
  });
});

describe("SegmentedControl", () => {
  it("reports the chosen value and marks the current one pressed", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <SegmentedControl
        label="Language"
        value="en"
        onValueChange={onValueChange}
        options={[
          { value: "en", label: "English" },
          { value: "hi", label: "हिन्दी" },
        ]}
      />,
    );
    expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "हिन्दी" }));
    expect(onValueChange).toHaveBeenCalledWith("hi");
  });
});

describe("Card, table and form controls", () => {
  it("composes a banded card with description, divided rows and footer", () => {
    render(
      <Card>
        <CardHeader actions={<button type="button">Edit</button>}>
          <CardTitle>Details</CardTitle>
          <CardDescription>Read only</CardDescription>
        </CardHeader>
        <CardRow>Row</CardRow>
        <CardFooter>Footer</CardFooter>
      </Card>,
    );
    expect(screen.getByRole("heading", { name: "Details" })).toBeInTheDocument();
    expect(screen.getByText("Read only")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByText("Row")).toHaveClass("border-b");
    expect(screen.getByText("Footer")).toHaveClass("border-t");
  });

  it("shows an empty state inside a table with a pagination footer", () => {
    render(
      <>
        <Table>
          <TableBody>
            <TableEmpty colSpan={3}>
              <EmptyState icon="person_search" title="No patients" body="Try again" action="Go" />
            </TableEmpty>
          </TableBody>
        </Table>
        <TablePagination summary="Showing 0 of 0">
          <button type="button">Next</button>
        </TablePagination>
      </>,
    );
    expect(screen.getByText("No patients")).toBeInTheDocument();
    expect(screen.getByText("Showing 0 of 0")).toBeInTheDocument();
    expect(screen.getByRole("cell")).toHaveAttribute("colspan", "3");
  });

  it("renders a native select and a textarea with the shared control look", () => {
    render(
      <>
        <Select aria-label="Gender">
          <option>F</option>
        </Select>
        <Textarea aria-label="Notes" />
      </>,
    );
    expect(screen.getByRole("combobox", { name: "Gender" })).toHaveClass("rounded-lg");
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveClass("min-h-24", "h-auto");
  });
});

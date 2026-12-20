import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../../src/components/ui/button";

describe("Button", () => {
  it("renders variants using token classes and an optional leading icon", () => {
    render(
      <Button variant="destructive" leadingIcon="delete">
        Remove
      </Button>,
    );
    const btn = screen.getByRole("button", { name: /remove/i });
    expect(btn).toHaveClass("bg-error", "text-on-error", "rounded-lg");
    expect(btn).toHaveAttribute("type", "button");
    expect(btn.querySelector("[aria-hidden='true']")).toHaveTextContent("delete");
  });

  it("keeps the type scale and colour together (cn merge)", () => {
    render(<Button variant="danger">Sign out</Button>);
    expect(screen.getByRole("button")).toHaveClass("text-label-lg", "text-error");
  });

  it("renders a trailing icon after the label and supports the lg size", () => {
    render(
      <Button size="lg" trailingIcon="arrow_forward">
        Continue
      </Button>,
    );
    const btn = screen.getByRole("button", { name: /continue/i });
    expect(btn).toHaveClass("h-11");
    expect(btn.lastElementChild).toHaveTextContent("arrow_forward");
  });
});

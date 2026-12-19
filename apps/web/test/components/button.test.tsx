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
    expect(btn).toHaveClass("bg-error", "text-on-error", "rounded-base");
    expect(btn).toHaveAttribute("type", "button");
    expect(btn.querySelector("[aria-hidden='true']")).toHaveTextContent("delete");
  });
});

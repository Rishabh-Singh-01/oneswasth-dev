import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DialogForm } from "../../src/components/DialogForm";
import { startInEnglish } from "../app";

startInEnglish();

const setup = (action: { isPending: boolean; error: unknown }) => {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(
    <DialogForm action={action} onSubmit={onSubmit} onCancel={onCancel} submitLabel="Send">
      <input aria-label="Reason" />
    </DialogForm>,
  );
  return { onSubmit, onCancel };
};

describe("DialogForm", () => {
  it("Enter and the button submit; Cancel does not", async () => {
    const user = userEvent.setup();
    const { onSubmit, onCancel } = setup({ isPending: false, error: null });
    await user.type(screen.getByLabelText("Reason"), "x{Enter}");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(onSubmit).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("sends nothing twice, and says why it was refused", async () => {
    const user = userEvent.setup();
    const { onSubmit } = setup({ isPending: true, error: new Error("x") });
    await user.type(screen.getByLabelText("Reason"), "x{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});

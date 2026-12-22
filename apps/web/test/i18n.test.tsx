import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeAll, describe, expect, it } from "vitest";
import { initI18n } from "../src/i18n";
import { LoginPage } from "../src/pages/auth/LoginPage";
import { renderWithProviders } from "./render";

beforeAll(async () => {
  // A stored `hi` must be reflected on <html lang> at startup, not only after switching.
  localStorage.setItem("oneswasth.lang", "hi");
  await initI18n();
});

describe("i18n", () => {
  it("sets <html lang> from the stored language on init", () => {
    expect(document.documentElement.lang).toBe("hi");
  });

  it("switches between hi and en", async () => {
    renderWithProviders(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "अपने क्लिनिक में साइन इन करें" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "English" }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Sign in to your clinic" })).toBeInTheDocument(),
    );
    expect(document.documentElement.lang).toBe("en");
  });
});

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeAll, describe, expect, it } from "vitest";
import { i18n, initI18n, loadAppTexts } from "../src/i18n";
import { LoginPage } from "../src/pages/auth/LoginPage";
import { renderWithProviders } from "./render";

beforeAll(async () => {
  // A stored `hi` must be reflected on <html lang> at startup, not only after switching.
  localStorage.setItem("oneswasth.lang", "hi");
  // As in the app: the router asks for a signed-in page's texts before i18n has started.
  const texts = loadAppTexts();
  await initI18n();
  await texts;
});

describe("i18n", () => {
  it("sets <html lang> from the stored language on init", () => {
    expect(document.documentElement.lang).toBe("hi");
  });

  it("has the signed-in screens' English texts, also when they were asked for too early", () => {
    expect(i18n.getResource("en", "queue", "title")).toBe("Live queue");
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

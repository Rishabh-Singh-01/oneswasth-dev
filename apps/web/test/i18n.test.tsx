import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { initI18n } from "../src/i18n";
import { api } from "../src/lib/api/client";
import { HelloPage } from "../src/pages/HelloPage";
import { renderWithProviders } from "./render";

vi.mock("../src/lib/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/api/client")>();
  return { ...actual, api: { GET: vi.fn() } };
});
const GET = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;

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
    GET.mockResolvedValue({
      data: { message: "m", env: "local", version: "v" },
      response: new Response(),
    });
    renderWithProviders(<HelloPage />);
    await screen.findByText("v");
    expect(screen.getByText("OneSwasth की ओर से नमस्ते")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "English" }));
    await waitFor(() => expect(screen.getByText("Hello from OneSwasth")).toBeInTheDocument());
    expect(document.documentElement.lang).toBe("en");
  });
});

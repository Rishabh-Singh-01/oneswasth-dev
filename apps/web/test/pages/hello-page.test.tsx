import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n, setLanguage } from "../../src/i18n";
import { api } from "../../src/lib/api/client";
import { HelloPage } from "../../src/pages/HelloPage";
import { renderWithProviders } from "../render";

vi.mock("../../src/lib/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/lib/api/client")>();
  return { ...actual, api: { GET: vi.fn() } };
});
const GET = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;

const ok = (data: unknown) => ({ data, response: new Response() });
const problem = (code: string, status: number) => ({
  error: { type: "about:blank", title: code, status, code, requestId: "req-1" },
  response: new Response(null, { status }),
});

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(async () => {
  GET.mockReset();
  await setLanguage("en");
});

describe("HelloPage", () => {
  it("renders data from the API client", async () => {
    GET.mockResolvedValue(ok({ message: "Hello from OneSwasth", env: "local", version: "abc" }));
    renderWithProviders(<HelloPage />);
    expect(await screen.findByText("local")).toBeInTheDocument();
    expect(screen.getByText("abc")).toBeInTheDocument();
    expect(GET).toHaveBeenCalledWith("/v1/hello");
  });

  it("shows a translated problem and recovers on Retry", async () => {
    GET.mockResolvedValueOnce(problem("rate_limited", 429));
    renderWithProviders(<HelloPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/too many requests/i);

    GET.mockResolvedValueOnce(ok({ message: "Hello", env: "local", version: "v2" }));
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("v2")).toBeInTheDocument();
  });
});

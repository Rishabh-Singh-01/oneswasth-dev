import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../src/components/ui/button";
import { i18n, initI18n, setLanguage } from "../src/i18n";
import { api } from "../src/lib/api/client";
import { HelloPage } from "../src/pages/HelloPage";

vi.mock("../src/lib/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/api/client")>();
  return { ...actual, api: { GET: vi.fn() } };
});
const GET = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;

const ok = (data: unknown) => ({ data, response: new Response() });
const problem = (code: string, status: number) => ({
  error: { type: "about:blank", title: code, status, code, requestId: "req-1" },
  response: new Response(null, { status }),
});

function renderHello() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <HelloPage />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(async () => {
  GET.mockReset();
  await setLanguage("en");
});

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

describe("HelloPage", () => {
  it("renders data from the API client", async () => {
    GET.mockResolvedValue(ok({ message: "Hello from OneSwasth", env: "local", version: "abc" }));
    renderHello();
    expect(await screen.findByText("local")).toBeInTheDocument();
    expect(screen.getByText("abc")).toBeInTheDocument();
    expect(GET).toHaveBeenCalledWith("/v1/hello");
  });

  it("shows a translated problem and recovers on Retry", async () => {
    GET.mockResolvedValueOnce(problem("rate_limited", 429));
    renderHello();
    expect(await screen.findByRole("alert")).toHaveTextContent(/too many requests/i);

    GET.mockResolvedValueOnce(ok({ message: "Hello", env: "local", version: "v2" }));
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("v2")).toBeInTheDocument();
  });
});

describe("i18n", () => {
  it("switches between en and hi", async () => {
    GET.mockResolvedValue(ok({ message: "m", env: "local", version: "v" }));
    renderHello();
    await screen.findByText("v");
    expect(screen.getByText("Hello from OneSwasth")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "हिन्दी" }));
    await waitFor(() => expect(screen.getByText("OneSwasth की ओर से नमस्ते")).toBeInTheDocument());
    expect(document.documentElement.lang).toBe("hi");
  });
});

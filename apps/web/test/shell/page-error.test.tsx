import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Link, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lazyPage } from "../../src/app/lazy-page";
import { PageError } from "../../src/app/PageError";
import { useUnsavedGuard } from "../../src/lib/use-unsaved-guard";
import { startInEnglish } from "../app";

const reload = vi.fn();

function Form() {
  const blocker = useUnsavedGuard(true);
  return (
    <>
      <Link to="/gone">Go</Link>
      {blocker.state === "blocked" ? (
        <button type="button" onClick={() => blocker.proceed()}>
          Leave
        </button>
      ) : null}
    </>
  );
}

function Broken(): never {
  throw new Error("bug");
}

/** The page's file is gone, like after a deploy. */
const gone = lazyPage(
  () => Promise.reject<{ Page: () => null }>(new TypeError("Failed to fetch module")),
  "Page",
);

function open(path: string) {
  const router = createMemoryRouter(
    [
      {
        errorElement: <PageError />,
        children: [
          { path: "/form", element: <Form /> },
          { path: "/broken", element: <Broken /> },
          { path: "/gone", lazy: gone },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  return render(<RouterProvider router={router} />);
}

startInEnglish();
beforeEach(() => {
  sessionStorage.clear();
  reload.mockClear();
  vi.stubGlobal("location", { ...window.location, reload });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const message = () => screen.findByText("This page could not be opened");

describe("a page that fails", () => {
  it("whose file is gone reloads once, then says so and leaves the next step to the user", async () => {
    const first = open("/gone");
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    first.unmount();
    open("/gone");
    expect(await message()).toBeInTheDocument();
    expect(reload).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does not reload without a network", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    open("/gone");
    expect(await message()).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  it("because of a bug never reloads by itself", async () => {
    open("/broken");
    expect(await message()).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  it("still asks about unsaved text first", async () => {
    open("/form");
    await userEvent.click(screen.getByRole("link", { name: "Go" }));
    const leave = await screen.findByRole("button", { name: "Leave" });
    expect(reload).not.toHaveBeenCalled();
    await userEvent.click(leave);
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });
});

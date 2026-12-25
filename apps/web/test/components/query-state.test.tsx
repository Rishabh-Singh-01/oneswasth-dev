import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { QueryState } from "../../src/components/QueryState";
import { initI18n } from "../../src/i18n";
import { ApiError } from "../../src/lib/api/client";

beforeAll(async () => {
  await initI18n("en");
});

const base = { data: undefined, isPending: false, isError: false, error: null, refetch: vi.fn() };
const empty = { icon: "group", title: "Nobody here yet" } as const;

describe("QueryState", () => {
  it("loading: a status with the loading text", () => {
    render(<QueryState query={{ ...base, isPending: true }}>{() => <p>rows</p>}</QueryState>);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(screen.queryByText("rows")).toBeNull();
  });

  it("error: the problem's message and a Retry that refetches", async () => {
    const refetch = vi.fn();
    render(
      <QueryState
        query={{ ...base, isError: true, error: new ApiError("stale_version", 409), refetch }}
      >
        {() => <p>rows</p>}
      </QueryState>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("empty: the empty state instead of the children", () => {
    render(
      <QueryState
        query={{ ...base, data: [] as string[] }}
        isEmpty={(d) => d.length === 0}
        empty={empty}
      >
        {(d) => <p>{d.length} rows</p>}
      </QueryState>,
    );
    expect(screen.getByText("Nobody here yet")).toBeInTheDocument();
    expect(screen.queryByText(/rows/)).toBeNull();
  });

  it("data: renders the children with the data", () => {
    render(
      <QueryState
        query={{ ...base, data: ["a", "b"] }}
        isEmpty={(d) => d.length === 0}
        empty={empty}
      >
        {(d) => <p>{d.length} rows</p>}
      </QueryState>,
    );
    expect(screen.getByText("2 rows")).toBeInTheDocument();
  });

  it("without an isEmpty check, empty data still renders the children", () => {
    render(<QueryState query={{ ...base, data: [] as string[] }}>{() => <p>shown</p>}</QueryState>);
    expect(screen.getByText("shown")).toBeInTheDocument();
  });

  it("keepData: what is loaded stays when reading it again fails", () => {
    const failed = { ...base, data: "rows", isError: true, error: new Error("x") };
    const { rerender } = render(<QueryState query={failed}>{(d) => <p>{d}</p>}</QueryState>);
    expect(screen.queryByText("rows")).not.toBeInTheDocument();
    rerender(
      <QueryState query={failed} keepData>
        {(d) => <p>{d}</p>}
      </QueryState>,
    );
    expect(screen.getByText("rows")).toBeInTheDocument();
    rerender(<QueryState query={{ ...failed, data: undefined }} keepData />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SaveActions } from "../../src/components/SaveActions";
import { initI18n } from "../../src/i18n";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.useRealTimers();
});

const idle = { dirty: false, saving: false, saved: false, onDiscard: () => undefined };
const save = () => screen.getByRole("button", { name: /^(Save|Saving…)$/ });

describe("SaveActions", () => {
  it("idle: up to date, no Discard, Save off and secondary", () => {
    render(<SaveActions {...idle} />);
    expect(screen.getByRole("status")).toHaveTextContent("Up to date");
    expect(screen.queryByRole("button", { name: "Discard" })).toBeNull();
    expect(save()).toBeDisabled();
    expect(save()).toHaveClass("bg-surface-container-lowest");
  });

  it("dirty: says so, offers Discard, Save is primary and runs", () => {
    const onSave = vi.fn();
    const onDiscard = vi.fn();
    render(<SaveActions {...idle} dirty onSave={onSave} onDiscard={onDiscard} />);
    expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes");
    expect(save()).toHaveClass("bg-primary");
    fireEvent.click(save());
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onSave).toHaveBeenCalledOnce();
    expect(onDiscard).toHaveBeenCalledOnce();
  });

  it("saving: busy, and Discard is off", () => {
    render(<SaveActions {...idle} dirty saving />);
    expect(screen.getByRole("button", { name: "Saving…" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
  });

  it("saved: All changes saved for 2.5 s, then Up to date", () => {
    vi.useFakeTimers();
    render(<SaveActions {...idle} saved />);
    expect(screen.getByRole("status")).toHaveTextContent("All changes saved");
    act(() => vi.advanceTimersByTime(2500));
    expect(screen.getByRole("status")).toHaveTextContent("Up to date");
  });

  it("with a form id, the button submits that form", () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <>
        <form id="f" onSubmit={onSubmit} />
        <SaveActions {...idle} dirty form="f" />
      </>,
    );
    fireEvent.click(save());
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});

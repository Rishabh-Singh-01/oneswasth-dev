import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ScheduleTimeline } from "../../src/components/schedule/ScheduleTimeline";
import { initI18n, loadAppTexts } from "../../src/i18n";
import type { WeekBlock } from "../../src/lib/timeline";

beforeAll(async () => {
  await initI18n("en");
  await loadAppTexts();
});

const HOURS = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, opensAt: "09:00", closesAt: "18:00" }));
const ROWS: WeekBlock[] = [
  { weekday: 1, start: "10:00", end: "13:00" },
  { weekday: 6, start: "10:00", end: "14:00" },
];

function Harness({
  initial = ROWS,
  problem,
  onRows = () => undefined,
}: {
  initial?: WeekBlock[];
  problem?: { index: number; message: string };
  onRows?: (rows: WeekBlock[]) => void;
}) {
  const [rows, setRows] = useState(initial);
  const [openDay, setOpenDay] = useState<number | null>(null);
  return (
    <ScheduleTimeline
      rows={rows}
      hours={HOURS}
      problem={problem}
      openDay={openDay}
      onOpenDay={setOpenDay}
      onChange={(next) => {
        setRows(next);
        onRows(next);
      }}
    />
  );
}

const day = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}:`) });

describe("ScheduleTimeline", () => {
  it("each day's button says its schedule, outside hours and closed days included", () => {
    render(<Harness />);
    expect(day("Monday")).toHaveAccessibleName("Monday: 10:00 am to 1:00 pm");
    expect(day("Tuesday")).toHaveAccessibleName("Tuesday: off");
    expect(day("Saturday")).toHaveAccessibleName(
      "Saturday: 10:00 am to 2:00 pm, outside clinic hours, clinic closed",
    );
    expect(screen.getByText("Week total · 7 h")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("opens the day's editor, edits a time, and Done returns focus to the row", async () => {
    const onRows = vi.fn();
    render(<Harness onRows={onRows} />);
    await userEvent.click(day("Monday"));
    expect(day("Monday")).toHaveAttribute("aria-expanded", "true");
    await userEvent.selectOptions(screen.getByLabelText("Monday, block 1: ends"), "15:00");
    expect(onRows).toHaveBeenLastCalledWith([{ ...ROWS[0], end: "15:00" }, ROWS[1]]);
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(day("Monday")).toHaveFocus();
  });

  it("quick fill, copy to weekdays and clear change the week", async () => {
    const onRows = vi.fn();
    render(<Harness onRows={onRows} />);
    await userEvent.click(day("Monday"));
    await userEvent.click(screen.getByRole("button", { name: "Evening 5–9" }));
    expect(onRows).toHaveBeenLastCalledWith([
      { weekday: 1, start: "17:00", end: "21:00" },
      ROWS[1],
    ]);
    await userEvent.click(screen.getByRole("button", { name: "Match clinic hours" }));
    await userEvent.click(screen.getByRole("button", { name: "Copy to Mon–Fri" }));
    const copied = onRows.mock.lastCall?.[0] as WeekBlock[];
    expect(copied.map((r) => `${r.weekday} ${r.start}-${r.end}`)).toEqual([
      "1 09:00-18:00",
      "2 09:00-18:00",
      "3 09:00-18:00",
      "4 09:00-18:00",
      "5 09:00-18:00",
      "6 10:00-14:00",
    ]);
    await userEvent.click(screen.getByRole("button", { name: "Clear day" }));
    expect(screen.getByText("Not available on this day.")).toBeInTheDocument();
  });

  it("Add block stops at six a day", async () => {
    render(<Harness />);
    await userEvent.click(day("Monday"));
    for (let left = 5; left > 0; left--) {
      await userEvent.click(screen.getByRole("button", { name: `Add block (${left} remaining)` }));
    }
    expect(screen.getByRole("button", { name: "Add block (0 remaining)" })).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "Remove time block" })).toHaveLength(6);
  });

  it("a closed day cannot match the clinic's hours", async () => {
    render(<Harness />);
    await userEvent.click(day("Saturday"));
    expect(screen.getByRole("button", { name: "Match clinic hours" })).toBeDisabled();
    expect(screen.getByText("Outside the clinic's opening hours")).toBeInTheDocument();
  });

  it("a day with a problem is open by itself, with the message under its block", () => {
    render(
      <Harness
        initial={[{ weekday: 3, start: "16:00", end: "15:00" }]}
        problem={{ index: 0, message: "end_before_start" }}
      />,
    );
    expect(day("Wednesday")).toHaveAttribute("aria-expanded", "true");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("The end time must be after the start time.");
    expect(within(alert.parentElement as HTMLElement).getAllByRole("combobox")).toHaveLength(2);
  });

  it("without onChange it is read-only", () => {
    render(<ScheduleTimeline rows={ROWS} hours={HOURS} openDay={1} onOpenDay={() => undefined} />);
    expect(day("Monday")).toBeDisabled();
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});

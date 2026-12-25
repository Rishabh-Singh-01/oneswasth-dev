import { AppointmentStatus } from "@oneswasth/shared";
import { describe, expect, it } from "vitest";
import { fieldsFor } from "../../src/modules/calendar/calendar.status";

const T0 = new Date("2026-12-25T04:00:00Z");
const NOW = new Date("2026-12-25T05:00:00Z");
const arrived = { status: "arrived", arrivedAt: T0 } as const;
const scheduled = { status: "scheduled", arrivedAt: null } as const;

describe("fieldsFor", () => {
  it("the arrival time is set once and kept through completion and its correction", () => {
    expect(fieldsFor(scheduled, "arrived", NOW).arrivedAt).toBe(NOW);
    expect(fieldsFor(arrived, "completed", NOW)).toMatchObject({ arrivedAt: T0, completedAt: NOW });
    const completed = { status: "completed", arrivedAt: T0 } as const;
    expect(fieldsFor(completed, "arrived", NOW)).toMatchObject({
      arrivedAt: T0,
      completedAt: null,
    });
  });

  it("a cancelled one remembers where it was; going back forgets everything", () => {
    expect(fieldsFor(arrived, "cancelled", NOW)).toMatchObject({
      arrivedAt: T0,
      cancelledAt: NOW,
      cancelledFrom: "arrived",
    });
    expect(fieldsFor(scheduled, "cancelled", NOW).arrivedAt).toBeNull();
    expect(fieldsFor(arrived, "scheduled", NOW)).toMatchObject({ arrivedAt: null });
  });

  it.each(AppointmentStatus.options)("%s settles a flag", (to) => {
    expect(fieldsFor(scheduled, to, NOW)).toMatchObject({
      status: to,
      attentionReason: null,
      keptReason: null,
    });
  });
});

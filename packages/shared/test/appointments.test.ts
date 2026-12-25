import { describe, expect, it } from "vitest";
import {
  AppointmentStatus,
  CreateAppointmentRequest,
  CreateDoctorDateExceptionRequest,
  canCancelAppointment,
  canRestoreAppointment,
  canTransitionAppointment,
  newId,
  UpdateAppointmentRequest,
  VisitStatus,
} from "../src";

const ALLOWED = new Set([
  "scheduled>arrived",
  "scheduled>cancelled",
  "scheduled>no_show",
  "arrived>completed",
  "arrived>cancelled",
]);
const PAIRS = AppointmentStatus.options.flatMap((from) =>
  AppointmentStatus.options.map((to) => [from, to]),
);

describe("canTransitionAppointment", () => {
  it.each(PAIRS as [AppointmentStatus, AppointmentStatus][])("%s to %s", (from, to) => {
    expect(canTransitionAppointment(from, to)).toBe(ALLOWED.has(`${from}>${to}`));
  });
});

describe("canCancelAppointment", () => {
  it.each(AppointmentStatus.options.filter((s) => s !== "arrived"))(
    "%s: only while expected",
    (status) => {
      expect(canCancelAppointment({ status })).toBe(status === "scheduled");
    },
  );

  it.each(VisitStatus.options)("arrived with a %s visit: only when in no queue", (visitStatus) => {
    expect(canCancelAppointment({ status: "arrived", visitStatus })).toBe(
      visitStatus === "registered" || visitStatus === "cancelled",
    );
  });
});

describe("canRestoreAppointment", () => {
  const today = "2026-12-26";
  const on = (clinicDate: string) => ({ clinicDate, today });
  const [yesterday, tomorrow] = ["2026-12-25", "2026-12-27"];

  it.each(VisitStatus.options)("an arrival with a %s visit", (visitStatus) => {
    const arrived = { status: "arrived", visitStatus } as const;
    expect(canRestoreAppointment({ ...arrived, ...on(today) })).toBe(visitStatus === "registered");
    expect(canRestoreAppointment({ ...arrived, ...on(yesterday) })).toBe(false);
  });

  it("a no-show until its day is over", () => {
    expect(canRestoreAppointment({ status: "no_show", ...on(today) })).toBe(true);
    expect(canRestoreAppointment({ status: "no_show", ...on(yesterday) })).toBe(false);
  });

  it("a cancellation until its day is over, and only of an expected patient", () => {
    const cancelled = { status: "cancelled", cancelledFrom: "scheduled" } as const;
    expect(canRestoreAppointment({ ...cancelled, ...on(tomorrow) })).toBe(true);
    expect(canRestoreAppointment({ ...cancelled, ...on(yesterday) })).toBe(false);
    expect(canRestoreAppointment({ ...cancelled, cancelledFrom: "arrived", ...on(tomorrow) })).toBe(
      false,
    );
  });

  it.each(["scheduled", "completed"] as const)("never a %s one", (status) => {
    expect(canRestoreAppointment({ status, visitStatus: "registered", ...on(today) })).toBe(false);
  });
});

describe("appointment requests", () => {
  const book = {
    id: newId(),
    patientId: newId(),
    doctorId: newId(),
    startsAt: "2026-12-27T05:00:00.000Z",
  };

  it("refuses a reason over 200 characters and an unknown field", () => {
    expect(CreateAppointmentRequest.safeParse(book).success).toBe(true);
    const long = { ...book, reason: "a".repeat(201) };
    expect(CreateAppointmentRequest.safeParse(long).success).toBe(false);
    expect(CreateAppointmentRequest.safeParse({ ...book, slotMinutes: 5 }).success).toBe(false);
  });

  it("an edit changes something, and never the patient", () => {
    expect(UpdateAppointmentRequest.safeParse({ expectedVersion: 1 }).success).toBe(false);
    expect(UpdateAppointmentRequest.safeParse({ expectedVersion: 1, reason: null }).success).toBe(
      true,
    );
    const other = { expectedVersion: 1, patientId: newId() };
    expect(UpdateAppointmentRequest.safeParse(other).success).toBe(false);
  });
});

describe("CreateDoctorDateExceptionRequest", () => {
  const base = { id: newId(), date: "2026-12-28" };
  const ok = (v: object) => CreateDoctorDateExceptionRequest.safeParse({ ...base, ...v }).success;

  it("leave has no times, special hours have both in order", () => {
    expect(ok({ kind: "unavailable" })).toBe(true);
    expect(ok({ kind: "unavailable", startsAt: "09:00" })).toBe(false);
    expect(ok({ kind: "modified_hours", startsAt: "09:00", endsAt: "12:00" })).toBe(true);
    expect(ok({ kind: "modified_hours", startsAt: "09:00" })).toBe(false);
    expect(ok({ kind: "modified_hours", startsAt: "12:00", endsAt: "09:00" })).toBe(false);
  });
});

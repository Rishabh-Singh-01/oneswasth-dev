import { canTransitionVisit, correctionsOf, newId, VisitStatus } from "@oneswasth/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClinicCtx, Tx } from "../../src/db/with-clinic-tx";
import { insertAuditEvent } from "../../src/modules/audit/audit.repo";
import { lockOfVisits } from "../../src/modules/follow-up-links/follow-up-links.repo";
import { insertStatusEvents } from "../../src/modules/queue/queue.events.repo";
import { updateVisit, type VisitRow } from "../../src/modules/queue/queue.repo";
import { applyStatus, fieldsFor } from "../../src/modules/queue/queue.status";

vi.mock("../../src/modules/queue/queue.events.repo");
vi.mock("../../src/modules/queue/queue.repo");
vi.mock("../../src/modules/audit/audit.repo");
vi.mock("../../src/modules/follow-up-links/follow-up-links.repo");

const tx = {} as Tx;
const ctx: ClinicCtx = {
  clinicId: newId(),
  userId: newId(),
  roles: ["receptionist"],
  actorKind: "user",
};
const T0 = new Date("2026-12-25T04:00:00Z");
const T1 = new Date("2026-12-25T04:10:00Z");
const NOW = new Date("2026-12-25T05:00:00Z");

const visit = (over: Partial<VisitRow> = {}): VisitRow => ({
  id: newId(),
  clinicId: ctx.clinicId,
  visitNumber: 1001,
  patientId: newId(),
  doctorId: newId(),
  queueDayId: newId(),
  appointmentId: null,
  visitType: "walk_in",
  status: "waiting",
  position: 3,
  clinicDate: "2026-12-25",
  reason: "Fever",
  cancelReason: null,
  registeredAt: T0,
  waitingAt: T0,
  consultingAt: null,
  completedAt: null,
  cancelledAt: null,
  cancelledFrom: null,
  replacedVisitId: null,
  version: 1,
  createdAt: T0,
  createdBy: newId(),
  updatedAt: T0,
  updatedBy: null,
  ...over,
});

beforeEach(() => {
  vi.mocked(lockOfVisits).mockResolvedValue([]);
});
afterEach(() => vi.clearAllMocks());

describe("fieldsFor", () => {
  it("keeps the times of the way so far, so a correction does not restart the wait", () => {
    const seen = visit({ status: "completed", consultingAt: T1, completedAt: NOW });
    expect(fieldsFor(seen, "waiting", NOW)).toMatchObject({
      waitingAt: T0,
      consultingAt: null,
      completedAt: null,
    });
    expect(fieldsFor(seen, "consulting", NOW)).toMatchObject({
      consultingAt: T1,
      completedAt: null,
    });
  });

  it("sets the time of a step that is new", () => {
    const fresh = visit({ status: "registered", waitingAt: null });
    expect(fieldsFor(fresh, "waiting", NOW)).toMatchObject({ waitingAt: NOW });
    expect(fieldsFor(fresh, "consulting", NOW)).toMatchObject({ consultingAt: NOW });
    expect(fieldsFor(fresh, "completed", NOW)).toMatchObject({ completedAt: NOW });
  });

  it("a cancelled visit remembers where it was; any other status forgets the cancellation", () => {
    expect(fieldsFor(visit(), "cancelled", NOW)).toMatchObject({
      cancelledAt: NOW,
      cancelledFrom: "waiting",
    });
    const cancelled = visit({ status: "cancelled", cancelledAt: T1, cancelReason: "Left" });
    for (const to of ["registered", "waiting", "consulting", "completed"] as const) {
      expect(fieldsFor(cancelled, to, NOW)).toMatchObject({
        cancelledAt: null,
        cancelledFrom: null,
        cancelReason: null,
      });
    }
  });

  it.each(VisitStatus.options)("%s gives up the place and the link to the visit before", (to) => {
    expect(fieldsFor(visit(), to, NOW)).toMatchObject({
      status: to,
      position: null,
      replacedVisitId: null,
    });
  });
});

/** Every status change reception or a doctor can make: a normal step or a correction. */
const CHANGES = VisitStatus.options.flatMap((from) =>
  VisitStatus.options
    .filter(
      (to) =>
        canTransitionVisit(from, to) ||
        // A cancelled visit was never cancelled before that.
        VisitStatus.exclude(["cancelled"]).options.some((cancelledFrom) =>
          [true, false].some((isEarlierDay) =>
            correctionsOf({ status: from, cancelledFrom, isEarlierDay }).includes(to),
          ),
        ),
    )
    .map((to) => ({ from, to })),
);

describe("applyStatus", () => {
  it.each(CHANGES)("$from to $to: the row, one history entry and one audit row", async (change) => {
    const { from, to } = change;
    const before = visit({ status: from });
    await applyStatus(tx, ctx, { visit: before, to, action: "visit.corrected" });
    expect(vi.mocked(updateVisit).mock.calls).toEqual([
      [tx, before, ctx.userId, expect.objectContaining({ status: to })],
    ]);
    expect(vi.mocked(insertStatusEvents).mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({
        visitId: before.id,
        fromStatus: from,
        toStatus: to,
        actorId: ctx.userId,
      }),
    ]);
    expect(vi.mocked(insertAuditEvent).mock.calls).toEqual([
      [
        tx,
        expect.objectContaining({
          entityId: before.id,
          before: { status: from },
          after: { status: to },
        }),
      ],
    ]);
  });

  it("changes several visits in the given order", async () => {
    const first = visit({ status: "consulting" });
    const second = visit();
    await applyStatus(
      tx,
      ctx,
      { visit: first, to: "completed", action: "visit.completed" },
      { visit: second, to: "consulting", action: "visit.consulting_started" },
    );
    expect(vi.mocked(updateVisit).mock.calls.map(([, v]) => v.id)).toEqual([first.id, second.id]);
    expect(insertStatusEvents).toHaveBeenCalledTimes(1);
  });

  it("extra columns win over those of the status, and never reach the audit row", async () => {
    await applyStatus(tx, ctx, {
      visit: visit(),
      to: "cancelled",
      set: { cancelReason: "Went to a hospital", position: 7 },
      action: "visit.cancelled",
    });
    expect(vi.mocked(updateVisit).mock.calls[0]?.[3]).toMatchObject({ position: 7 });
    expect(JSON.stringify(vi.mocked(insertAuditEvent).mock.calls)).not.toContain("hospital");
  });
});

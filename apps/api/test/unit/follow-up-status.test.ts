import { FollowUpStatus } from "@oneswasth/shared";
import { describe, expect, it } from "vitest";
import { fieldsFor } from "../../src/modules/follow-up-links/follow-up-links.status";

const NOW = new Date("2026-12-26T05:00:00Z");

describe("fieldsFor", () => {
  it.each(FollowUpStatus.options)("%s: only its own columns are set", (to) => {
    const { completedAt, cancelledAt } = fieldsFor(to, NOW);
    expect([completedAt, cancelledAt]).toEqual([
      to === "completed" ? NOW : null,
      to === "cancelled" ? NOW : null,
    ]);
  });
  it("remembers whether a visit completed it", () => {
    expect(fieldsFor("completed", NOW).completedByVisit).toBe(false);
    expect(fieldsFor("completed", NOW, { visitId: "v" }).completedByVisit).toBe(true);
    expect(fieldsFor("active", NOW, { visitId: "v" }).completedByVisit).toBe(false);
  });
  it("keeps a reason with a cancellation only", () => {
    expect(fieldsFor("cancelled", NOW, { reason: "Moved" }).cancelReason).toBe("Moved");
    expect(fieldsFor("cancelled", NOW).cancelReason).toBeNull();
    expect(fieldsFor("active", NOW).cancelReason).toBeNull();
  });
});

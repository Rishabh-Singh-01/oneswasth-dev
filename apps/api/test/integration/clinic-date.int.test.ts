import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { withAdminTx } from "../../src/db/with-admin-tx";
import { todayIn } from "../../src/lib/clinic-date";
import { useDb } from "./helpers/suite";

useDb();

const scope = { clinicId: "00000000-0000-7000-8000-000000000000" };
const today = (tz: string) =>
  withAdminTx(scope, async (tx) => {
    const [row] = await tx.execute<{ today: string }>(sql`select ${todayIn(tz)} as today`);
    return row?.today;
  });
const dayIn = (tz: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

describe("todayIn", () => {
  it("returns the calendar day in the clinic's timezone as YYYY-MM-DD", async () => {
    for (const tz of ["Asia/Kolkata", "UTC", "Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
      const got = await today(tz);
      expect(got).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // The DB and this process agree, except in the instant around midnight in that zone.
      expect([dayIn(tz), dayIn(tz)]).toContain(got);
    }
  });

  it("rejects an unknown timezone instead of guessing", async () => {
    await expect(today("Not/AZone")).rejects.toThrow();
  });
});

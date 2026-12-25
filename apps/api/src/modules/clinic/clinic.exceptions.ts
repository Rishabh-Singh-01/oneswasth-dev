import {
  ClinicDate,
  type CreateDateExceptionRequest,
  type DateException,
  type DateExceptionListQuery,
  type DateExceptionListResponse,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { mapDbError } from "../../lib/db-errors";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf, idInUse } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { refreshFlags } from "../calendar";
import { toException } from "./clinic.mapper";
import * as repo from "./clinic.repo";
import { lockClinicForSetup } from "./clinic.setup";
import { clinicDateOf } from "./clinic.today";

export function listDateExceptions(
  ctx: ClinicCtx,
  query: DateExceptionListQuery,
): Promise<DateExceptionListResponse> {
  return withClinicTx(ctx, async (tx) => {
    const today = await clinicDateOf(tx, ctx.clinicId);
    const after = query.cursor ? decodeCursor(query.cursor, ClinicDate) : undefined;
    const rows = await repo.selectUpcomingDateExceptions(
      tx,
      ctx.clinicId,
      today,
      after,
      query.limit + 1,
    );
    const page = pageOf(rows, query.limit, (r) => r.date);
    return { ...page, items: page.items.map(toException) };
  });
}

/** `created` is false when the same id was sent before (a retry): the stored row is returned. */
export async function addDateException(
  ctx: ClinicCtx,
  body: CreateDateExceptionRequest,
): Promise<{ exception: DateException; created: boolean }> {
  try {
    return await withClinicTx(ctx, async (tx) => {
      await lockClinicForSetup(tx, ctx.clinicId);
      const today = await clinicDateOf(tx, ctx.clinicId);
      if (body.date < today) {
        throw new AppError("validation_failed", { detail: "The date is in the past" });
      }
      const inserted = await repo.insertDateException(tx, {
        id: body.id,
        clinicId: ctx.clinicId,
        date: body.date,
        kind: body.kind,
        opensAt: body.opensAt ?? null,
        closesAt: body.closesAt ?? null,
        note: body.note ?? null,
        createdBy: actorOf(ctx),
      });
      if (!inserted) {
        const existing = await repo.selectDateException(tx, ctx.clinicId, body.id);
        if (!existing) {
          throw idInUse();
        }
        return { exception: toException(existing), created: false };
      }
      await recordAudit(tx, ctx, {
        action: "clinic.date_exception_added",
        entityType: "clinic_date_exception",
        entityId: body.id,
        after: {
          date: body.date,
          kind: body.kind,
          opensAt: body.opensAt ?? null,
          closesAt: body.closesAt ?? null,
        },
      });
      await refreshFlags(tx, ctx, { today });
      return { exception: toException(inserted), created: true };
    });
  } catch (err) {
    throw mapDbError(err, {
      clinic_date_exceptions_clinic_id_date_key: () =>
        new AppError("date_exception_exists", { detail: "An active entry exists for this date" }),
    });
  }
}

export function cancelDateException(ctx: ClinicCtx, exceptionId: string): Promise<DateException> {
  return withClinicTx(ctx, async (tx) => {
    await lockClinicForSetup(tx, ctx.clinicId);
    const row = foundOr404(await repo.lockDateException(tx, ctx.clinicId, exceptionId));
    if (row.cancelledAt) {
      throw new AppError("invalid_transition", { detail: "Already cancelled" });
    }
    await repo.cancelDateException(tx, ctx.clinicId, exceptionId, actorOf(ctx));
    await recordAudit(tx, ctx, {
      action: "clinic.date_exception_cancelled",
      entityType: "clinic_date_exception",
      entityId: exceptionId,
      before: { date: row.date, kind: row.kind },
    });
    await refreshFlags(tx, ctx, { today: await clinicDateOf(tx, ctx.clinicId) });
    return toException(row);
  });
}

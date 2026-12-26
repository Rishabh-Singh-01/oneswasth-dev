import {
  ClinicDate,
  type CreateDoctorDateExceptionRequest,
  type DoctorDateException,
  type DoctorDateExceptionListQuery,
  type DoctorDateExceptionListResponse,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { mapDbError } from "../../lib/db-errors";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf, idInUse } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { refreshFlags } from "../calendar";
import { clinicDateOf } from "../clinic";
import { lockedDoctor } from "./staff.doctors";
import * as repo from "./staff.exceptions.repo";
import { toException } from "./staff.mapper";
import { selectDoctor } from "./staff.repo";

/** A doctor's leave and days with other hours, from today on. */
export function listDoctorExceptions(
  ctx: ClinicCtx,
  doctorId: string,
  query: DoctorDateExceptionListQuery,
): Promise<DoctorDateExceptionListResponse> {
  const after = query.cursor ? decodeCursor(query.cursor, ClinicDate) : undefined;
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    foundOr404(await selectDoctor(tx, clinicId, doctorId));
    const today = await clinicDateOf(tx, clinicId);
    const limit = query.limit + 1;
    const rows = await repo.selectUpcomingExceptions(tx, clinicId, doctorId, {
      today,
      after,
      limit,
    });
    const page = pageOf(rows, query.limit, (r) => r.date);
    return { ...page, items: page.items.map(toException) };
  });
}

/** `created` is false when the same id was sent before (a retry): the stored row is returned. */
export async function addDoctorException(
  ctx: ClinicCtx,
  doctorId: string,
  body: CreateDoctorDateExceptionRequest,
): Promise<{ exception: DoctorDateException; created: boolean }> {
  try {
    return await withClinicTx(ctx, async (tx) => {
      const { clinicId } = ctx;
      await lockedDoctor(tx, ctx, doctorId);
      const today = await clinicDateOf(tx, clinicId);
      if (body.date < today) {
        throw new AppError("validation_failed", { detail: "The date is in the past" });
      }
      const { id, date, kind } = body;
      const times = { startsAt: body.startsAt ?? null, endsAt: body.endsAt ?? null };
      const inserted = await repo.insertException(tx, {
        id,
        clinicId,
        doctorId,
        date,
        kind,
        ...times,
        note: body.note ?? null,
        createdBy: actorOf(ctx),
      });
      if (!inserted) {
        const existing = await repo.selectException(tx, clinicId, { doctorId, id });
        if (!existing) {
          throw idInUse();
        }
        return { exception: toException(existing), created: false };
      }
      await recordAudit(tx, ctx, {
        action: "doctor.date_exception_added",
        entityType: "doctor_date_exception",
        entityId: id,
        after: { doctorId, date, kind, ...times },
      });
      await refreshFlags(tx, ctx, { today, doctorId });
      return { exception: toException(inserted), created: true };
    });
  } catch (err) {
    throw mapDbError(err, {
      doctor_date_exceptions_doctor_id_date_key: () =>
        new AppError("date_exception_exists", { detail: "An active entry exists for this date" }),
    });
  }
}

export function cancelDoctorException(
  ctx: ClinicCtx,
  doctorId: string,
  exceptionId: string,
): Promise<DoctorDateException> {
  return withClinicTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const key = { doctorId, id: exceptionId };
    await lockedDoctor(tx, ctx, doctorId);
    const row = foundOr404(await repo.lockException(tx, clinicId, key));
    if (row.cancelledAt) {
      throw new AppError("invalid_transition", { detail: "Already cancelled" });
    }
    await repo.cancelException(tx, clinicId, key, actorOf(ctx));
    await recordAudit(tx, ctx, {
      action: "doctor.date_exception_cancelled",
      entityType: "doctor_date_exception",
      entityId: exceptionId,
      before: { doctorId, date: row.date, kind: row.kind },
    });
    await refreshFlags(tx, ctx, { today: await clinicDateOf(tx, clinicId), doctorId });
    return toException(row);
  });
}

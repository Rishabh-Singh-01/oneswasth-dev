import {
  ClinicDate,
  type ClinicHoursBlock,
  type ClinicHoursResponse,
  type ClinicResponse,
  type CreateDateExceptionRequest,
  type DateException,
  type DateExceptionListQuery,
  type DateExceptionListResponse,
  newId,
  type SetupResponse,
  setupChecklist,
  type UpdateClinicHoursRequest,
  type UpdateClinicRequest,
  type UpdateClinicSettingsRequest,
} from "@oneswasth/shared";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { toTimeOfDay } from "../../lib/clinic-date";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { mapDbError } from "../../lib/db-errors";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion, definedFields, hasChanges } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import * as repo from "./clinic.repo";
import { loadSetupFacts, lockClinicForSetup, refreshSetupStatus } from "./clinic.setup";
import { clinicDateOf } from "./clinic.today";

type ClinicRow = NonNullable<Awaited<ReturnType<typeof repo.lockClinic>>>;
type SettingsRow = NonNullable<Awaited<ReturnType<typeof repo.lockSettings>>>;

const toClinicResponse = (c: ClinicRow, s: SettingsRow): ClinicResponse => ({
  id: c.id,
  code: c.code,
  name: c.name,
  ...(c.address ? { address: c.address } : {}),
  ...(c.city ? { city: c.city } : {}),
  ...(c.primaryPhone ? { primaryPhoneE164: c.primaryPhone } : {}),
  ...(c.email ? { email: c.email } : {}),
  timezone: c.timezone,
  setupStatus: c.setupStatus,
  version: c.version,
  settings: toSettingsResponse(s),
});

const toSettingsResponse = (s: SettingsRow): ClinicResponse["settings"] => ({
  ...(s.receptionPhoneE164 ? { receptionPhoneE164: s.receptionPhoneE164 } : {}),
  ...(s.whatsappNumberE164 ? { whatsappNumberE164: s.whatsappNumberE164 } : {}),
  ...(s.locationUrl ? { locationUrl: s.locationUrl } : {}),
  defaultReminderChannel: s.defaultReminderChannel,
  version: s.version,
});

const toHoursResponse = (
  rows: { weekday: number; opensAt: string; closesAt: string }[],
  hoursVersion: number,
): ClinicHoursResponse => ({
  hoursVersion,
  weekly: rows.map((r) => ({
    weekday: r.weekday,
    opensAt: toTimeOfDay(r.opensAt),
    closesAt: toTimeOfDay(r.closesAt),
  })),
});

const toException = (r: {
  id: string;
  date: string;
  kind: DateException["kind"];
  opensAt: string | null;
  closesAt: string | null;
  note: string | null;
}): DateException => ({
  id: r.id,
  date: r.date,
  kind: r.kind,
  ...(r.opensAt ? { opensAt: toTimeOfDay(r.opensAt) } : {}),
  ...(r.closesAt ? { closesAt: toTimeOfDay(r.closesAt) } : {}),
  ...(r.note ? { note: r.note } : {}),
});

/** The clinic and its settings, unlocked (reads). */
async function readClinic(tx: Tx, clinicId: string) {
  const row = foundOr404(await repo.selectClinicWithSettings(tx, clinicId));
  return row;
}

async function loadClinicResponse(tx: Tx, clinicId: string): Promise<ClinicResponse> {
  const { clinic, settings } = await readClinic(tx, clinicId);
  return toClinicResponse(clinic, settings);
}

export function getClinic(ctx: ClinicCtx): Promise<ClinicResponse> {
  return withClinicTx(ctx, (tx) => loadClinicResponse(tx, ctx.clinicId));
}

async function lockedSettings(tx: Tx, clinicId: string): Promise<SettingsRow> {
  const settings = foundOr404(await repo.lockSettings(tx, clinicId));
  return settings;
}

export function updateClinicProfile(
  ctx: ClinicCtx,
  body: UpdateClinicRequest,
): Promise<ClinicResponse> {
  return withClinicTx(ctx, async (tx) => {
    const clinic = await lockClinicForSetup(tx, ctx.clinicId);
    assertVersion(clinic.version, body.expectedVersion);
    const { expectedVersion: _v, ...patch } = body;
    const next = definedFields(patch);
    const before = {
      name: clinic.name,
      address: clinic.address,
      city: clinic.city,
      primaryPhoneE164: clinic.primaryPhone,
      email: clinic.email,
    };
    const after = { ...before, ...next };
    if (hasChanges(before, after)) {
      await repo.updateClinicProfile(tx, ctx.clinicId, {
        name: after.name,
        address: after.address,
        city: after.city,
        primaryPhone: after.primaryPhoneE164,
        email: after.email,
      });
      await recordAudit(tx, ctx, {
        action: "clinic.profile_updated",
        entityType: "clinic",
        entityId: ctx.clinicId,
        before,
        after,
      });
      await refreshSetupStatus(tx, ctx);
    }
    return loadClinicResponse(tx, ctx.clinicId);
  });
}

export function updateClinicSettings(
  ctx: ClinicCtx,
  body: UpdateClinicSettingsRequest,
): Promise<ClinicResponse> {
  return withClinicTx(ctx, async (tx) => {
    await lockClinicForSetup(tx, ctx.clinicId);
    const settings = await lockedSettings(tx, ctx.clinicId);
    assertVersion(settings.version, body.expectedVersion);
    const { expectedVersion: _v, ...patch } = body;
    const before = {
      receptionPhoneE164: settings.receptionPhoneE164,
      whatsappNumberE164: settings.whatsappNumberE164,
      locationUrl: settings.locationUrl,
      defaultReminderChannel: settings.defaultReminderChannel,
    };
    const after = { ...before, ...definedFields(patch) };
    if (hasChanges(before, after)) {
      await repo.updateSettings(tx, ctx.clinicId, actorOf(ctx), after);
      await recordAudit(tx, ctx, {
        action: "clinic.settings_updated",
        entityType: "clinic",
        entityId: ctx.clinicId,
        before,
        after,
      });
    }
    return loadClinicResponse(tx, ctx.clinicId);
  });
}

export function getHours(ctx: ClinicCtx): Promise<ClinicHoursResponse> {
  return withClinicTx(ctx, async (tx) => {
    const { settings } = await readClinic(tx, ctx.clinicId);
    return toHoursResponse(await repo.selectActiveHours(tx, ctx.clinicId), settings.hoursVersion);
  });
}

/**
 * Replaces the whole week. The old rows are retired, not deleted, so the hours that applied on a
 * given date stay known. Lock order: clinic, then settings (BE-TX-3).
 */
export function updateHours(
  ctx: ClinicCtx,
  body: UpdateClinicHoursRequest,
): Promise<ClinicHoursResponse> {
  return withClinicTx(ctx, async (tx) => {
    await lockClinicForSetup(tx, ctx.clinicId);
    const settings = await lockedSettings(tx, ctx.clinicId);
    assertVersion(settings.hoursVersion, body.expectedVersion);
    const actor = actorOf(ctx);
    const previous = await repo.selectActiveHours(tx, ctx.clinicId);
    await repo.retireActiveHours(tx, ctx.clinicId);
    await repo.insertHours(
      tx,
      body.weekly.map((b: ClinicHoursBlock) => ({
        id: newId(),
        clinicId: ctx.clinicId,
        weekday: b.weekday,
        opensAt: b.opensAt,
        closesAt: b.closesAt,
        createdBy: actor,
      })),
    );
    await repo.bumpHoursVersion(tx, ctx.clinicId, actor);
    await recordAudit(tx, ctx, {
      action: "clinic.hours_updated",
      entityType: "clinic",
      entityId: ctx.clinicId,
      before: { weekly: toHoursResponse(previous, 0).weekly },
      after: { weekly: body.weekly },
    });
    await refreshSetupStatus(tx, ctx);
    return toHoursResponse(
      await repo.selectActiveHours(tx, ctx.clinicId),
      settings.hoursVersion + 1,
    );
  });
}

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
      if (body.date < (await clinicDateOf(tx, ctx.clinicId))) {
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
          throw new AppError("validation_failed", { detail: "The id is already in use" });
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
    return toException(row);
  });
}

export function getSetup(ctx: ClinicCtx): Promise<SetupResponse> {
  return withClinicTx(ctx, async (tx) => {
    const { clinic } = await readClinic(tx, ctx.clinicId);
    const checklist = setupChecklist(await loadSetupFacts(tx, ctx.clinicId));
    return { status: clinic.setupStatus, ...checklist };
  });
}

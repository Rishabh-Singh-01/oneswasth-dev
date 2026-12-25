import {
  type DoctorDateException,
  type DoctorScheduleBlock,
  type DoctorSummary,
  type Role,
  sortRoles,
} from "@oneswasth/shared";
import { toTimeOfDay } from "../../lib/clinic-date";
import type { ExceptionRow } from "./staff.exceptions.repo";
import type * as repo from "./staff.repo";

type DoctorRow = NonNullable<Awaited<ReturnType<typeof repo.selectDoctor>>>;

export const toSummary = (d: DoctorRow, roles: Role[]): DoctorSummary => ({
  id: d.id,
  fullName: d.fullName,
  roles: sortRoles(roles),
  status: d.status,
  ...(d.specialization ? { specialization: d.specialization } : {}),
  ...(d.room ? { room: d.room } : {}),
  slotMinutes: d.slotMinutes,
  weeklyBlockCount: d.weeklyBlockCount,
});

export const toBlock = (b: DoctorScheduleBlock): DoctorScheduleBlock => ({
  weekday: b.weekday,
  startsAt: toTimeOfDay(b.startsAt),
  endsAt: toTimeOfDay(b.endsAt),
});

export const toException = (e: ExceptionRow): DoctorDateException => ({
  id: e.id,
  date: e.date,
  kind: e.kind,
  ...(e.startsAt ? { startsAt: toTimeOfDay(e.startsAt) } : {}),
  ...(e.endsAt ? { endsAt: toTimeOfDay(e.endsAt) } : {}),
  ...(e.note ? { note: e.note } : {}),
});

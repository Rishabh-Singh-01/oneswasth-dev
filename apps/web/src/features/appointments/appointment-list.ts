import {
  type Appointment,
  type AppointmentStatus,
  canCancelAppointment,
  canRestoreAppointment,
} from "@oneswasth/shared";
import { z } from "zod";

/** The tabs of one day, and the one that looks at every day. */
export const AppointmentTab = z.enum(["scheduled", "arrived", "completed", "closed", "attention"]);
export type AppointmentTab = z.infer<typeof AppointmentTab>;
export type DayTab = Exclude<AppointmentTab, "attention">;

const STATUSES: Record<DayTab, readonly AppointmentStatus[]> = {
  scheduled: ["scheduled"],
  arrived: ["arrived"],
  completed: ["completed"],
  closed: ["cancelled", "no_show"],
};
export const DAY_TABS = ["scheduled", "arrived", "completed", "closed"] as const;

export const inTab = (items: readonly Appointment[], tab: DayTab): Appointment[] =>
  items.filter((a) => STATUSES[tab].includes(a.status));

/** Whether reception can take back what happened to it, today being `today`. */
export const isRestorable = (a: Appointment, today: string): boolean =>
  canRestoreAppointment({
    status: a.status,
    visitStatus: a.visit?.status,
    cancelledFrom: a.cancelledFrom,
    clinicDate: a.clinicDate,
    today,
  });

/** Why someone has to decide about it: its flag, or that nobody did on its day. */
export const attentionOf = ({ status, clinicDate, attentionReason }: Appointment, today: string) =>
  status === "scheduled" && clinicDate < today ? ("overdue" as const) : attentionReason;

type MenuAction = "noShow" | "restore" | "cancel";

/** The actions behind the row's menu. `now` is the server's time in ms. */
export function menuOf(a: Appointment, { today, now }: { today: string; now: number }) {
  const actions: MenuAction[] = [];
  // Before its time nobody can know yet.
  if (a.status === "scheduled" && Date.parse(a.startsAt) <= now) {
    actions.push("noShow");
  }
  if (isRestorable(a, today)) {
    actions.push("restore");
  }
  if (canCancelAppointment({ status: a.status, visitStatus: a.visit?.status })) {
    actions.push("cancel");
  }
  return actions;
}

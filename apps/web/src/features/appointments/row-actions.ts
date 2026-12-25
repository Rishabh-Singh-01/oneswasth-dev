import type { Appointment } from "@oneswasth/shared";
import type { ReactNode } from "react";
import type { AppointmentActions } from "./use-appointment-actions";

type OpenAppointmentDialog = (
  kind: "reschedule" | "cancel" | "rebook",
  appointment: Appointment,
) => void;

export type RowActionsProps = {
  appointment: Appointment;
  /** Today at the clinic. */
  today: string;
  /** The server's time in ms. */
  now: number;
  actions: AppointmentActions;
  /** Confirm arrival: the page first asks about a visit left open on an earlier day. */
  onArrive: (appointment: Appointment) => void;
  open: OpenAppointmentDialog;
  /** The queue's own button, for a patient who arrived today. */
  addToQueue: (appointment: Appointment) => ReactNode;
  /** The place of a waiting visit in its queue, from 1; 0 when that is not known. */
  queuePlace: (visitId: string) => number;
};

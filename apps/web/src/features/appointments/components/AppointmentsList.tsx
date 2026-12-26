import type { Appointment } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import type { RowActionsProps } from "../row-actions";
import type { BookableDoctor } from "../use-slot-choice";
import { AppointmentDialog } from "./AppointmentDialog";
import { AppointmentsTable } from "./AppointmentsTable";
import { RowActions } from "./RowActions";

/** What the page gives to every list of appointments. */
export type ListContext = Omit<RowActionsProps, "appointment" | "now" | "open"> & {
  doctors: readonly BookableDoctor[];
  onRebook: (appointment: Appointment) => void;
};

type Picked = { kind: "reschedule" | "cancel"; appointment: Appointment };

/** Reception's list: a table with what can be done on each appointment. */
export function AppointmentsList({
  appointments,
  now,
  withDate = false,
  empty,
  context,
}: {
  appointments: readonly Appointment[];
  /** The server's time in ms. */
  now: number;
  withDate?: boolean;
  /** Shown when there are none. */
  empty: ReactNode;
  context: ListContext;
}) {
  const { doctors, onRebook, ...row } = context;
  const [picked, setPicked] = useState<Picked | null>(null);
  const current = appointments.find((a) => a.id === picked?.appointment.id);
  return (
    <>
      {appointments.length === 0 ? (
        empty
      ) : (
        <AppointmentsTable appointments={appointments} today={row.today} withDate={withDate}>
          {(appointment) => (
            <RowActions
              {...row}
              appointment={appointment}
              now={now}
              open={(kind, a) =>
                kind === "rebook" ? onRebook(a) : setPicked({ kind, appointment: a })
              }
            />
          )}
        </AppointmentsTable>
      )}
      {picked ? (
        <AppointmentDialog
          kind={picked.kind}
          appointment={current ?? picked.appointment}
          doctors={doctors}
          today={row.today}
          actions={row.actions}
          onClose={() => setPicked(null)}
        />
      ) : null}
    </>
  );
}

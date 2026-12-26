import type { Appointment, AppointmentDayResponse, QueueVisit } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { DayNav } from "../../components/DayNav";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { Button } from "../../components/ui/button";
import {
  type AppointmentFilters,
  AppointmentTabs,
  ArrivedNotice,
  AttentionAppointments,
  type BookingStart,
  DayAppointments,
  DoctorFilter,
  useAppointmentActions,
  useAppointmentDay,
  useAppointmentFilters,
} from "../../features/appointments";
import {
  AddToQueueButton,
  ClosedDayAlert,
  queuePlaceOf,
  StaleBanner,
  useBoard,
  visitsOfPatient,
} from "../../features/queue";
import { useOffline } from "../../lib/realtime";
import { ArrivalDialog } from "./ArrivalDialog";
import { Booking, BookingForNew } from "./Booking";

type Doctor = { doctorId: string; fullName: string };
const addToQueue = ({ patient }: Appointment) => (
  <AddToQueueButton patient={patient} size="xs" main />
);

/** The doctors to filter by: those of today's queues, and whoever has appointments on the day. */
function doctorsOf(doctors: readonly Doctor[], items: readonly Appointment[]): Doctor[] {
  const names = new Map(doctors.map((d) => [d.doctorId, d.fullName]));
  for (const { doctorId, doctorName } of items) {
    names.set(doctorId, doctorName);
  }
  return [...names].map(([doctorId, fullName]) => ({ doctorId, fullName }));
}

/** The lists and dialogs, once the day is loaded. */
function Appointments({
  data,
  receivedAt,
  filters,
  board,
  booking,
  onBook,
}: {
  data: AppointmentDayResponse;
  receivedAt: number;
  filters: AppointmentFilters;
  board: ReturnType<typeof useBoard>;
  booking: BookingStart | null;
  onBook: (start: BookingStart | null) => void;
}) {
  const today = data.clinicDate;
  const { tab, doctorId, bookFor } = filters;
  const actions = useAppointmentActions(today);
  const [arriving, setArriving] = useState<{ appointment: Appointment; earlier: QueueVisit }>();
  const [arrivedId, setArrivedId] = useState("");
  const doctors = (board.data?.doctors ?? []).filter((d) => d.isActive);
  const onArrive = (appointment: Appointment) => {
    setArrivedId(appointment.id);
    const earlier = board.data && visitsOfPatient(board.data, appointment.patient.id).earlier;
    if (earlier) {
      setArriving({ appointment, earlier });
    } else {
      actions.arrive(appointment);
    }
  };
  const context = {
    today,
    doctors,
    actions,
    onArrive,
    addToQueue,
    queuePlace: (visitId: string) => queuePlaceOf(board.data, visitId),
    onRebook: (a: Appointment) =>
      onBook({ patient: a.patient, doctorId: a.doctorId, date: today, reason: a.reason }),
  };
  const bookingProps = {
    start: booking ?? { doctorId, date: data.date },
    doctors,
    today,
    onClose: () => {
      onBook(null);
      filters.set({ book: undefined });
    },
  };
  const { closure } = board.data ?? {};
  return (
    <>
      {closure && data.date === today ? <ClosedDayAlert closure={closure} canReopen /> : null}
      <ArrivedNotice
        appointment={data.items.find((a) => a.id === arrivedId)}
        addToQueue={({ patient }) => <AddToQueueButton patient={patient} />}
      />
      {tab === "attention" ? (
        <AttentionAppointments
          serverTime={data.serverTime}
          receivedAt={receivedAt}
          context={context}
        />
      ) : (
        <DayAppointments
          data={data}
          receivedAt={receivedAt}
          tab={tab}
          doctorId={doctorId}
          attentionHref={filters.href({ tab: "attention" })}
          context={context}
        />
      )}
      {arriving ? (
        <ArrivalDialog
          {...arriving}
          onArrived={actions.arrived}
          onClose={() => setArriving(undefined)}
        />
      ) : null}
      {booking ? <Booking {...bookingProps} /> : null}
      {bookFor && !(booking || board.isPending) ? (
        <BookingForNew key={bookFor} patientId={bookFor} {...bookingProps} />
      ) : null}
    </>
  );
}

/** Reception's appointments: one day by status, and what needs a decision on any day. */
export function AppointmentsPage() {
  const { t } = useTranslation("appointments");
  const filters = useAppointmentFilters();
  const day = useAppointmentDay(filters.date);
  const board = useBoard();
  const offline = useOffline();
  const [booking, setBooking] = useState<BookingStart | null>(null);
  const { data } = day;
  const isDay = filters.tab !== "attention";
  const controls = (d: AppointmentDayResponse): ReactNode => (
    <>
      {isDay ? (
        <>
          <DoctorFilter
            doctors={doctorsOf(board.data?.doctors ?? [], d.items)}
            value={filters.doctorId}
            onChange={(doctorId) => filters.set({ doctor: doctorId })}
          />
          <span aria-hidden="true" className="h-5 w-px bg-outline-variant max-sm:hidden" />
        </>
      ) : null}
      <Button
        size="sm"
        leadingIcon="event_available"
        disabled={offline || board.isPending}
        onClick={() => setBooking({ doctorId: filters.doctorId, date: d.date })}
      >
        {t("book.button")}
      </Button>
    </>
  );
  const ofDoctor = data?.items.filter((a) => !filters.doctorId || a.doctorId === filters.doctorId);
  return (
    <>
      <CommandBar
        title={t("title")}
        status={
          data && isDay ? (
            <DayNav
              date={data.date}
              today={data.clinicDate}
              onChange={(next) =>
                filters.set({ date: next === data.clinicDate ? undefined : next })
              }
            />
          ) : undefined
        }
        meta={data ? t("meta") : undefined}
        actions={data ? controls(data) : undefined}
        tabs={
          data && ofDoctor ? (
            <AppointmentTabs
              items={ofDoctor}
              attentionCount={data.attentionCount}
              filters={filters}
            />
          ) : undefined
        }
      />
      <PageBody>
        <QueryState query={day} keepData>
          {(loaded) => (
            <>
              <StaleBanner query={day} body={t("stale")} />
              <Appointments
                data={loaded}
                receivedAt={day.dataUpdatedAt}
                filters={filters}
                board={board}
                booking={booking}
                onBook={setBooking}
              />
            </>
          )}
        </QueryState>
      </PageBody>
    </>
  );
}

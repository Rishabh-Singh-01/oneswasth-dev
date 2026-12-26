import { BookingDialog, type BookingStart } from "../../features/appointments";
import { PatientPicker, RegisterPatientLink, usePatient } from "../../features/patients";

type BookingProps = {
  start: BookingStart;
  doctors: readonly { doctorId: string; fullName: string }[];
  today: string;
  onClose: () => void;
};

/** The booking dialog with the patient search, and the way to register someone new and return. */
export function Booking({ start, ...props }: BookingProps) {
  const back = new URLSearchParams({ for: "appointment", date: start.date });
  if (start.doctorId) {
    back.set("doctor", start.doctorId);
  }
  return (
    <BookingDialog
      {...props}
      start={start}
      findPatient={({ onPick, error }) => (
        <PatientPicker
          onPick={onPick}
          error={error}
          register={(typed) => <RegisterPatientLink typed={typed} search={back.toString()} />}
        />
      )}
    />
  );
}

/** Coming back from the registration: the booking opens with the new patient. */
export function BookingForNew({ patientId, ...props }: BookingProps & { patientId: string }) {
  const patient = usePatient(patientId);
  if (patient.isPending) {
    return null;
  }
  // If the patient cannot be read, the dialog still opens, with the search.
  const { data } = patient;
  const found = data ? { id: data.id, fullName: data.fullName } : undefined;
  return <Booking {...props} start={{ ...props.start, patient: found }} />;
}

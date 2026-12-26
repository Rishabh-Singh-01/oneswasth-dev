import { useHasRole } from "../auth";
import { useBoard, useMyQueue } from "./api";

/**
 * Today at the clinic and whom work can be given to: reception sees the active doctors, a doctor
 * only themself. Undefined while it loads.
 */
export function useDoctorChoices() {
  const isReception = useHasRole("receptionist");
  const board = useBoard({ enabled: isReception }).data;
  const mine = useMyQueue({ enabled: !isReception }).data;
  if (isReception) {
    return board && { today: board.clinicDate, doctors: board.doctors.filter((d) => d.isActive) };
  }
  return (
    mine && {
      today: mine.clinicDate,
      doctors: [mine.queue],
      ownDoctorId: mine.queue.doctorId,
    }
  );
}

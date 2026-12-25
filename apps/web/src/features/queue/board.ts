import {
  blocksAssignment,
  type DoctorQueue,
  type QueueBoard,
  type QueueVisit,
} from "@oneswasth/shared";

/** The board with two waiting neighbours in each other's place. */
export function withMove(board: QueueBoard, visitId: string, neighbourId: string): QueueBoard {
  const swap = (waiting: QueueVisit[]) => {
    const a = waiting.find((v) => v.id === visitId);
    const b = waiting.find((v) => v.id === neighbourId);
    if (!(a && b)) {
      return waiting;
    }
    return waiting.map((v) => {
      if (v === a) {
        return b;
      }
      return v === b ? a : v;
    });
  };
  return { ...board, doctors: board.doctors.map((d) => ({ ...d, waiting: swap(d.waiting) })) };
}

/** Whether a new patient may be given to this doctor. */
export const takesPatients = (d: DoctorQueue): boolean =>
  d.isActive && !blocksAssignment(d.availability.status);

/** Where one patient stands. Someone who only arrived on an earlier day has no open visit. */
export function visitsOfPatient(board: QueueBoard, patientId: string) {
  const own = (v: QueueVisit) => v.patient.id === patientId;
  return {
    arrived: board.arrived.find(own),
    inQueue: board.doctors
      .flatMap((d) => [...(d.consulting ? [d.consulting] : []), ...d.waiting])
      .find(own),
    /** From an earlier day, and in the way of a new visit until someone says how it ended. */
    earlier: board.earlier.find((v) => own(v) && v.status !== "registered"),
  };
}

export const waitingCount = (board: QueueBoard): number =>
  board.doctors.reduce((n, d) => n + d.waiting.length, 0);

/** Whole minutes from `since` to `now` (ms), never negative. */
export const minutesSince = (since: string, now: number): number =>
  Math.max(0, Math.floor((now - Date.parse(since)) / 60_000));

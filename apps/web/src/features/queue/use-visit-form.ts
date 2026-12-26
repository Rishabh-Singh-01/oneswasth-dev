import {
  type ExpectedAppointment,
  type FollowUp,
  newId,
  type QueueBoard,
  type QueueVisit,
} from "@oneswasth/shared";
import { useState } from "react";
import { whenSaved } from "../../lib/when-saved";
import { useAddToQueue, useCreateVisit } from "./api";
import { takesPatients, visitsOfPatient } from "./board";
import { useFollowUpAnswers } from "./use-follow-up-answers";
import { type Ending, onlyDoctorId, toCreateVisit, type VisitDraft } from "./visit-draft";

/** The doctor to choose with an appointment: its own, if they take patients now. */
const doctorOf = (board: QueueBoard, appointment: ExpectedAppointment | undefined): string =>
  board.doctors.find((d) => d.doctorId === appointment?.doctorId && takesPatients(d))?.doctorId ??
  "";

/** Adding one patient to today: what was chosen, what is missing, and the request. */
export function useVisitForm(
  board: QueueBoard,
  patientId: string,
  /** Theirs that are active; none when they could not be read. */
  followUps: readonly FollowUp[],
  onDone: (visit: QueueVisit) => void,
) {
  // One id per opening of the dialog, so a retry does not add the patient twice.
  const [id] = useState(newId);
  const { arrived, inQueue, earlier } = visitsOfPatient(board, patientId);
  // Someone who has arrived already has their visit: too late to ask what it is for.
  const expected = arrived ? [] : board.expected.filter((a) => a.patientId === patientId);
  const [cameFor, setCameFor] = useState(expected[0]?.id ?? "");
  const [draft, setDraft] = useState<VisitDraft>({
    mode: "queue",
    doctorId: arrived?.doctorId ?? (doctorOf(board, expected[0]) || onlyDoctorId(board)),
    reason: "",
  });
  const [ending, setEnding] = useState<Ending | "">("");
  const [tried, setTried] = useState(false);
  const create = useCreateVisit();
  const add = useAddToQueue();
  const isPending = create.isPending || add.isPending;
  const appointment = expected.find((a) => a.id === cameFor);
  const { question, answer } = useFollowUpAnswers(followUps, appointment?.id);

  const submit = () => {
    const { mode, doctorId } = draft;
    setTried(true);
    if ((mode === "queue" && !doctorId) || (earlier && !ending)) {
      return;
    }
    if (arrived) {
      const body = { expectedVersion: arrived.version, doctorId, ...answer };
      whenSaved(add.mutateAsync({ visitId: arrived.id, body }), onDone);
      return;
    }
    const body = toCreateVisit(
      draft,
      { id, patientId },
      {
        ...(earlier && ending
          ? {
              resolveEarlier: { visitId: earlier.id, expectedVersion: earlier.version, to: ending },
            }
          : {}),
        ...(appointment
          ? { appointment: { id: appointment.id, expectedVersion: appointment.version } }
          : {}),
        ...answer,
      },
    );
    whenSaved(create.mutateAsync(body), onDone);
  };
  return {
    arrived,
    earlier,
    expected,
    /** Not once it is sent: the board can already show the visit this form has just created. */
    inQueue: isPending || create.isSuccess || add.isSuccess ? undefined : inQueue,
    draft,
    change: (change: Partial<VisitDraft>) => setDraft((d) => ({ ...d, ...change })),
    cameFor,
    choose: (appointment: ExpectedAppointment | undefined) => {
      setCameFor(appointment?.id ?? "");
      if (appointment) {
        setDraft((d) => ({ ...d, doctorId: doctorOf(board, appointment) || d.doctorId }));
      }
    },
    followUpQuestion: question,
    ending,
    setEnding,
    tried,
    action: { isPending, error: create.error ?? add.error },
    submit,
  };
}

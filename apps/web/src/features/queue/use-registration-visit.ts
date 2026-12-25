import { newId, type QueueVisit } from "@oneswasth/shared";
import { useState } from "react";
import { whenSaved } from "../../lib/when-saved";
import { useBoard, useCreateVisit } from "./api";
import { takesPatients } from "./board";
import { onlyDoctorId, toCreateVisit, type VisitDraft } from "./visit-draft";

type Registered = { id: string; fullName: string };
const EMPTY: Partial<VisitDraft> = {};

/**
 * Today's visit of someone who is being registered. It is a second request, after the patient is
 * saved: if it fails, only the visit is tried again, with the same id.
 */
export function useRegistrationVisit({
  suggest = true,
}: {
  /** Off when the patient is registered for something else than a visit today. */
  suggest?: boolean;
} = {}) {
  const board = useBoard().data;
  const [changes, setChanges] = useState(EMPTY);
  const [id, setId] = useState(newId);
  const [patient, setPatient] = useState<Registered>();
  const [added, setAdded] = useState<QueueVisit>();
  const [tried, setTried] = useState(false);
  const create = useCreateVisit();
  const isOpen = Boolean(board && !board.closure);
  // The queue is the default only when it can work: someone takes patients.
  const usual = suggest && board?.doctors.some(takesPatients) ? "queue" : "none";
  const draft: VisitDraft = {
    doctorId: changes.doctorId ?? onlyDoctorId(board),
    reason: changes.reason ?? "",
    mode: isOpen ? (changes.mode ?? usual) : "none",
  };
  const send = (forPatient: string) =>
    // The error is shown from `create.error`.
    whenSaved(create.mutateAsync(toCreateVisit(draft, { id, patientId: forPatient })));
  return {
    board,
    draft,
    tried,
    change: (change: Partial<VisitDraft>) => setChanges((c) => ({ ...c, ...change })),
    /** False, and the section says why, while a doctor is missing. */
    validate: (): boolean => {
      setTried(true);
      return draft.mode !== "queue" || draft.doctorId !== "";
    },
    /** The patient is saved: now the visit, if one is wanted. */
    onRegistered: (registered: Registered) => {
      setPatient(registered);
      if (draft.mode !== "none") {
        send(registered.id);
      }
    },
    retry: () => patient && send(patient.id),
    /** Added another way after all, from the Add to queue dialog. */
    onAdded: setAdded,
    patient,
    saving: create.isPending,
    error: added ? null : create.error,
    visit: added ?? create.data,
    /** For the next patient: a new visit, the same choice of doctor. */
    reset: () => {
      setChanges(({ mode, doctorId }) => ({
        ...(mode ? { mode } : {}),
        ...(doctorId ? { doctorId } : {}),
      }));
      setId(newId());
      setPatient(undefined);
      setAdded(undefined);
      setTried(false);
      create.reset();
    },
  };
}
export type RegistrationVisit = ReturnType<typeof useRegistrationVisit>;

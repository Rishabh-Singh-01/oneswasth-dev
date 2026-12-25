import type { QueueVisit } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { VisitStatusBadge } from "../../../components/VisitStatusBadge";
import { useLiveStatus } from "../../../lib/realtime";
import { useBoard } from "../api";
import { visitsOfPatient } from "../board";
import { AddToQueueDialog, type VisitFor } from "./AddToQueueDialog";

/** Opens the Add to queue dialog for a patient; someone already in a queue shows where they are. */
export function AddToQueueButton({
  patient,
  usePatient = false,
  size = "sm",
  secondary = false,
  showStatus = true,
  onAdded,
}: {
  patient: VisitFor;
  /** Says "Use this patient": the person was looking for who to add. */
  usePatient?: boolean;
  size?: "xs" | "sm";
  /** The page has another main action. */
  secondary?: boolean;
  /** Off where the page already says that the patient is in a queue. */
  showStatus?: boolean;
  onAdded?: (visit: QueueVisit) => void;
}) {
  const { t } = useTranslation("queue");
  const [open, setOpen] = useState(false);
  const offline = useLiveStatus() === "offline";
  const board = useBoard().data;
  const inQueue = board ? visitsOfPatient(board, patient.id).inQueue : undefined;
  if (inQueue && !open) {
    return showStatus ? <VisitStatusBadge status={inQueue.status} /> : null;
  }
  const strong = usePatient || secondary ? "secondary" : "primary";
  const label = t(usePatient ? "add.usePatient" : "add.submit");
  return (
    <>
      <Button
        variant={size === "xs" ? "tonal" : strong}
        size={size}
        disabled={offline}
        aria-label={`${label}: ${patient.fullName}`}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      {open ? (
        <AddToQueueDialog patient={patient} onClose={() => setOpen(false)} onAdded={onAdded} />
      ) : null}
    </>
  );
}

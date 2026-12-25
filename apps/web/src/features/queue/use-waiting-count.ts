import type { Role } from "@oneswasth/shared";
import { useBoard, useMyQueue } from "./api";
import { waitingCount } from "./board";

/** How many people wait: at the whole clinic for reception, in their own queue for a doctor. */
export function useWaitingCount(roles: readonly Role[], enabled: boolean): number | undefined {
  const reception = roles.includes("receptionist");
  const board = useBoard({ enabled: enabled && reception }).data;
  const mine = useMyQueue({ enabled: enabled && !reception && roles.includes("doctor") }).data;
  return board ? waitingCount(board) : mine?.queue.waiting.length;
}

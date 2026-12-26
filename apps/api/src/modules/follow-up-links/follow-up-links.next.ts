import { dueStateOf, type NextFollowUp } from "@oneswasth/shared";
import type { Tx } from "../../db/with-clinic-tx";
import * as repo from "./follow-up-links.repo";

const byOwner = (rows: repo.NextRow[], today: string): Map<string, NextFollowUp> =>
  new Map(
    rows.flatMap(({ ownerId, id, dueDate }) =>
      ownerId ? [[ownerId, { id, dueDate, dueState: dueStateOf(dueDate, today) }]] : [],
    ),
  );

/** The active follow-up of each patient that is due first, by patient id. */
export const nextFollowUpsOf = async (
  tx: Tx,
  clinicId: string,
  patientIds: string[],
  today: string,
): Promise<Map<string, NextFollowUp>> =>
  patientIds.length === 0
    ? new Map()
    : byOwner(await repo.selectNextOfPatients(tx, clinicId, patientIds), today);

/** The same for the visits they were created in, by visit id. */
export const nextFollowUpsFrom = async (
  tx: Tx,
  clinicId: string,
  visitIds: string[],
  today: string,
): Promise<Map<string, NextFollowUp>> =>
  visitIds.length === 0
    ? new Map()
    : byOwner(await repo.selectNextOfVisits(tx, clinicId, visitIds), today);

/** Kept when a doctor is deactivated, so the owner is told how many there are. */
export const countActiveFollowUps = repo.countActiveOfDoctor;

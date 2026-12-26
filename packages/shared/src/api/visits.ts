import { z } from "zod";
import { Instant, text } from "../contract";
import { ClinicDate } from "../domain/schedule";
import { VisitStatus, VisitType } from "../domain/visit";
import { CONSULTATION_NOTE_MAX } from "../limits";
import { CursorQuery, cursorPage } from "../pagination";
import { DocumentCounts } from "./documents";
import { NextFollowUp } from "./follow-ups";
import { QueueVisit } from "./queue";

/** One entry of a visit's notes. Entries are never changed: a correction is a new entry. */
export const ConsultationNote = z.object({
  id: z.uuid(),
  /** 1 is the original; later ones are amendments. */
  entryNumber: z.number().int().min(1),
  /** The doctor who wrote it. */
  doctorName: z.string(),
  body: z.string(),
  createdAt: Instant,
});
export type ConsultationNote = z.infer<typeof ConsultationNote>;

/** Health data: the text is never in audit rows, logs or live updates. */
export const AddNoteRequest = z.strictObject({ id: z.uuid(), body: text(CONSULTATION_NOTE_MAX) });
export type AddNoteRequest = z.infer<typeof AddNoteRequest>;

/** Everything the visit screen shows, for reception and doctors. */
export const VisitDetail = QueueVisit.extend({
  cancelReason: z.string().optional(),
  /** In the order they were written. */
  notes: z.array(ConsultationNote),
  /** The caller is this visit's doctor and the visit's status takes notes. */
  canAddNote: z.boolean(),
  /** The server's clock, so times do not depend on the device's. */
  serverTime: Instant,
});
export type VisitDetail = z.infer<typeof VisitDetail>;

/** How much of the original note a history row carries. */
export const NOTE_PREVIEW_CHARS = 160;

/** One visit in a patient's history. */
export const PatientVisit = z.object({
  id: z.uuid(),
  visitNumber: z.number().int(),
  type: VisitType,
  status: VisitStatus,
  clinicDate: ClinicDate,
  registeredAt: Instant,
  /** Tells a doctor's own visits apart: two doctors may share a name. */
  doctorId: z.uuid().optional(),
  doctorName: z.string().optional(),
  doctorSpecialization: z.string().optional(),
  noteCount: z.number().int().min(0),
  documents: DocumentCounts,
  /** The active follow-up created in it that is due first. */
  followUp: NextFollowUp.optional(),
  /** Sent to doctors only: reception reads it in the opened visit. */
  reason: z.string().optional(),
  /** The first `NOTE_PREVIEW_CHARS` of the original note. Sent to doctors only. */
  notePreview: z.string().optional(),
});
export type PatientVisit = z.infer<typeof PatientVisit>;

export const PatientVisitListQuery = CursorQuery.extend({ status: VisitStatus.optional() });
export type PatientVisitListQuery = z.infer<typeof PatientVisitListQuery>;

/** Newest first. `clinicDate` is today at the clinic. */
export const PatientVisitListResponse = cursorPage(PatientVisit).extend({ clinicDate: ClinicDate });
export type PatientVisitListResponse = z.infer<typeof PatientVisitListResponse>;

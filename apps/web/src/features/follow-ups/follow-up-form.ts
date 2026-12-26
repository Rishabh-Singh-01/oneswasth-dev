import {
  addDays,
  FOLLOW_UP_HORIZON_DAYS,
  type FollowUp,
  type ReminderChannel,
  type UpdateFollowUpRequest,
} from "@oneswasth/shared";

export type DoctorChoice = { doctorId: string; fullName: string };

/** What the page knows and the form needs. */
export type FollowUpOptions = {
  /** Today at the clinic. */
  today: string;
  /** Whom it can be assigned to. A doctor only sees themself here. */
  doctors: readonly DoctorChoice[];
  /** Set for a doctor. */
  ownDoctorId?: string | undefined;
  /** The clinic's default. */
  channel: ReminderChannel;
};

/** Undefined while something is still loading. */
export const followUpOptions = (
  people: Omit<FollowUpOptions, "channel"> | undefined,
  channel: ReminderChannel | undefined,
): FollowUpOptions | undefined => (people && channel ? { ...people, channel } : undefined);

export type FollowUpDraft = {
  dueDate: string;
  reminderChannel: ReminderChannel;
  /** Empty: nobody yet. */
  assignedDoctorId: string;
  instructions: string;
};

export const draftOf = (f: FollowUp): FollowUpDraft => ({
  dueDate: f.dueDate,
  reminderChannel: f.reminderChannel,
  assignedDoctorId: f.assignedDoctorId ?? "",
  instructions: f.instructions ?? "",
});

export const lastDueDate = (today: string): string => addDays(today, FOLLOW_UP_HORIZON_DAYS);

/** From today to two years ahead. A date that was there before may stay. */
export const isDueDateValid = (dueDate: string, today: string, before?: string): boolean =>
  (dueDate !== "" && dueDate === before) || (dueDate >= today && dueDate <= lastDueDate(today));

/** Only what the person changed since the form opened, so a colleague's change is not undone. */
export function changesOf(
  before: FollowUpDraft,
  now: FollowUpDraft,
): Omit<UpdateFollowUpRequest, "expectedVersion"> {
  const instructions = now.instructions.trim();
  return {
    ...(now.dueDate === before.dueDate ? {} : { dueDate: now.dueDate }),
    ...(now.reminderChannel === before.reminderChannel
      ? {}
      : { reminderChannel: now.reminderChannel }),
    ...(now.assignedDoctorId === before.assignedDoctorId
      ? {}
      : { assignedDoctorId: now.assignedDoctorId || null }),
    ...(instructions === before.instructions ? {} : { instructions: instructions || null }),
  };
}

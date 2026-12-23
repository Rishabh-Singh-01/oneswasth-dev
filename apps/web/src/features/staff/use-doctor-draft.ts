import {
  type ClinicHoursBlock,
  type DoctorDetail,
  UpdateDoctorRequest,
  UpdateDoctorScheduleRequest,
} from "@oneswasth/shared";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { changedFields, requestResolver, useClearOnEdit } from "../../lib/form";
import { isOutside, isValidRange, type WeekBlock } from "../../lib/timeline";
import { useUpdateDoctor, useUpdateSchedule } from "./api";

export type ProfileValues = Record<
  "specialization" | "registrationNumber" | "room" | "slotMinutes",
  string
>;

const valuesOf = (d: DoctorDetail): ProfileValues => ({
  specialization: d.specialization ?? "",
  registrationNumber: d.registrationNumber ?? "",
  room: d.room ?? "",
  slotMinutes: String(d.slotMinutes),
});

const toRequest = (d: DoctorDetail) => (v: ProfileValues) => {
  const { slotMinutes, ...texts } = v;
  const { slotMinutes: _, ...before } = valuesOf(d);
  return {
    expectedVersion: d.version,
    ...changedFields(texts, before),
    ...(Number(slotMinutes) !== d.slotMinutes ? { slotMinutes: Number(slotMinutes) } : {}),
  };
};

export const rowsOf = (d: DoctorDetail): WeekBlock[] =>
  d.blocks.map((b) => ({ weekday: b.weekday, start: b.startsAt, end: b.endsAt }));
const blocksOf = (rows: WeekBlock[]) =>
  rows.map((r) => ({ weekday: r.weekday, startsAt: r.start, endsAt: r.end }));
const same = (a: WeekBlock[], b: WeekBlock[]) => JSON.stringify(a) === JSON.stringify(b);

function useProfileDraft(doctor: DoctorDetail) {
  const save = useUpdateDoctor(doctor.id);
  const form = useForm<ProfileValues>({
    resolver: requestResolver<ProfileValues>(UpdateDoctorRequest, toRequest(doctor)),
    values: valuesOf(doctor),
  });
  useClearOnEdit(form.watch, save.reset);
  return {
    form,
    save,
    dirty: form.formState.isDirty,
    /** Unchanged needs no check (and an empty update would fail one). */
    check: async () => !form.formState.isDirty || (await form.trigger()),
    request: () => toRequest(doctor)(form.getValues()) as UpdateDoctorRequest,
    discard: () => {
      save.reset();
      form.reset();
    },
  };
}

function useScheduleDraft(doctor: DoctorDetail, hours: readonly ClinicHoursBlock[]) {
  const save = useUpdateSchedule(doctor.id);
  const saved = rowsOf(doctor);
  const [draft, setDraft] = useState({ base: saved, rows: saved });
  // The server's copy of the schedule changed (a save, or a reload): start again from it.
  const current = same(draft.base, saved) ? draft : { base: saved, rows: saved };
  const [tried, setTried] = useState(false);
  const parsed = UpdateDoctorScheduleRequest.safeParse({
    expectedVersion: doctor.version,
    blocks: blocksOf(current.rows),
  });
  const issue = parsed.success
    ? undefined
    : parsed.error.issues.find((i) => i.path[0] === "blocks");
  const dirty = !same(current.rows, saved);
  return {
    save,
    rows: current.rows,
    dirty,
    problem:
      tried && issue ? { index: Number(issue.path[1] ?? 0), message: issue.message } : undefined,
    /** Blocks worth a warning on the tab: invalid ones, and ones outside the clinic's hours. */
    flagged: current.rows.filter((r) => !isValidRange(r) || isOutside(r, hours)).length,
    outside: current.rows.filter((r) => isOutside(r, hours)).length,
    check: () => {
      setTried(true);
      return !dirty || parsed.success;
    },
    request: (expectedVersion: number): UpdateDoctorScheduleRequest => ({
      expectedVersion,
      blocks: blocksOf(current.rows),
    }),
    change: (rows: WeekBlock[]) => {
      save.reset();
      setDraft({ base: saved, rows });
    },
    discard: () => {
      save.reset();
      setTried(false);
      setDraft({ base: saved, rows: saved });
    },
  };
}

/** The profile first, then the schedule with whatever version the profile call returned. */
async function send(
  current: number,
  profile: ReturnType<typeof useProfileDraft>,
  schedule: ReturnType<typeof useScheduleDraft>,
) {
  try {
    let version = current;
    if (profile.dirty) {
      ({ version } = await profile.save.mutateAsync(profile.request()));
    }
    if (schedule.dirty) {
      await schedule.save.mutateAsync(schedule.request(version));
    }
  } catch {
    // The failed mutation holds the problem; its draft stays as it was.
  }
}

export type DoctorTab = "profile" | "schedule";

/**
 * The doctor page's two drafts behind one Save. The profile and the schedule are two endpoints that
 * share one `version`, so the schedule is sent with the version the profile call returned.
 */
export function useDoctorDraft(
  doctor: DoctorDetail,
  hours: readonly ClinicHoursBlock[],
  showTab: (tab: DoctorTab) => void,
) {
  const profile = useProfileDraft(doctor);
  const schedule = useScheduleDraft(doctor, hours);
  const [saving, setSaving] = useState(false);
  const dirty = profile.dirty || schedule.dirty;

  const save = async () => {
    if (saving || !dirty) {
      return;
    }
    const profileOk = await profile.check();
    const scheduleOk = schedule.check();
    if (!(profileOk && scheduleOk)) {
      showTab(profileOk ? "schedule" : "profile");
      return;
    }
    setSaving(true);
    await send(doctor.version, profile, schedule);
    setSaving(false);
  };

  return {
    profile,
    schedule,
    dirty,
    saving,
    saved: !dirty && (profile.save.isSuccess || schedule.save.isSuccess),
    error: profile.save.error ?? schedule.save.error,
    save,
    discard: () => {
      profile.discard();
      schedule.discard();
    },
  };
}

export type DoctorDraft = ReturnType<typeof useDoctorDraft>;

import { addDays, BOOKING_HORIZON_DAYS } from "@oneswasth/shared";
import { useState } from "react";
import { useFreeSlots } from "./api";

/** A doctor who can be booked. */
export type BookableDoctor = { doctorId: string; fullName: string };
type Slot = { doctorId: string; date: string };

/**
 * The doctor, day and time of an appointment. The time counts only while it is still free: the
 * slots are read again after every change in the clinic, and `gone` is one that was taken meanwhile.
 */
export function useSlotChoice(start: Slot, doctors: readonly BookableDoctor[], today: string) {
  const [choice, setChoice] = useState(() => ({
    // The doctor of an old appointment may have been deactivated since.
    doctorId: doctors.some((d) => d.doctorId === start.doctorId) ? start.doctorId : "",
    date: start.date < today ? today : start.date,
    startsAt: "",
  }));
  const lastDate = addDays(today, BOOKING_HORIZON_DAYS);
  const isBookable = choice.date >= today && choice.date <= lastDate;
  const slots = useFreeSlots(choice.doctorId, isBookable ? choice.date : "");
  const isFree = slots.data?.slots.includes(choice.startsAt) ?? true;
  return {
    doctorId: choice.doctorId,
    date: choice.date,
    startsAt: isFree ? choice.startsAt : "",
    gone: isFree ? "" : choice.startsAt,
    slots,
    today,
    lastDate,
    isBookable,
    /** Another doctor or day has other slots. */
    change: (change: Partial<Slot>) => setChoice((c) => ({ ...c, ...change, startsAt: "" })),
    pick: (startsAt: string) => setChoice((c) => ({ ...c, startsAt })),
  };
}
export type SlotChoice = ReturnType<typeof useSlotChoice>;

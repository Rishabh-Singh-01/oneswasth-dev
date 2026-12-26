import type { ComponentProps } from "react";
import { formatClinicDateWithDay, formatTimeOfDay } from "../../lib/format";
import type { Badge } from "../ui/badge";

/** A day off or a day with other hours, of the clinic or of a doctor. */
export type SpecialDay = {
  id: string;
  date: string;
  kindLabel: string;
  tone: ComponentProps<typeof Badge>["variant"];
  from?: string | undefined;
  to?: string | undefined;
  note?: string | undefined;
};

/** `26 Jan 2027 (Tue)`. A calendar day has no timezone, so none is asked for. */
export const dayLabel = (date: string): string => formatClinicDateWithDay(date, "UTC");

export const hoursLabel = ({ from, to }: SpecialDay): string =>
  from && to ? `${formatTimeOfDay(from)} – ${formatTimeOfDay(to)}` : "";

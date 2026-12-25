import { ClinicDate } from "@oneswasth/shared";
import { useSearchParams } from "react-router";
import { AppointmentTab } from "./appointment-list";

type Filter = "date" | "doctor" | "tab" | "book";
type Changes = Partial<Record<Filter, string | undefined>>;

function withChanges(params: URLSearchParams, changes: Changes): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const [name, value] of Object.entries(changes)) {
    if (value) {
      next.set(name, value);
    } else {
      next.delete(name);
    }
  }
  return next;
}

/** What the appointments page shows is in the URL: the day (today without one), doctor and tab. */
export function useAppointmentFilters() {
  const [params, setParams] = useSearchParams();
  return {
    date: ClinicDate.safeParse(params.get("date")).data,
    doctorId: params.get("doctor") ?? "",
    tab: AppointmentTab.safeParse(params.get("tab")).data ?? "scheduled",
    /** A patient to book for, coming back from their registration. */
    bookFor: params.get("book") ?? undefined,
    set: (changes: Changes) =>
      setParams((current) => withChanges(current, changes), { replace: true }),
    /** The query string with these changes, for a link. */
    href: (changes: Changes) => `?${withChanges(params, changes)}`,
  };
}
export type AppointmentFilters = ReturnType<typeof useAppointmentFilters>;

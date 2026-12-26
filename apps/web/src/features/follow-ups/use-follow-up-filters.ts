import { FollowUpView } from "@oneswasth/shared";
import { useSearchParams } from "react-router";

/** Which tab and doctor the page shows is in the URL. */
export function useFollowUpFilters() {
  const [params, setParams] = useSearchParams();
  const hrefOf = (view: FollowUpView) => {
    const next = new URLSearchParams(params);
    next.set("view", view);
    return `?${next}`;
  };
  return {
    view: FollowUpView.safeParse(params.get("view")).data ?? "due",
    /** Empty: everyone; `unassigned`: those nobody has taken. */
    doctorId: params.get("doctor") ?? "",
    setDoctor: (doctorId: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (doctorId) {
            next.set("doctor", doctorId);
          } else {
            next.delete("doctor");
          }
          return next;
        },
        { replace: true },
      ),
    hrefOf,
  };
}

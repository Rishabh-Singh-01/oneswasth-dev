import type { Availability, DoctorAvailability } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { useLiveStatus } from "../../lib/realtime";
import { showToast } from "../../lib/toast";
import { useSetAvailability } from "./api";
import { useRun } from "./use-run";

/** Sets a doctor's availability at once; the control keeps showing the saved value until then. */
export function useAvailabilityAction({ doctorId, status: expectedStatus }: DoctorAvailability) {
  const { t } = useTranslation("queue");
  const run = useRun();
  const change = useSetAvailability();
  const offline = useLiveStatus() === "offline";
  return {
    disabled: offline || change.isPending,
    set: (status: Availability) =>
      run(change.mutateAsync({ doctorId, status, expectedStatus }), () =>
        showToast({ message: t("toast.availability", { status: t(`availability.${status}`) }) }),
      ),
  };
}

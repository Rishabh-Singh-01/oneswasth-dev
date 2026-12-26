import type {
  CreateDateExceptionRequest,
  ReminderChannel,
  UpdateClinicHoursRequest,
  UpdateClinicRequest,
  UpdateClinicSettingsRequest,
} from "@oneswasth/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";
import { setupKeys } from "../../lib/query-keys";
import { ME_KEY } from "../auth";
import { clinicKeys } from "./query-keys";

/** The setup checklist and the clinic's setup status (`GET /v1/clinic/setup`, owner only). */
export function useSetup(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: setupKeys.status(),
    queryFn: () => unwrap(api.GET("/v1/clinic/setup")),
    ...options,
  });
}

export function useClinic() {
  return useQuery({
    queryKey: clinicKeys.detail(),
    queryFn: () => unwrap(api.GET("/v1/clinic")),
  });
}

/** The reminder a new follow-up starts with. Undefined while it loads; none when it cannot be read. */
export function useReminderChannel(): ReminderChannel | undefined {
  const clinic = useClinic();
  return clinic.isError ? "none" : clinic.data?.settings.defaultReminderChannel;
}

/** After any setup change the checklist (and the banner) must be re-read. */
function useAfterSetupChange() {
  const qc = useQueryClient();
  return (...extra: (readonly unknown[])[]) =>
    Promise.all([
      qc.invalidateQueries({ queryKey: setupKeys.all }),
      ...extra.map((queryKey) => qc.invalidateQueries({ queryKey })),
    ]);
}

export function useUpdateClinic() {
  const done = useAfterSetupChange();
  return useMutation({
    mutationFn: (body: UpdateClinicRequest) => unwrap(api.PATCH("/v1/clinic", { body })),
    // The clinic name is also in `/v1/me` (the rail).
    onSuccess: () => done(clinicKeys.detail(), ME_KEY),
  });
}

export function useUpdateSettings() {
  const done = useAfterSetupChange();
  return useMutation({
    mutationFn: (body: UpdateClinicSettingsRequest) =>
      unwrap(api.PATCH("/v1/clinic/settings", { body })),
    onSuccess: () => done(clinicKeys.detail()),
  });
}

export function useHours() {
  return useQuery({
    queryKey: clinicKeys.hours(),
    queryFn: () => unwrap(api.GET("/v1/clinic/hours")),
  });
}

export function useUpdateHours() {
  const done = useAfterSetupChange();
  return useMutation({
    mutationFn: (body: UpdateClinicHoursRequest) => unwrap(api.PATCH("/v1/clinic/hours", { body })),
    onSuccess: () => done(clinicKeys.hours()),
  });
}

export function useDateExceptions() {
  return useQuery({
    queryKey: clinicKeys.dateExceptions(),
    queryFn: () =>
      unwrap(api.GET("/v1/clinic/date-exceptions", { params: { query: { limit: 100 } } })),
  });
}

/** The caller supplies the client-generated id, once per dialog open, so a retry is idempotent. */
export function useAddDateException() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateDateExceptionRequest) =>
      unwrap(api.POST("/v1/clinic/date-exceptions", { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: clinicKeys.dateExceptions() }),
  });
}

export function useCancelDateException() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (exceptionId: string) =>
      unwrap(
        api.POST("/v1/clinic/date-exceptions/{exceptionId}/cancel", {
          params: { path: { exceptionId } },
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: clinicKeys.dateExceptions() }),
  });
}

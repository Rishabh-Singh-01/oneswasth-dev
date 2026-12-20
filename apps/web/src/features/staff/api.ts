import type { UpdateDoctorRequest, UpdateDoctorScheduleRequest } from "@oneswasth/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";
import { setupKeys } from "../../lib/query-keys";
import { staffKeys } from "./query-keys";

const LIST = { params: { query: { limit: 100 } } } as const;

export function useDoctors() {
  return useQuery({
    queryKey: staffKeys.doctors(),
    queryFn: () => unwrap(api.GET("/v1/doctors", LIST)),
  });
}

export function useDoctor(doctorId: string) {
  return useQuery({
    queryKey: staffKeys.doctor(doctorId),
    queryFn: () => unwrap(api.GET("/v1/doctors/{doctorId}", { params: { path: { doctorId } } })),
  });
}

/** What deactivating changes; read when the dialog opens, never cached across openings. */
export function useDeactivationImpact(doctorId: string, enabled: boolean) {
  return useQuery({
    queryKey: staffKeys.impact(doctorId),
    queryFn: () =>
      unwrap(
        api.GET("/v1/doctors/{doctorId}/deactivation-impact", { params: { path: { doctorId } } }),
      ),
    enabled,
    gcTime: 0,
  });
}

/** Every staff change can change the setup checklist (and which doctors the list shows). */
function useAfterStaffChange() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: staffKeys.all }),
      qc.invalidateQueries({ queryKey: setupKeys.all }),
    ]);
}

export function useUpdateDoctor(doctorId: string) {
  const done = useAfterStaffChange();
  return useMutation({
    mutationFn: (body: UpdateDoctorRequest) =>
      unwrap(api.PATCH("/v1/doctors/{doctorId}", { params: { path: { doctorId } }, body })),
    onSuccess: done,
  });
}

export function useUpdateSchedule(doctorId: string) {
  const done = useAfterStaffChange();
  return useMutation({
    mutationFn: (body: UpdateDoctorScheduleRequest) =>
      unwrap(
        api.PATCH("/v1/doctors/{doctorId}/schedule", { params: { path: { doctorId } }, body }),
      ),
    onSuccess: done,
  });
}

export function useSetDoctorStatus(doctorId: string) {
  const done = useAfterStaffChange();
  return useMutation({
    mutationFn: (action: "deactivate" | "reactivate") =>
      unwrap(api.POST(`/v1/doctors/{doctorId}/${action}`, { params: { path: { doctorId } } })),
    onSuccess: done,
  });
}

export function useReceptionists() {
  return useQuery({
    queryKey: staffKeys.receptionists(),
    queryFn: () => unwrap(api.GET("/v1/receptionists", LIST)),
  });
}

export function useSetReceptionistStatus(receptionistId: string) {
  const done = useAfterStaffChange();
  return useMutation({
    mutationFn: (action: "deactivate" | "reactivate") =>
      unwrap(
        api.POST(`/v1/receptionists/{receptionistId}/${action}`, {
          params: { path: { receptionistId } },
        }),
      ),
    onSuccess: done,
  });
}

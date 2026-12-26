import type {
  AppointmentPeriod,
  ArriveAppointmentRequest,
  CancelAppointmentRequest,
  CreateAppointmentRequest,
  UpdateAppointmentRequest,
} from "@oneswasth/shared";
import {
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";
import { dayKeys } from "../../lib/query-keys";
import { appointmentKeys } from "./query-keys";

const PAGE = 25;

export const refreshAppointments = (qc: QueryClient): Promise<void> =>
  qc.invalidateQueries({ queryKey: appointmentKeys.all });

/** Every appointment of a clinic day; today when there is no date. */
export function useAppointmentDay(date: string | undefined, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: appointmentKeys.day(date),
    queryFn: ({ signal }) =>
      unwrap(api.GET("/v1/appointments", { params: { query: date ? { date } : {} }, signal })),
    ...options,
  });
}

/** Appointments of any day that need a decision, the oldest first. */
export function useAttentionList(options: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: appointmentKeys.attention(),
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/appointments/attention", {
          params: { query: { limit: PAGE, ...(pageParam ? { cursor: pageParam } : {}) } },
          signal,
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor,
    ...options,
  });
}

export function useMyAppointments(when: AppointmentPeriod) {
  return useInfiniteQuery({
    queryKey: appointmentKeys.mine(when),
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/appointments/mine", {
          params: { query: { when, limit: PAGE, ...(pageParam ? { cursor: pageParam } : {}) } },
          signal,
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor,
  });
}

/** The free slots of a doctor on a day; nothing is read until both are chosen. */
export function useFreeSlots(doctorId: string, date: string) {
  return useQuery({
    queryKey: appointmentKeys.slots(doctorId, date),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET("/v1/doctors/{doctorId}/slots", {
          params: { path: { doctorId }, query: { date } },
          signal,
        }),
      ),
    enabled: doctorId !== "" && date !== "",
    // Someone else may have booked since: look again each time a form asks.
    staleTime: 0,
  });
}

/**
 * A command on an appointment. Nothing changes on screen before the API has said yes. The lists are
 * read again also after a refusal, which mostly means that a colleague was first.
 */
function useCommand<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all([
        refreshAppointments(qc),
        qc.invalidateQueries({ queryKey: dayKeys.queue }), // an arrival is a visit too
        qc.invalidateQueries({ queryKey: dayKeys.followUps }),
      ]),
  });
}

const at = (appointmentId: string) => ({ params: { path: { appointmentId } } });
type On<B> = { id: string; body: B };
type Versioned = { expectedVersion: number };

/** The caller supplies the client-generated id, once per form, so a retry is idempotent. */
export const useBook = () =>
  useCommand((body: CreateAppointmentRequest) => unwrap(api.POST("/v1/appointments", { body })));

export const useReschedule = () =>
  useCommand(({ id, body }: On<UpdateAppointmentRequest>) =>
    unwrap(api.PATCH("/v1/appointments/{appointmentId}", { ...at(id), body })),
  );

export const useArrive = () =>
  useCommand(({ id, body }: On<ArriveAppointmentRequest>) =>
    unwrap(api.POST("/v1/appointments/{appointmentId}/arrive", { ...at(id), body })),
  );

export const useCancelAppointment = () =>
  useCommand(({ id, body }: On<CancelAppointmentRequest>) =>
    unwrap(api.POST("/v1/appointments/{appointmentId}/cancel", { ...at(id), body })),
  );

export const useMarkNoShow = () =>
  useCommand(({ id, body }: On<Versioned>) =>
    unwrap(api.POST("/v1/appointments/{appointmentId}/no-show", { ...at(id), body })),
  );

export const useKeep = () =>
  useCommand(({ id, body }: On<Versioned>) =>
    unwrap(api.POST("/v1/appointments/{appointmentId}/keep", { ...at(id), body })),
  );

export const useRestore = () =>
  useCommand(({ id, body }: On<Versioned>) =>
    unwrap(
      api.POST("/v1/appointments/{appointmentId}/correct", {
        ...at(id),
        body: { ...body, to: "scheduled" },
      }),
    ),
  );

import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";
import { clinicKeys } from "./query-keys";

/** The setup checklist and the clinic's setup status (`GET /v1/clinic/setup`, owner only). */
export function useSetup(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: clinicKeys.setup(),
    queryFn: () => unwrap(api.GET("/v1/clinic/setup")),
    ...options,
  });
}

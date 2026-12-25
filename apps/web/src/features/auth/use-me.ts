import type { Role } from "@oneswasth/shared";
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api/client";
import { useAuth } from "./auth-context";
import { ME_KEY } from "./query-keys";

/** The signed-in user, roles and clinic access. Only runs once there is a session. */
export function useMe() {
  const auth = useAuth();
  return useQuery({
    queryKey: ME_KEY,
    queryFn: () => unwrap(api.GET("/v1/me")),
    enabled: auth.status === "signedIn",
  });
}

/** Whether the signed-in user has this role; false until they are known. */
export const useHasRole = (role: Role): boolean => useMe().data?.roles.includes(role) ?? false;

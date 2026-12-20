import type { UpdateMeRequest } from "@oneswasth/shared";
import { type UseMutationOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, expectNoContent, unwrap } from "../../lib/api/client";
import { getSupabase } from "../../lib/supabase";
import { logout, ME_KEY } from "../auth";

export type ChangePasswordInput = { currentPassword: string; newPassword: string };

/**
 * `POST /v1/me/password`. Resolves to `true` when the session was refreshed and the user can go on,
 * `false` when they were signed out (the password did change, so they sign in again with it).
 */
export function useChangePassword(
  options: Pick<UseMutationOptions<boolean, Error, ChangePasswordInput>, "onSuccess" | "onError">,
) {
  return useMutation({
    ...options,
    mutationFn: async ({ currentPassword, newPassword }: ChangePasswordInput): Promise<boolean> => {
      await expectNoContent(
        api.POST("/v1/me/password", { body: { currentPassword, newPassword } }),
      );
      // The change revoked every access token issued before it, including this device's. Our
      // refresh token survives, so trade it for a fresh access token before the next request.
      try {
        const { error } = await getSupabase().auth.refreshSession();
        if (!error) {
          return true;
        }
      } catch {
        // treated like a refresh error below
      }
      void logout("expired");
      return false;
    },
  });
}

/** `PATCH /v1/me` for the name and email; the answer is the new `/v1/me`, so the rail updates at once. */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateMeRequest) => unwrap(api.PATCH("/v1/me", { body })),
    onSuccess: (me) => queryClient.setQueryData(ME_KEY, me),
  });
}

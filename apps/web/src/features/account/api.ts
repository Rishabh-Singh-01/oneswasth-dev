import { type UseMutationOptions, useMutation } from "@tanstack/react-query";
import { api, expectNoContent } from "../../lib/api/client";
import { getSupabase } from "../../lib/supabase";
import { logout } from "../auth";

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

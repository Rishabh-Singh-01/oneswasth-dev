import { zodResolver } from "@hookform/resolvers/zod";
import { NewPassword } from "@oneswasth/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { logout } from "../auth/session";
import { ApiError, api, errorKey, expectNoContent } from "../lib/api/client";
import { getSupabase } from "../lib/supabase";
import { PasswordField } from "./PasswordField";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";

/** Form error code -> i18n key, so the messages are data, not nested ternaries. */
const CURRENT_ERROR: Record<string, "errors:current_password_incorrect"> = {
  incorrect: "errors:current_password_incorrect",
};
const NEW_ERROR: Record<string, "auth:changePassword.sameAsCurrent" | "errors:weak_password"> = {
  sameAsCurrent: "auth:changePassword.sameAsCurrent",
  weak: "errors:weak_password",
};

const Form = z
  .object({
    currentPassword: z.string().min(1, "required"),
    newPassword: NewPassword,
    confirm: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.confirm !== v.newPassword) {
      ctx.addIssue({ code: "custom", path: ["confirm"], message: "mismatch" });
    }
    if (v.currentPassword && v.currentPassword === v.newPassword) {
      ctx.addIssue({ code: "custom", path: ["newPassword"], message: "sameAsCurrent" });
    }
  });
type Form = z.infer<typeof Form>;

/**
 * The change-password form, shared by the forced screen (temporary password) and the profile page.
 * `onDone` runs after a successful change.
 */
export function ChangePasswordForm({ forced, onDone }: { forced: boolean; onDone: () => void }) {
  const { t } = useTranslation(["auth", "errors"]);
  const [problem, setProblem] = useState<ApiError | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Form>({
    resolver: zodResolver(Form),
    defaultValues: { currentPassword: "", newPassword: "", confirm: "" },
  });

  const change = useMutation({
    mutationFn: async ({ currentPassword, newPassword }: Form): Promise<boolean> => {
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
      void logout("expired"); // the password did change: the user signs in again with the new one
      return false;
    },
    onSuccess: (refreshed) => {
      if (refreshed) {
        onDone();
      }
    },
    onError: (e) => {
      const error = e instanceof ApiError ? e : new ApiError("internal_error", 0);
      if (error.code === "current_password_incorrect") {
        setError("currentPassword", { message: "incorrect" });
      } else if (error.code === "weak_password") {
        setError("newPassword", { message: "weak" });
      } else {
        setProblem(error);
      }
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-gutter-lg"
      onSubmit={handleSubmit((v) => {
        setProblem(null);
        change.mutate(v);
      })}
    >
      {problem ? <Alert variant="error">{t(errorKey(problem))}</Alert> : null}
      <PasswordField
        label={t(
          forced ? "auth:changePassword.currentLabelForced" : "auth:changePassword.currentLabel",
        )}
        autoComplete="current-password"
        error={
          errors.currentPassword
            ? t(
                CURRENT_ERROR[errors.currentPassword.message ?? ""] ??
                  "auth:login.passwordRequired",
              )
            : undefined
        }
        {...register("currentPassword")}
      />
      <PasswordField
        label={t("auth:changePassword.newLabel")}
        helper={t("auth:changePassword.rules")}
        autoComplete="new-password"
        error={
          errors.newPassword
            ? t(NEW_ERROR[errors.newPassword.message ?? ""] ?? "auth:changePassword.rules")
            : undefined
        }
        {...register("newPassword")}
      />
      <PasswordField
        label={t("auth:changePassword.confirmLabel")}
        autoComplete="new-password"
        error={errors.confirm ? t("auth:changePassword.mismatch") : undefined}
        {...register("confirm")}
      />
      <Button type="submit" disabled={change.isPending}>
        {change.isPending ? t("auth:changePassword.submitting") : t("auth:changePassword.submit")}
      </Button>
    </form>
  );
}

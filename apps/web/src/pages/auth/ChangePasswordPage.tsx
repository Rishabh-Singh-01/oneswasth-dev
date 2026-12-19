import { zodResolver } from "@hookform/resolvers/zod";
import { NewPassword } from "@oneswasth/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { z } from "zod";
import { ME_KEY } from "../../auth/useMe";
import { AuthCard } from "../../components/AuthCard";
import { PasswordField } from "../../components/PasswordField";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { ApiError, api, expectNoContent } from "../../lib/api/client";
import { logout } from "../../lib/query-client";
import { getSupabase } from "../../lib/supabase";

const Form = z
  .object({
    currentPassword: z.string().min(1, "required"),
    newPassword: NewPassword,
    confirm: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.confirm !== v.newPassword)
      ctx.addIssue({ code: "custom", path: ["confirm"], message: "mismatch" });
    if (v.currentPassword && v.currentPassword === v.newPassword)
      ctx.addIssue({ code: "custom", path: ["newPassword"], message: "sameAsCurrent" });
  });
type Form = z.infer<typeof Form>;

/**
 * The change-password form, shared by the forced screen (temporary password) and the profile page.
 * `onDone` runs after a successful change.
 */
export function ChangePasswordForm({ forced, onDone }: { forced: boolean; onDone: () => void }) {
  const { t } = useTranslation(["auth", "errors"]);
  const [problem, setProblem] = useState<ApiError["code"] | null>(null);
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
        if (!error) return true;
      } catch {
        // treated like a refresh error below
      }
      void logout("expired"); // the password did change: the user signs in again with the new one
      return false;
    },
    onSuccess: (refreshed) => {
      if (refreshed) onDone();
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : "internal_error";
      if (code === "current_password_incorrect") {
        setError("currentPassword", { message: "incorrect" });
      } else if (code === "weak_password") {
        setError("newPassword", { message: "weak" });
      } else {
        setProblem(code);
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
      {problem ? <Alert variant="error">{t(`errors:${problem}`)}</Alert> : null}
      <PasswordField
        label={t(
          forced ? "auth:changePassword.currentLabelForced" : "auth:changePassword.currentLabel",
        )}
        autoComplete="current-password"
        error={
          errors.currentPassword
            ? errors.currentPassword.message === "incorrect"
              ? t("errors:current_password_incorrect")
              : t("auth:login.passwordRequired")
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
            ? errors.newPassword.message === "sameAsCurrent"
              ? t("auth:changePassword.sameAsCurrent")
              : errors.newPassword.message === "weak"
                ? t("errors:weak_password")
                : t("auth:changePassword.rules")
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

/** Forced screen: shown while `mustChangePassword` is set; nothing else is reachable. */
export function ChangePasswordPage() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <AuthCard title={t("changePassword.title")} subtitle={t("changePassword.forcedIntro")}>
      <ChangePasswordForm
        forced
        onDone={() => {
          // Refresh /me: the flag is now cleared, so the gate lets us into the app.
          void queryClient
            .invalidateQueries({ queryKey: ME_KEY })
            .then(() => navigate("/", { replace: true }));
        }}
      />
      <Button variant="ghost" onClick={() => void logout()}>
        {t("changePassword.signOut")}
      </Button>
    </AuthCard>
  );
}

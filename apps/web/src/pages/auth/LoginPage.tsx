import { zodResolver } from "@hookform/resolvers/zod";
import { loginEmailFor, normalizeIndianMobile } from "@oneswasth/shared";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Navigate, useSearchParams } from "react-router";
import { z } from "zod";
import { AuthCard } from "../../components/AuthCard";
import { PasswordField } from "../../components/PasswordField";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Field } from "../../components/ui/field";
import { LanguageSwitcher } from "../../features/account";
import { clearLogoutReason, touchActivity, useAuth } from "../../features/auth";
import { getSupabase } from "../../lib/supabase";

const LoginForm = z.object({
  mobile: z.string().refine((v) => normalizeIndianMobile(v) !== null, "invalidMobile"),
  password: z.string().min(1, "passwordRequired"),
});
type LoginForm = z.infer<typeof LoginForm>;

type Notice = "invalidCredentials" | "deactivated" | "expired" | "rateLimited" | "network";

/** Maps a Supabase sign-in failure to one of our notices (never reveals which part was wrong). */
function noticeFor(error: { status?: number; code?: string } | null): Notice | null {
  if (!error) {
    return null;
  }
  if (error.code === "user_banned") {
    return "deactivated";
  }
  if (error.status === 429 || error.code === "over_request_rate_limit") {
    return "rateLimited";
  }
  if (error.status === 0 || error.status === undefined) {
    return "network";
  }
  return "invalidCredentials";
}

export function LoginPage() {
  const { t } = useTranslation("auth");
  const auth = useAuth();
  const [params] = useSearchParams();
  const reason = params.get("reason");
  const [submitError, setSubmitError] = useState<Notice | null>(null);
  const notice: Notice | null =
    submitError ?? (reason === "expired" || reason === "deactivated" ? reason : null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(LoginForm),
    defaultValues: { mobile: "", password: "" },
  });

  if (auth.status === "signedIn") {
    return <Navigate to="/" replace />;
  }

  const onSubmit = handleSubmit(async ({ mobile, password }) => {
    setSubmitError(null);
    clearLogoutReason();
    const e164 = normalizeIndianMobile(mobile);
    if (!e164) {
      return;
    }
    try {
      const { error } = await getSupabase().auth.signInWithPassword({
        email: loginEmailFor(e164),
        password,
      });
      // On success the auth listener flips the state and this page redirects.
      if (!error) {
        touchActivity(localStorage, Date.now()); // the 2-hour idle clock starts now
      }
      setSubmitError(noticeFor(error));
    } catch {
      setSubmitError("network");
    }
  });

  return (
    <AuthCard
      title={t("login.title")}
      subtitle={t("login.subtitle")}
      toolbar={<LanguageSwitcher />}
    >
      {notice ? (
        <Alert variant={notice === "expired" ? "warning" : "error"}>{t(`notice.${notice}`)}</Alert>
      ) : null}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-gutter-lg">
        <Field
          label={t("login.mobileLabel")}
          helper={t("login.mobileHint")}
          error={errors.mobile ? t("login.invalidMobile") : undefined}
          type="tel"
          inputMode="numeric"
          autoComplete="username"
          {...register("mobile")}
        />
        <PasswordField
          label={t("login.passwordLabel")}
          error={errors.password ? t("login.passwordRequired") : undefined}
          autoComplete="current-password"
          {...register("password")}
        />
        <p className="text-body-sm text-on-surface-variant">{t("login.forgotHelp")}</p>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t("login.submitting") : t("login.submit")}
        </Button>
      </form>
    </AuthCard>
  );
}

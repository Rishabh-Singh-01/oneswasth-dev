import { zodResolver } from "@hookform/resolvers/zod";
import { loginEmailFor, normalizeIndianMobile } from "@oneswasth/shared";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Navigate, useSearchParams } from "react-router";
import { z } from "zod";
import { AuthBrandPanel } from "../../components/AuthBrandPanel";
import { AuthSplitLayout } from "../../components/layout/AuthSplitLayout";
import { Alert } from "../../components/ui/alert";
import { Icon } from "../../components/ui/icon";
import { LanguageSwitcher } from "../../features/account";
import { clearLogoutReason, touchActivity, useAuth } from "../../features/auth";
import { getSupabase } from "../../lib/supabase";
import { LoginFields } from "./LoginFields";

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
    <AuthSplitLayout
      brand={<AuthBrandPanel variant="login" />}
      topBar={
        <>
          <span className="font-label text-label-sm text-on-surface-variant">
            {t("login.staffAuth")}
          </span>
          <LanguageSwitcher />
        </>
      }
      title={t("login.title")}
      subtitle={t("login.subtitle")}
      footer={t("login.footer")}
    >
      {notice ? (
        <Alert
          variant={notice === "expired" ? "warning" : "error"}
          title={t(`noticeTitle.${notice}`)}
        >
          {t(`notice.${notice}`)}
        </Alert>
      ) : null}
      <LoginFields
        onSubmit={onSubmit}
        register={register}
        errors={errors}
        isSubmitting={isSubmitting}
      />
      <p className="flex items-start gap-gutter-sm rounded-lg border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm text-body-sm text-on-surface-variant">
        <Icon name="info" size="md" className="shrink-0" />
        {t("login.provisioning")}
      </p>
    </AuthSplitLayout>
  );
}

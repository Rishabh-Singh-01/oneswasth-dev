import { zodResolver } from "@hookform/resolvers/zod";
import { NewPassword } from "@oneswasth/shared";
import { useState } from "react";
import { type FieldErrors, type UseFormRegister, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { PasswordField } from "../../../components/PasswordField";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { ApiError, errorKey } from "../../../lib/api/client";
import { cn } from "../../../lib/utils";
import { useChangePassword } from "../api";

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

type FieldsProps = {
  forced: boolean;
  register: UseFormRegister<Form>;
  errors: FieldErrors<Form>;
};

/** Current password on its own line, then the new one and its confirmation. */
function Fields({ forced, register, errors }: FieldsProps) {
  const { t } = useTranslation(["auth", "errors"]);
  const current = errors.currentPassword
    ? t(CURRENT_ERROR[errors.currentPassword.message ?? ""] ?? "auth:login.passwordRequired")
    : undefined;
  return (
    <>
      <PasswordField
        className={cn(!forced && "col-span-full max-w-sm")}
        label={t(
          forced ? "auth:changePassword.currentLabelForced" : "auth:changePassword.currentLabel",
        )}
        autoComplete="current-password"
        error={current}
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
    </>
  );
}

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

  const change = useChangePassword({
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
      className={cn("grid content-start gap-gutter-lg", !forced && "md:grid-cols-2")}
      onSubmit={handleSubmit((v) => {
        setProblem(null);
        change.mutate(v);
      })}
    >
      {problem ? (
        <Alert variant="error" className="col-span-full">
          {t(errorKey(problem))}
        </Alert>
      ) : null}
      <Fields forced={forced} register={register} errors={errors} />
      <div className="col-span-full">
        <Button
          type="submit"
          variant={forced ? "primary" : "secondary"}
          size={forced ? "lg" : "sm"}
          className={cn(forced && "w-full")}
          disabled={change.isPending}
        >
          {change.isPending ? t("auth:changePassword.submitting") : t("auth:changePassword.submit")}
        </Button>
      </div>
    </form>
  );
}

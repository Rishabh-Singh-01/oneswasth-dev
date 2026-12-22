import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { PasswordField } from "../../components/PasswordField";
import { Button } from "../../components/ui/button";
import { Field } from "../../components/ui/field";
import { Icon } from "../../components/ui/icon";
import { ForgotPassword } from "./ForgotPassword";

type Values = { mobile: string; password: string };

type LoginFieldsProps = {
  onSubmit: () => void;
  register: UseFormRegister<Values>;
  errors: FieldErrors<Values>;
  isSubmitting: boolean;
};

/** The mobile and password form of the login screen (v2: leading icons, +91 prefix, lg submit). */
export function LoginFields({ onSubmit, register, errors, isSubmitting }: LoginFieldsProps) {
  const { t } = useTranslation("auth");
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-gutter-lg">
      <Field
        size="lg"
        tabular
        label={t("login.mobileLabel")}
        helper={t("login.mobileHint")}
        error={errors.mobile ? t("login.invalidMobile") : undefined}
        type="tel"
        inputMode="numeric"
        autoComplete="username"
        placeholder={t("login.mobilePlaceholder")}
        leading={
          <>
            <Icon name="smartphone" size="md" />
            <span className="text-mono-sm tabular">{t("login.mobilePrefix")}</span>
          </>
        }
        {...register("mobile")}
      />
      <PasswordField
        size="lg"
        label={t("login.passwordLabel")}
        error={errors.password ? t("login.passwordRequired") : undefined}
        autoComplete="current-password"
        leading={<Icon name="lock" size="md" />}
        {...register("password")}
      />
      <ForgotPassword />
      <Button
        type="submit"
        size="lg"
        className="w-full"
        trailingIcon="arrow_forward"
        disabled={isSubmitting}
      >
        {isSubmitting ? t("login.submitting") : t("login.submit")}
      </Button>
    </form>
  );
}

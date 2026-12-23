import { useState } from "react";
import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { PasswordField } from "../../components/PasswordField";
import { Button } from "../../components/ui/button";
import { Field } from "../../components/ui/field";
import { Icon } from "../../components/ui/icon";

type Values = { mobile: string; password: string };

type LoginFieldsProps = {
  onSubmit: () => void;
  register: UseFormRegister<Values>;
  errors: FieldErrors<Values>;
  isSubmitting: boolean;
};

/** The mobile and password form of the login screen. "Forgot password?" explains: no self-service. */
export function LoginFields({ onSubmit, register, errors, isSubmitting }: LoginFieldsProps) {
  const { t } = useTranslation("auth");
  const [help, setHelp] = useState(false);
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-gutter-lg">
      <Field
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
            <span className="ml-gutter-sm text-mono-sm tabular">{t("login.mobilePrefix")}</span>
          </>
        }
        {...register("mobile")}
      />
      <PasswordField
        label={t("login.passwordLabel")}
        labelAction={
          <Button variant="link" aria-expanded={help} onClick={() => setHelp((v) => !v)}>
            {t("login.forgotLabel")}
          </Button>
        }
        helper={help ? t("login.forgotHelp") : undefined}
        error={errors.password ? t("login.passwordRequired") : undefined}
        autoComplete="current-password"
        leading={<Icon name="lock" size="md" />}
        {...register("password")}
      />
      <Button
        type="submit"
        size="lg"
        className="mt-gutter-sm w-full"
        trailingIcon="arrow_forward"
        loading={isSubmitting}
      >
        {isSubmitting ? t("login.submitting") : t("login.submit")}
      </Button>
    </form>
  );
}

import { formatIndianMobile, type MeResponse, UpdateMeRequest } from "@oneswasth/shared";
import type { ReactNode } from "react";
import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { fieldErrorKey } from "../../../components/field-error";
import { PageBody } from "../../../components/layout/PageBody";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { SaveActions } from "../../../components/SaveActions";
import { Alert } from "../../../components/ui/alert";
import { Field } from "../../../components/ui/field";
import { errorKey } from "../../../lib/api/client";
import { useRequestForm } from "../../../lib/form";
import { useUpdateProfile } from "../api";
import { LanguageSwitcher } from "./LanguageSwitcher";

type Values = { fullName: string; email: string };

const valuesOf = (me: MeResponse): Values => ({
  fullName: me.user.fullName,
  email: me.user.email ?? "",
});

/** Only the edited fields; an email cannot be cleared here (the contract has no `null`). */
const toRequest = (me: MeResponse) => (v: Values) => {
  const before = valuesOf(me);
  return {
    ...(v.fullName.trim() !== before.fullName ? { fullName: v.fullName } : {}),
    ...(v.email.trim() !== before.email ? { email: v.email } : {}),
  };
};

type FieldsProps = {
  me: MeResponse;
  register: UseFormRegister<Values>;
  errors: FieldErrors<Values>;
};

function DetailsRows({ me, register, errors }: FieldsProps) {
  const { t } = useTranslation(["profile", "common", "clinic"]);
  const err = (f: keyof Values) =>
    errors[f] ? t(fieldErrorKey(f, errors[f]?.message)) : undefined;
  return (
    <SettingsPanel>
      <SettingsRow title={t("profile:detailsTitle")} help={t("profile:detailsHelp")}>
        <Field
          label={t("profile:nameField")}
          required
          autoComplete="name"
          error={err("fullName")}
          {...register("fullName")}
        />
        <Field
          label={t("profile:emailField")}
          optionalLabel={t("common:optional")}
          type="email"
          autoComplete="email"
          error={err("email")}
          {...register("email")}
        />
        <dl>
          <dt className="font-label text-label-lg">{t("profile:mobileReadOnly")}</dt>
          <dd className="mt-gutter-xs text-mono-sm tabular">
            {formatIndianMobile(me.user.mobileE164)}
          </dd>
          <dd className="mt-gutter-xs text-body-sm text-on-surface-variant">
            {t("profile:mobileHint")}
          </dd>
        </dl>
      </SettingsRow>
      <SettingsRow title={t("profile:language")} help={t("profile:languageHelp")}>
        <div className="flex justify-start">
          <LanguageSwitcher />
        </div>
      </SettingsRow>
    </SettingsPanel>
  );
}

const FORM_ID = "profile-details";

/**
 * The Profile tab: name and email are editable, the mobile number is the sign-in. The language
 * applies at once and is not part of Save.
 */
export function ProfileDetailsForm({
  me,
  hidden,
  bar,
  onInvalid,
  children,
}: {
  me: MeResponse;
  /** The tab is not the open one. The form stays mounted so its draft survives. */
  hidden: boolean;
  /** The page's command bar, given the save state and buttons, and whether there are edits. */
  bar: (actions: ReactNode, dirty: boolean) => ReactNode;
  /** Save found a problem in this form. */
  onInvalid: () => void;
  /** The page's other tab panels. */
  children?: ReactNode;
}) {
  const { t } = useTranslation(["errors"]);
  const edit = useRequestForm({
    schema: UpdateMeRequest,
    values: valuesOf(me),
    toRequest: toRequest(me),
    save: useUpdateProfile(),
    onInvalid,
  });
  return (
    <>
      {bar(<SaveActions form={FORM_ID} {...edit.saveState} />, edit.saveState.dirty)}
      <PageBody>
        <form
          id={FORM_ID}
          noValidate
          className={hidden ? "hidden" : "flex flex-col gap-gutter-lg"}
          onSubmit={edit.submit}
        >
          {edit.error ? <Alert variant="error">{t(errorKey(edit.error))}</Alert> : null}
          <DetailsRows me={me} register={edit.form.register} errors={edit.errors} />
        </form>
        {children}
      </PageBody>
    </>
  );
}

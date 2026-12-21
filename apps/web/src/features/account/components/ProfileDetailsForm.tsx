import { formatIndianMobile, type MeResponse, UpdateMeRequest } from "@oneswasth/shared";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { fieldErrorKey } from "../../../components/field-error";
import { SaveFooter } from "../../../components/SaveFooter";
import { Alert } from "../../../components/ui/alert";
import { Avatar } from "../../../components/ui/avatar";
import { Card, CardBody, CardHeader } from "../../../components/ui/card";
import { Field } from "../../../components/ui/field";
import { errorKey } from "../../../lib/api/client";
import { requestResolver, useClearOnEdit } from "../../../lib/form";
import { useUpdateProfile } from "../api";
import { LanguageChoice } from "./LanguageChoice";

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

/** Name and email are editable; the mobile number is the sign-in and the role is set by OneSwasth. */
export function ProfileDetailsForm({ me, role }: { me: MeResponse; role: string }) {
  const { t } = useTranslation(["profile", "common", "errors", "clinic"]);
  const save = useUpdateProfile();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: requestResolver<Values>(UpdateMeRequest, toRequest(me)),
    values: valuesOf(me),
  });
  useClearOnEdit(watch, save.reset);
  const err = (f: keyof Values) =>
    errors[f] ? t(fieldErrorKey(f, errors[f]?.message)) : undefined;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) => save.mutate(toRequest(me)(v) as UpdateMeRequest))}
    >
      <Card>
        <CardHeader>
          <div className="flex items-center gap-gutter-md">
            <Avatar size="xl" className="size-12" name={me.user.fullName} />
            <div>
              <p className="font-title text-title-md">{me.user.fullName}</p>
              <p className="text-body-sm text-on-surface-variant">
                {t("profile:roleAt", { role, clinic: me.clinic.name })}
              </p>
            </div>
          </div>
        </CardHeader>
        <CardBody className="flex flex-col gap-gutter-lg">
          {save.error ? <Alert variant="error">{t(errorKey(save.error))}</Alert> : null}
          <dl className="grid gap-gutter-lg rounded-lg border border-outline-variant bg-surface-container-low p-gutter-md sm:grid-cols-2">
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                {t("profile:mobileReadOnly")}
              </dt>
              <dd className="mt-gutter-xs font-mono text-mono-sm tabular">
                {formatIndianMobile(me.user.mobileE164)}
              </dd>
              <dd className="mt-gutter-xs text-body-sm text-on-surface-variant">
                {t("profile:mobileHint")}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                {t("profile:roleReadOnly")}
              </dt>
              <dd className="mt-gutter-xs text-body-md">{role}</dd>
            </div>
          </dl>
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
          <LanguageChoice />
        </CardBody>
        <SaveFooter dirty={isDirty} saving={save.isPending} saved={save.isSuccess && !isDirty} />
      </Card>
    </form>
  );
}

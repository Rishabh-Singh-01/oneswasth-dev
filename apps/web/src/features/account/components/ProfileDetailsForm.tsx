import { formatIndianMobile, type MeResponse, UpdateMeRequest } from "@oneswasth/shared";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { fieldErrorKey } from "../../../components/field-error";
import { Alert } from "../../../components/ui/alert";
import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import {
  Card,
  CardBody,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card";
import { Field } from "../../../components/ui/field";
import { errorKey } from "../../../lib/api/client";
import { requestResolver, useClearOnEdit } from "../../../lib/form";
import { useUpdateProfile } from "../api";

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

/** Name and email are editable; the mobile number is the sign-in, so it is read-only. */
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
        <CardHeader actions={<Avatar size="xl" name={me.user.fullName} />}>
          <CardTitle>{t("profile:details")}</CardTitle>
          <CardDescription>{t("profile:detailsNote")}</CardDescription>
        </CardHeader>
        <CardBody className="grid gap-gutter-lg sm:grid-cols-2">
          {save.error ? (
            <Alert variant="error" className="sm:col-span-2">
              {t(errorKey(save.error))}
            </Alert>
          ) : null}
          <Field
            label={t("profile:nameField")}
            required
            autoComplete="name"
            error={err("fullName")}
            {...register("fullName")}
          />
          <Field
            label={t("profile:emailField")}
            type="email"
            autoComplete="email"
            error={err("email")}
            {...register("email")}
          />
          <Field
            label={t("profile:mobile")}
            mono
            readOnly
            value={formatIndianMobile(me.user.mobileE164)}
            helper={t("profile:mobileHint")}
          />
          <dl className="grid gap-gutter-sm">
            <dt className="text-label-sm text-on-surface-variant">{t("profile:clinic")}</dt>
            <dd className="text-body-md">{me.clinic.name}</dd>
            <dt className="text-label-sm text-on-surface-variant">{t("profile:roles")}</dt>
            <dd className="text-body-md">{role}</dd>
          </dl>
        </CardBody>
        <CardFooter>
          {save.isSuccess && !isDirty ? (
            <Alert variant="success" className="mr-auto">
              {t("common:saved")}
            </Alert>
          ) : null}
          <Button type="submit" loading={save.isPending} disabled={!isDirty}>
            {save.isPending ? t("common:saving") : t("common:save")}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}

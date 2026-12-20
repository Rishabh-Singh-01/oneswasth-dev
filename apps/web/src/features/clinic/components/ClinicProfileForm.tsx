import {
  type ClinicResponse,
  formatIndianPhone,
  type IndianPhoneE164,
  normalizeIndianPhone,
  UpdateClinicRequest,
} from "@oneswasth/shared";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { FormProblem } from "../../../components/FormProblem";
import { fieldErrorKey } from "../../../components/field-error";
import { Alert } from "../../../components/ui/alert";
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
import { changedFields, requestResolver, useClearOnEdit } from "../../../lib/form";
import { useUpdateClinic } from "../api";

type Values = Record<"name" | "address" | "city" | "primaryPhoneE164" | "email", string>;

const valuesOf = (c: ClinicResponse): Values => ({
  name: c.name,
  address: c.address ?? "",
  city: c.city ?? "",
  primaryPhoneE164: c.primaryPhoneE164
    ? formatIndianPhone(c.primaryPhoneE164 as IndianPhoneE164)
    : "",
  email: c.email ?? "",
});

const toRequest = (clinic: ClinicResponse) => (v: Values) => ({
  expectedVersion: clinic.version,
  ...changedFields(v, valuesOf(clinic), {
    primaryPhoneE164: (text) => normalizeIndianPhone(text) ?? text,
  }),
});

/** The clinic's name, address, phone and email (`PATCH /v1/clinic`). */
export function ClinicProfileForm({
  clinic,
  onReload,
}: {
  clinic: ClinicResponse;
  onReload: () => void;
}) {
  const { t } = useTranslation(["clinic", "common", "errors"]);
  const save = useUpdateClinic();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: requestResolver<Values>(UpdateClinicRequest, toRequest(clinic)),
    // The server's copy is the source: after a save the refetched clinic resets the form.
    values: valuesOf(clinic),
  });
  useClearOnEdit(watch, save.reset);
  const err = (f: keyof Values) =>
    errors[f] ? t(fieldErrorKey(f, errors[f]?.message)) : undefined;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) => save.mutate(toRequest(clinic)(v) as UpdateClinicRequest))}
    >
      <Card>
        <CardHeader>
          <CardTitle>{t("clinic:profile.title")}</CardTitle>
          <CardDescription>{t("clinic:profile.description")}</CardDescription>
        </CardHeader>
        <CardBody className="grid gap-gutter-lg sm:grid-cols-2">
          <FormProblem className="sm:col-span-2" error={save.error} onReload={onReload} />
          <Field
            className="sm:col-span-2"
            label={t("clinic:profile.name")}
            required
            error={err("name")}
            {...register("name")}
          />
          <Field
            className="sm:col-span-2"
            label={t("clinic:profile.address")}
            required
            error={err("address")}
            {...register("address")}
          />
          <Field
            label={t("clinic:profile.city")}
            required
            error={err("city")}
            {...register("city")}
          />
          <Field
            label={t("clinic:profile.phone")}
            required
            inputMode="tel"
            helper={t("clinic:profile.phoneHelp")}
            error={err("primaryPhoneE164")}
            {...register("primaryPhoneE164")}
          />
          <Field
            className="sm:col-span-2"
            label={t("clinic:profile.email")}
            type="email"
            error={err("email")}
            {...register("email")}
          />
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

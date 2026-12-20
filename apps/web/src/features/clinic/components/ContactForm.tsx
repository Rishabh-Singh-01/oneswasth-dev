import {
  type ClinicResponse,
  formatIndianMobile,
  formatIndianPhone,
  type IndianPhoneE164,
  type MobileE164,
  normalizeIndianMobile,
  normalizeIndianPhone,
  ReminderChannel,
  UpdateClinicSettingsRequest,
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
import { Field, FieldShell } from "../../../components/ui/field";
import { Select } from "../../../components/ui/select";
import { changedFields, requestResolver, useClearOnEdit } from "../../../lib/form";
import { useUpdateSettings } from "../api";

type Values = Record<
  "receptionPhoneE164" | "whatsappNumberE164" | "locationUrl" | "defaultReminderChannel",
  string
>;

const valuesOf = ({ settings: s }: ClinicResponse): Values => ({
  receptionPhoneE164: s.receptionPhoneE164
    ? formatIndianPhone(s.receptionPhoneE164 as IndianPhoneE164)
    : "",
  whatsappNumberE164: s.whatsappNumberE164
    ? formatIndianMobile(s.whatsappNumberE164 as MobileE164)
    : "",
  locationUrl: s.locationUrl ?? "",
  defaultReminderChannel: s.defaultReminderChannel,
});

const textsOf = (v: Values) => ({
  receptionPhoneE164: v.receptionPhoneE164,
  whatsappNumberE164: v.whatsappNumberE164,
  locationUrl: v.locationUrl,
});

const toRequest = (clinic: ClinicResponse) => (v: Values) => {
  const before = valuesOf(clinic);
  return {
    expectedVersion: clinic.settings.version,
    ...changedFields(textsOf(v), textsOf(before), {
      receptionPhoneE164: (x) => normalizeIndianPhone(x) ?? x,
      whatsappNumberE164: (x) => normalizeIndianMobile(x) ?? x,
    }),
    ...(v.defaultReminderChannel !== before.defaultReminderChannel
      ? { defaultReminderChannel: v.defaultReminderChannel }
      : {}),
  };
};

/** Reception and WhatsApp numbers and the default reminder channel (`PATCH /v1/clinic/settings`). */
export function ContactForm({
  clinic,
  onReload,
}: {
  clinic: ClinicResponse;
  onReload: () => void;
}) {
  const { t } = useTranslation(["clinic", "common", "errors"]);
  const save = useUpdateSettings();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: requestResolver<Values>(UpdateClinicSettingsRequest, toRequest(clinic)),
    values: valuesOf(clinic),
  });
  useClearOnEdit(watch, save.reset);
  const err = (f: keyof Values) =>
    errors[f] ? t(fieldErrorKey(f, errors[f]?.message)) : undefined;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) =>
        save.mutate(toRequest(clinic)(v) as UpdateClinicSettingsRequest),
      )}
    >
      <Card>
        <CardHeader>
          <CardTitle>{t("clinic:contact.title")}</CardTitle>
          <CardDescription>{t("clinic:contact.description")}</CardDescription>
        </CardHeader>
        <CardBody className="grid gap-gutter-lg sm:grid-cols-2">
          <FormProblem className="sm:col-span-2" error={save.error} onReload={onReload} />
          <Field
            label={t("clinic:contact.receptionPhone")}
            inputMode="tel"
            helper={t("clinic:profile.phoneHelp")}
            error={err("receptionPhoneE164")}
            {...register("receptionPhoneE164")}
          />
          <Field
            label={t("clinic:contact.whatsapp")}
            inputMode="tel"
            helper={t("clinic:contact.whatsappHelp")}
            error={err("whatsappNumberE164")}
            {...register("whatsappNumberE164")}
          />
          <Field
            className="sm:col-span-2"
            label={t("clinic:contact.location")}
            type="url"
            inputMode="url"
            helper={t("clinic:contact.locationHelp")}
            error={err("locationUrl")}
            {...register("locationUrl")}
          />
          <FieldShell label={t("clinic:contact.channel")} className="sm:col-span-2">
            {(a11y) => (
              <Select {...a11y} {...register("defaultReminderChannel")}>
                {ReminderChannel.options.map((c) => (
                  <option key={c} value={c}>
                    {t(`clinic:reminderChannels.${c}`)}
                  </option>
                ))}
              </Select>
            )}
          </FieldShell>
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

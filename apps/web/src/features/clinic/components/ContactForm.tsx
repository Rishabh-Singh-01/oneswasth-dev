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
import { SaveFooter } from "../../../components/SaveFooter";
import {
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card";
import { Field } from "../../../components/ui/field";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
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
          <CardTitle>{t("clinic:contact.cardTitle")}</CardTitle>
          <CardDescription>{t("clinic:contact.cardHelp")}</CardDescription>
        </CardHeader>
        <CardBody className="grid gap-gutter-lg sm:grid-cols-2">
          <FormProblem className="sm:col-span-2" error={save.error} onReload={onReload} />
          <Field
            label={t("clinic:contact.receptionPhone")}
            optionalLabel={t("common:optional")}
            tabular
            inputMode="tel"
            helper={t("clinic:contact.receptionHelp")}
            error={err("receptionPhoneE164")}
            {...register("receptionPhoneE164")}
          />
          <Field
            label={t("clinic:contact.whatsapp")}
            optionalLabel={t("common:optional")}
            tabular
            inputMode="tel"
            helper={t("clinic:contact.whatsappHelp")}
            error={err("whatsappNumberE164")}
            {...register("whatsappNumberE164")}
          />
          <Field
            className="sm:col-span-2"
            label={t("clinic:contact.location")}
            optionalLabel={t("common:optional")}
            type="url"
            inputMode="url"
            helper={t("clinic:contact.locationHelp")}
            error={err("locationUrl")}
            {...register("locationUrl")}
          />
          <RadioCardGroup
            className="border-t border-outline-variant pt-gutter-lg sm:col-span-2"
            legend={t("clinic:contact.channel")}
            description={t("clinic:contact.channelHelp")}
          >
            {ReminderChannel.options.map((c) => (
              <RadioCard
                key={c}
                value={c}
                title={t(`clinic:reminderChannels.${c}`)}
                description={t(`clinic:reminderChannelHelp.${c}`)}
                {...register("defaultReminderChannel")}
              />
            ))}
          </RadioCardGroup>
        </CardBody>
        <SaveFooter dirty={isDirty} saving={save.isPending} saved={save.isSuccess && !isDirty} />
      </Card>
    </form>
  );
}

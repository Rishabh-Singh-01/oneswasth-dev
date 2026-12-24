import {
  type ClinicResponse,
  formatIndianMobile,
  formatIndianPhone,
  normalizeIndianMobile,
  normalizeIndianPhone,
  ReminderChannel,
  UpdateClinicSettingsRequest,
} from "@oneswasth/shared";
import type { ReactNode } from "react";
import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { EditFormLayout } from "../../../components/EditFormLayout";
import { fieldErrorKey } from "../../../components/field-error";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { Field } from "../../../components/ui/field";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
import { changedFields, useRequestForm } from "../../../lib/form";
import { useUpdateSettings } from "../api";

type Values = Record<
  "receptionPhoneE164" | "whatsappNumberE164" | "locationUrl" | "defaultReminderChannel",
  string
>;

const valuesOf = ({ settings: s }: ClinicResponse): Values => ({
  receptionPhoneE164: s.receptionPhoneE164 ? formatIndianPhone(s.receptionPhoneE164) : "",
  whatsappNumberE164: s.whatsappNumberE164 ? formatIndianMobile(s.whatsappNumberE164) : "",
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

type FieldsProps = {
  register: UseFormRegister<Values>;
  errors: FieldErrors<Values>;
};

function ContactFields({ register, errors }: FieldsProps) {
  const { t } = useTranslation(["clinic", "common", "errors"]);
  const err = (f: keyof Values) =>
    errors[f] ? t(fieldErrorKey(f, errors[f]?.message)) : undefined;
  return (
    <SettingsPanel>
      <SettingsRow title={t("clinic:contact.cardTitle")} help={t("clinic:contact.cardHelp")}>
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
          className="md:col-span-2"
          label={t("clinic:contact.location")}
          optionalLabel={t("common:optional")}
          type="url"
          inputMode="url"
          helper={t("clinic:contact.locationHelp")}
          error={err("locationUrl")}
          {...register("locationUrl")}
        />
      </SettingsRow>
      <SettingsRow
        title={t("clinic:contact.channel")}
        help={t("clinic:contact.channelHelp")}
        className="md:grid-cols-1"
      >
        <RadioCardGroup aria-label={t("clinic:contact.channel")}>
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
      </SettingsRow>
    </SettingsPanel>
  );
}

const FORM_ID = "clinic-contact";

/** Reception and WhatsApp numbers and the default reminder channel (`PATCH /v1/clinic/settings`). */
export function ContactForm({
  clinic,
  onReload,
  bar,
}: {
  clinic: ClinicResponse;
  onReload: () => void;
  /** The page's command bar, given this form's save state and buttons. */
  bar: (actions: ReactNode) => ReactNode;
}) {
  const edit = useRequestForm({
    schema: UpdateClinicSettingsRequest,
    values: valuesOf(clinic),
    toRequest: toRequest(clinic),
    save: useUpdateSettings(),
  });
  return (
    <EditFormLayout id={FORM_ID} edit={edit} onReload={onReload} bar={bar}>
      <ContactFields register={edit.form.register} errors={edit.errors} />
    </EditFormLayout>
  );
}

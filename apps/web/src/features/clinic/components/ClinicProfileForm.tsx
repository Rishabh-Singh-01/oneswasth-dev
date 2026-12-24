import {
  type ClinicResponse,
  formatIndianPhone,
  normalizeIndianPhone,
  UpdateClinicRequest,
} from "@oneswasth/shared";
import type { ReactNode } from "react";
import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { EditFormLayout } from "../../../components/EditFormLayout";
import { fieldErrorKey } from "../../../components/field-error";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { Field, FieldShell } from "../../../components/ui/field";
import { Textarea } from "../../../components/ui/textarea";
import { changedFields, useRequestForm } from "../../../lib/form";
import { useUpdateClinic } from "../api";

type Values = Record<"name" | "address" | "city" | "primaryPhoneE164" | "email", string>;

const valuesOf = (c: ClinicResponse): Values => ({
  name: c.name,
  address: c.address ?? "",
  city: c.city ?? "",
  primaryPhoneE164: c.primaryPhoneE164 ? formatIndianPhone(c.primaryPhoneE164) : "",
  email: c.email ?? "",
});

const toRequest = (clinic: ClinicResponse) => (v: Values) => ({
  expectedVersion: clinic.version,
  ...changedFields(v, valuesOf(clinic), {
    primaryPhoneE164: (text) => normalizeIndianPhone(text) ?? text,
  }),
});

type FieldsProps = {
  register: UseFormRegister<Values>;
  errors: FieldErrors<Values>;
};

function ProfileFields({ register, errors }: FieldsProps) {
  const { t } = useTranslation(["clinic", "common", "errors"]);
  const err = (f: keyof Values) =>
    errors[f] ? t(fieldErrorKey(f, errors[f]?.message)) : undefined;
  return (
    <SettingsPanel>
      <SettingsRow title={t("clinic:profile.detailsTitle")} help={t("clinic:profile.detailsHelp")}>
        <Field
          className="md:col-span-2"
          label={t("clinic:profile.name")}
          required
          error={err("name")}
          {...register("name")}
        />
        <FieldShell
          className="md:col-span-2"
          label={t("clinic:profile.address")}
          required
          error={err("address")}
        >
          {(a11y) => <Textarea rows={2} {...a11y} {...register("address")} />}
        </FieldShell>
        <Field
          label={t("clinic:profile.city")}
          required
          error={err("city")}
          {...register("city")}
        />
        <Field
          label={t("clinic:profile.phone")}
          required
          tabular
          inputMode="tel"
          helper={t("clinic:profile.phoneHelp")}
          error={err("primaryPhoneE164")}
          {...register("primaryPhoneE164")}
        />
        <Field
          className="md:col-span-2"
          label={t("clinic:profile.email")}
          optionalLabel={t("common:optional")}
          type="email"
          error={err("email")}
          {...register("email")}
        />
      </SettingsRow>
    </SettingsPanel>
  );
}

const FORM_ID = "clinic-profile";

/** The clinic's name, address, phone and email (`PATCH /v1/clinic`). */
export function ClinicProfileForm({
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
    schema: UpdateClinicRequest,
    values: valuesOf(clinic),
    toRequest: toRequest(clinic),
    save: useUpdateClinic(),
  });
  return (
    <EditFormLayout id={FORM_ID} edit={edit} onReload={onReload} bar={bar}>
      <ProfileFields register={edit.form.register} errors={edit.errors} />
    </EditFormLayout>
  );
}

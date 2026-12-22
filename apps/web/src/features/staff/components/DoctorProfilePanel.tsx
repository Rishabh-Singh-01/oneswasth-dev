import type { UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { fieldErrorKey } from "../../../components/field-error";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { Field, FieldShell } from "../../../components/ui/field";
import { Select } from "../../../components/ui/select";
import type { ProfileValues } from "../use-doctor-draft";

const SLOTS = [5, 10, 15, 20, 30, 45, 60];

/** Specialization, registration number, room and appointment length. */
export function DoctorProfilePanel({ form }: { form: UseFormReturn<ProfileValues> }) {
  const { t } = useTranslation(["staff", "common", "clinic"]);
  const { register, formState } = form;
  const err = (f: keyof ProfileValues) => {
    const e = formState.errors[f];
    return e ? t(fieldErrorKey(f, e.message)) : undefined;
  };
  return (
    <SettingsPanel>
      <SettingsRow title={t("staff:doctor.profileTitle")} help={t("staff:doctor.profileHelp")}>
        <Field
          label={t("staff:doctor.specialization")}
          required
          error={err("specialization")}
          {...register("specialization")}
        />
        <Field
          label={t("staff:doctor.registration")}
          optionalLabel={t("common:optional")}
          tabular
          error={err("registrationNumber")}
          {...register("registrationNumber")}
        />
        <Field
          label={t("staff:doctor.room")}
          optionalLabel={t("common:optional")}
          error={err("room")}
          {...register("room")}
        />
        <FieldShell label={t("staff:doctor.slot")}>
          {(a11y) => (
            <Select {...a11y} {...register("slotMinutes")}>
              {SLOTS.map((m) => (
                <option key={m} value={m}>
                  {t("staff:slotMinutes", { count: m })}
                </option>
              ))}
            </Select>
          )}
        </FieldShell>
      </SettingsRow>
    </SettingsPanel>
  );
}

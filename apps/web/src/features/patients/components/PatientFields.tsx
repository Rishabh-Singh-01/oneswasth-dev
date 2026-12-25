import { ADDITIONAL_CONTACT_MAX, Gender, NAME_MAX } from "@oneswasth/shared";
import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { Field, FieldShell } from "../../../components/ui/field";
import { SegmentedControl } from "../../../components/ui/segmented-control";
import { Textarea } from "../../../components/ui/textarea";
import type { PatientValues } from "../patient-form";

type FormProps = {
  form: UseFormReturn<PatientValues>;
  /** The API refused the date of birth (it is in the future at the clinic). */
  dobRefused: boolean;
};

/** Each field's message under it, from `patients:fieldErrors.*`. */
function useFieldError({ form, dobRefused }: FormProps) {
  const { t } = useTranslation("patients");
  return (field: Exclude<keyof PatientValues, "gender">) =>
    form.formState.errors[field] || (field === "dob" && dobRefused)
      ? t(`fieldErrors.${field}`)
      : undefined;
}

function GenderField({ form }: Pick<FormProps, "form">) {
  const { t } = useTranslation(["patients", "common"]);
  const value = form.watch("gender");
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p aria-hidden="true" className="text-label-lg text-on-surface">
        {t("patients:form.gender")}
        <span className="ml-gutter-xs font-normal text-on-surface-variant">
          {`(${t("common:optional")})`}
        </span>
      </p>
      <SegmentedControl
        className="self-start"
        label={t("patients:form.gender")}
        options={Gender.options.map((g) => ({ value: g, label: t(`patients:gender.${g}`) }))}
        value={value as Gender}
        // Pressing the chosen one again takes it back.
        onValueChange={(g) =>
          form.setValue("gender", g === value ? "" : g, { shouldDirty: true, shouldTouch: true })
        }
      />
    </div>
  );
}

function DetailsFields({ form, dobRefused }: FormProps) {
  const { t } = useTranslation(["patients", "common"]);
  const err = useFieldError({ form, dobRefused });
  const { register, setValue, watch } = form;
  const [fullName, ageYears, dob] = watch(["fullName", "ageYears", "dob"]);
  const nudge = fullName.trim() !== "" && ageYears === "" && dob === "";
  return (
    <>
      <Field
        className="md:col-span-2"
        label={t("patients:form.fullName")}
        required
        autoComplete="off"
        maxLength={NAME_MAX}
        placeholder={t("patients:form.fullNamePlaceholder")}
        error={err("fullName")}
        {...register("fullName")}
      />
      <Field
        label={t("patients:form.mobile")}
        optionalLabel={t("patients:form.preferred")}
        tabular
        inputMode="tel"
        addon="+91"
        autoComplete="off"
        error={err("mobileE164")}
        {...register("mobileE164")}
      />
      <GenderField form={form} />
      <Field
        label={t("patients:form.age")}
        optionalLabel={t("patients:form.ageUnit")}
        placeholder={t("patients:form.agePlaceholder")}
        tabular
        inputMode="numeric"
        maxLength={3}
        autoComplete="off"
        error={err("ageYears")}
        {...register("ageYears")}
        disabled={dob !== ""}
      />
      <Field
        label={t("patients:form.dob")}
        optionalLabel={t("patients:form.orAge")}
        type="date"
        tabular
        helper={t("patients:form.dobHelp")}
        error={err("dob")}
        {...register("dob", {
          onChange: (e) => {
            if (e.target.value) {
              setValue("ageYears", "", { shouldDirty: true });
            }
          },
        })}
      />
      {nudge ? (
        <p className="text-body-sm text-on-surface-variant md:col-span-2">
          {t("patients:form.ageNudge")}
        </p>
      ) : null}
    </>
  );
}

/** The fields shared by registration and editing. `children` goes between the two panels. */
export function PatientFields({
  form,
  dobRefused,
  children,
}: FormProps & { children?: ReactNode }) {
  const { t } = useTranslation(["patients", "common"]);
  const err = useFieldError({ form, dobRefused });
  return (
    <>
      <SettingsPanel>
        <SettingsRow title={t("patients:form.details")} help={t("patients:form.detailsHelp")}>
          <DetailsFields form={form} dobRefused={dobRefused} />
        </SettingsRow>
      </SettingsPanel>
      {children}
      <SettingsPanel>
        <SettingsRow title={t("patients:form.contact")} help={t("patients:form.contactHelp")}>
          <FieldShell
            className="md:col-span-2"
            label={t("patients:form.additionalContact")}
            optionalLabel={t("common:optional")}
            error={err("additionalContact")}
          >
            {(a11y) => (
              <Textarea
                {...a11y}
                rows={2}
                maxLength={ADDITIONAL_CONTACT_MAX}
                placeholder={t("patients:form.additionalContactPlaceholder")}
                {...form.register("additionalContact")}
              />
            )}
          </FieldShell>
        </SettingsRow>
      </SettingsPanel>
    </>
  );
}

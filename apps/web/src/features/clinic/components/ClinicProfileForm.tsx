import {
  type ClinicResponse,
  formatIndianPhone,
  type IndianPhoneE164,
  normalizeIndianPhone,
  UpdateClinicRequest,
} from "@oneswasth/shared";
import type { ReactNode } from "react";
import { type FieldErrors, type UseFormRegister, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { FormProblem } from "../../../components/FormProblem";
import { fieldErrorKey } from "../../../components/field-error";
import { PageBody } from "../../../components/layout/PageBody";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { SaveActions } from "../../../components/SaveActions";
import { Field, FieldShell } from "../../../components/ui/field";
import { Textarea } from "../../../components/ui/textarea";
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
  const save = useUpdateClinic();
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: requestResolver<Values>(UpdateClinicRequest, toRequest(clinic)),
    // The server's copy is the source: after a save the refetched clinic resets the form.
    values: valuesOf(clinic),
  });
  useClearOnEdit(watch, save.reset);

  return (
    <>
      {bar(
        <SaveActions
          form={FORM_ID}
          dirty={isDirty}
          saving={save.isPending}
          saved={save.isSuccess && !isDirty}
          onDiscard={() => {
            save.reset();
            reset();
          }}
        />,
      )}
      <PageBody>
        <form
          id={FORM_ID}
          noValidate
          className="flex flex-col gap-gutter-lg"
          onSubmit={handleSubmit((v) => save.mutate(toRequest(clinic)(v) as UpdateClinicRequest))}
        >
          <FormProblem error={save.error} onReload={onReload} />
          <ProfileFields register={register} errors={errors} />
        </form>
      </PageBody>
    </>
  );
}

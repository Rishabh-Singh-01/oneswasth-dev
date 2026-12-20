import { type DoctorDetail, UpdateDoctorRequest } from "@oneswasth/shared";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { FormProblem } from "../../../components/FormProblem";
import { validationKey } from "../../../components/field-error";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardFooter, CardHeader, CardTitle } from "../../../components/ui/card";
import { Field, FieldShell } from "../../../components/ui/field";
import { Select } from "../../../components/ui/select";
import { changedFields, requestResolver } from "../../../lib/form";
import { useUpdateDoctor } from "../api";

type Values = Record<"specialization" | "registrationNumber" | "room" | "slotMinutes", string>;
const SLOTS = [5, 10, 15, 20, 30, 45, 60];

const valuesOf = (d: DoctorDetail): Values => ({
  specialization: d.specialization ?? "",
  registrationNumber: d.registrationNumber ?? "",
  room: d.room ?? "",
  slotMinutes: String(d.slotMinutes),
});

const toRequest = (d: DoctorDetail) => (v: Values) => {
  const { slotMinutes, ...texts } = v;
  const { slotMinutes: _, ...before } = valuesOf(d);
  return {
    expectedVersion: d.version,
    ...changedFields(texts, before),
    ...(Number(slotMinutes) !== d.slotMinutes ? { slotMinutes: Number(slotMinutes) } : {}),
  };
};

/** Specialization, registration number, room and appointment length (`PATCH /v1/doctors/:id`). */
export function DoctorProfileForm({
  doctor,
  onReload,
}: {
  doctor: DoctorDetail;
  onReload: () => void;
}) {
  const { t } = useTranslation(["staff", "common", "errors", "clinic"]);
  const save = useUpdateDoctor(doctor.id);
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: requestResolver<Values>(UpdateDoctorRequest, toRequest(doctor)),
    values: valuesOf(doctor),
  });
  const err = (f: keyof Values) => (errors[f] ? t(validationKey(errors[f]?.message)) : undefined);
  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) => save.mutate(toRequest(doctor)(v) as UpdateDoctorRequest))}
    >
      <Card>
        <CardHeader>
          <CardTitle>{t("staff:doctor.profileTitle")}</CardTitle>
        </CardHeader>
        <CardBody className="grid gap-gutter-lg sm:grid-cols-2">
          <Field
            label={t("staff:doctor.specialization")}
            error={err("specialization")}
            {...register("specialization")}
          />
          <Field
            label={t("staff:doctor.registration")}
            error={err("registrationNumber")}
            {...register("registrationNumber")}
          />
          <Field label={t("staff:doctor.room")} error={err("room")} {...register("room")} />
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
        </CardBody>
        <CardFooter>
          {save.isSuccess && !isDirty ? (
            <Alert variant="success" className="mr-auto">
              {t("common:saved")}
            </Alert>
          ) : null}
          <FormProblem error={save.error} onReload={onReload} />
          <Button type="submit" disabled={!isDirty || save.isPending}>
            {save.isPending ? t("common:saving") : t("common:save")}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}

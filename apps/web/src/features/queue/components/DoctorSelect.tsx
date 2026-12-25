import type { DoctorQueue } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { FieldShell } from "../../../components/ui/field";
import { Select } from "../../../components/ui/select";
import { takesPatients } from "../board";

/** Picks the doctor whose queue a patient joins. Who takes no patients is shown but not offered. */
export function DoctorSelect({
  label,
  doctors,
  value,
  onChange,
  error,
  optional = false,
}: {
  label: string;
  doctors: readonly DoctorQueue[];
  value: string;
  onChange: (doctorId: string) => void;
  error?: string | undefined;
  optional?: boolean;
}) {
  const { t } = useTranslation(["queue", "common"]);
  return (
    <FieldShell
      label={label}
      required={!optional}
      optionalLabel={optional ? t("common:optional") : undefined}
      error={error}
    >
      {(a11y) => (
        <Select {...a11y} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t("queue:add.chooseDoctor")}</option>
          {doctors
            .filter((d) => d.isActive)
            .map((d) => (
              <option
                key={d.doctorId}
                value={d.doctorId}
                disabled={!(optional || takesPatients(d))}
              >
                {t("queue:add.doctorOption", {
                  name: d.fullName,
                  status: t(`queue:availability.${d.availability.status}`),
                  count: d.waiting.length,
                })}
              </option>
            ))}
        </Select>
      )}
    </FieldShell>
  );
}

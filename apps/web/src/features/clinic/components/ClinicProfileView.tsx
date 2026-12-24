import { type ClinicResponse, formatIndianPhone } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Detail, DetailsCard, Value } from "./ClinicDetails";

/** The clinic's profile, read-only (for doctors and receptionists). */
export function ClinicProfileView({ clinic }: { clinic: ClinicResponse }) {
  const { t } = useTranslation("clinic");
  return (
    <DetailsCard title={t("profile.title")}>
      <Detail label={t("profile.name")}>
        <Value value={clinic.name} />
      </Detail>
      <Detail label={t("profile.city")}>
        <Value value={clinic.city} />
      </Detail>
      <Detail label={t("profile.address")} className="sm:col-span-2">
        <Value value={clinic.address} />
      </Detail>
      <Detail label={t("profile.phone")} tabular>
        <Value value={clinic.primaryPhoneE164 && formatIndianPhone(clinic.primaryPhoneE164)} />
      </Detail>
      <Detail label={t("profile.email")}>
        <Value value={clinic.email} />
      </Detail>
    </DetailsCard>
  );
}

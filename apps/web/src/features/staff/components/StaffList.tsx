import type { DoctorSummary, ReceptionistSummary } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "../../../components/ui/badge";
import { Card, CardHeader, CardRow, CardTitle } from "../../../components/ui/card";

type Person = { id: string; name: string; details: string };

/** The people who work at the clinic, read-only: active doctors, then the receptionist. */
export function StaffList({
  doctors,
  receptionists,
}: {
  doctors: DoctorSummary[];
  receptionists: ReceptionistSummary[];
}) {
  const { t } = useTranslation("staff");
  const owner = t("doctors.ownerChip");
  const people: Person[] = [
    ...doctors
      .filter((d) => d.status === "active")
      .map((d) => ({
        id: d.id,
        name: d.fullName,
        details: [d.specialization, d.room, d.roles.includes("owner") ? owner : undefined]
          .filter(Boolean)
          .join(" · "),
      })),
    ...receptionists
      .filter((r) => r.status === "active")
      .map((r) => ({ id: r.id, name: r.fullName, details: t("staffList.receptionist") })),
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("staffList.title")}</CardTitle>
      </CardHeader>
      {people.map((p) => (
        <CardRow key={p.id}>
          <div>
            <p className="font-title text-title-md">{p.name}</p>
            {p.details ? <p className="text-body-sm text-on-surface-variant">{p.details}</p> : null}
          </div>
          <Badge variant="success">{t("status.active")}</Badge>
        </CardRow>
      ))}
    </Card>
  );
}

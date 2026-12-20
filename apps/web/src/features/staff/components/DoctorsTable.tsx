import type { DoctorSummary } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";

/** The clinic's doctors; each row opens the doctor's profile and schedule. */
export function DoctorsTable({
  doctors,
  readOnly = false,
}: {
  doctors: DoctorSummary[];
  readOnly?: boolean;
}) {
  const { t } = useTranslation("staff");
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("doctors.name")}</TableHead>
          <TableHead>{t("doctors.specialization")}</TableHead>
          <TableHead>{t("doctors.room")}</TableHead>
          <TableHead>{t("doctors.status")}</TableHead>
          {readOnly ? null : (
            <TableHead>
              <span className="sr-only">{t("doctors.edit")}</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {doctors.map((d) => (
          <TableRow key={d.id}>
            <TableCell>
              <div className="flex items-center gap-gutter-md">
                <Avatar size="sm" name={d.fullName} />
                <span className="font-label text-label-lg">{d.fullName}</span>
                {d.roles.includes("owner") ? (
                  <Badge variant="secondary">{t("doctors.ownerChip")}</Badge>
                ) : null}
              </div>
            </TableCell>
            <TableCell>{d.specialization}</TableCell>
            <TableCell>{d.room}</TableCell>
            <TableCell>
              <Badge variant={d.status === "active" ? "success" : "neutral"} dot>
                {t(`status.${d.status}`)}
              </Badge>
            </TableCell>
            {readOnly ? null : (
              <TableCell className="text-right">
                <Button asChild size="sm" variant="secondary">
                  <Link
                    to={`/setup/doctors/${d.id}`}
                    aria-label={`${t("doctors.edit")}: ${d.fullName}`}
                  >
                    {t("doctors.edit")}
                  </Link>
                </Button>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

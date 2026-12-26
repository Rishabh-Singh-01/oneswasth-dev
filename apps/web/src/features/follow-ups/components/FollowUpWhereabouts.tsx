import type { FollowUp } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Badge } from "../../../components/ui/badge";
import { useClinicTime } from "../../auth";
import { bookingOf, openVisitOf } from "../follow-up";

/** The patient is already here for it, or is expected at a time; otherwise nothing. */
export function FollowUpWhereabouts({ followUp }: { followUp: FollowUp }) {
  const { t } = useTranslation("followUps");
  const { dateTime } = useClinicTime();
  if (followUp.status !== "active") {
    return null;
  }
  const visit = openVisitOf(followUp);
  if (visit) {
    return (
      <Link to={`/visits/${visit.id}`}>
        <Badge variant="info" dot>
          {t("row.here")}
        </Badge>
      </Link>
    );
  }
  const booking = bookingOf(followUp);
  return booking ? (
    <Badge variant="secondary" icon="event_available" className="tabular">
      {t("row.booked", { when: dateTime(booking.startsAt) })}
    </Badge>
  ) : null;
}

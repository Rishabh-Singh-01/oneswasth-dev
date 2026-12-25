import type { QueueVisit } from "@oneswasth/shared";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { useVisitText } from "../use-visit-text";

/** The patient cell of every queue table; the name opens the profile. */
export function VisitPatient({
  visit,
  showReason = false,
}: {
  visit: QueueVisit;
  /** Only on the doctor's own screen: reception's stands on the front desk. */
  showReason?: boolean;
}) {
  const text = useVisitText();
  const { patient, reason } = visit;
  return (
    <div className="flex items-center gap-gutter-md">
      <Avatar name={patient.fullName} size="sm" tone="soft" />
      <div className="min-w-0">
        <Link
          to={`/patients/${patient.id}`}
          className="font-semibold text-on-surface hover:text-primary"
        >
          {patient.fullName}
        </Link>
        <p className="text-body-sm text-on-surface-variant tabular">{text.facts(visit)}</p>
        {showReason && reason ? (
          <p className="max-w-80 truncate text-body-sm text-on-surface-variant" title={reason}>
            {reason}
          </p>
        ) : null}
      </div>
    </div>
  );
}

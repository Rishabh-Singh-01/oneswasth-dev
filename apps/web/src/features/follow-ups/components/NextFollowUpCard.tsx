import type { FollowUp } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { DueStateBadge } from "../../../components/DueStateBadge";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
import { useClinicTime } from "../../auth";
import { FollowUpReminder } from "./FollowUpReminder";
import { FollowUpText } from "./FollowUpText";
import { FollowUpWhereabouts } from "./FollowUpWhereabouts";

/** The follow-up that is due first, on the profile's overview. */
export function NextFollowUpCard({ followUp }: { followUp: FollowUp }) {
  const { t } = useTranslation("followUps");
  const { date } = useClinicTime();
  return (
    <Card>
      <CardHeader
        actions={followUp.dueState ? <DueStateBadge state={followUp.dueState} /> : undefined}
      >
        <h2 className="flex items-center gap-gutter-md font-title text-title-sm">
          <Icon name="event_repeat" className="text-primary" />
          {t("next.title")}
        </h2>
      </CardHeader>
      <CardBody className="flex flex-col items-start gap-gutter-md">
        <p className="text-body-sm text-on-surface-variant tabular">
          {t("next.dueOn", { date: date(followUp.dueDate) })}
        </p>
        <FollowUpText followUp={followUp} />
        <FollowUpReminder followUp={followUp} />
        <FollowUpWhereabouts followUp={followUp} />
        <Button asChild variant="secondary" size="sm">
          <Link to="?tab=followUps" replace>
            {t("next.all")}
            <Icon name="arrow_forward" size="md" />
          </Link>
        </Button>
      </CardBody>
    </Card>
  );
}

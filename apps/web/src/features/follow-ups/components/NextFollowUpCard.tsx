import type { FollowUp } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { DueStateBadge } from "../../../components/DueStateBadge";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
import { FollowUpReminder } from "./FollowUpReminder";
import { FollowUpText } from "./FollowUpText";
import { FollowUpWhereabouts } from "./FollowUpWhereabouts";

/** The follow-up that is due first, on the profile's overview. */
export function NextFollowUpCard({ followUp }: { followUp: FollowUp }) {
  const { t } = useTranslation("followUps");
  return (
    <Card>
      <CardHeader
        actions={followUp.dueState ? <DueStateBadge state={followUp.dueState} /> : undefined}
      >
        <h2 className="flex items-center gap-gutter-md font-title text-title-sm">
          <Icon name="event_repeat" className="text-warning" />
          {t("next.title")}
        </h2>
      </CardHeader>
      <CardBody className="flex flex-col items-start gap-gutter-md">
        <FollowUpText followUp={followUp} withDue />
        <FollowUpReminder followUp={followUp} />
        <FollowUpWhereabouts followUp={followUp} />
        <Button asChild variant="ghost" size="sm" className="-ml-gutter-md">
          <Link to="?tab=followUps" replace>
            {t("next.all")}
            <Icon name="arrow_forward" size="md" />
          </Link>
        </Button>
      </CardBody>
    </Card>
  );
}

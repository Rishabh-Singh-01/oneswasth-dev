import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { QueryState } from "../../../components/QueryState";
import { Alert } from "../../../components/ui/alert";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardRow, CardTitle } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
import { useSetup } from "../api";

/** Where each checklist item is fixed; the owner account is done by OneSwasth, so no link. */
const PAGE = {
  clinic_profile: "/setup/profile",
  owner_account: undefined,
  doctor: "/setup/doctors",
  receptionist: "/setup/receptionists",
  clinic_hours: "/setup/hours",
} as const;

/** The five things that must be done before OneSwasth can activate the clinic. */
export function SetupChecklist() {
  const { t } = useTranslation("clinic");
  const query = useSetup();
  return (
    <QueryState query={query}>
      {(setup) => (
        <Card>
          <CardHeader
            actions={
              <Badge
                variant={setup.status === "active" || setup.isComplete ? "success" : "warning"}
                dot
              >
                {t(`setup.status.${setup.status}`)}
              </Badge>
            }
          >
            <CardTitle>{t("setup.checklistTitle")}</CardTitle>
            <CardDescription>{t("setup.checklistHelp")}</CardDescription>
          </CardHeader>
          {setup.items.map(({ item, done }) => {
            const page = PAGE[item];
            return (
              <CardRow key={item}>
                <div className="flex items-center gap-gutter-md">
                  <Icon
                    name={done ? "check_circle" : "radio_button_unchecked"}
                    className={done ? "text-success" : "text-on-surface-variant"}
                  />
                  <p className="font-label text-label-lg">{t(`setup.items.${item}`)}</p>
                </div>
                <div className="flex items-center gap-gutter-md">
                  <span className="text-body-sm text-on-surface-variant">
                    {done ? t("setup.done") : t("setup.todo")}
                  </span>
                  {page && !done ? (
                    <Button asChild size="sm" variant="secondary">
                      <Link to={page}>{t("setup.open")}</Link>
                    </Button>
                  ) : null}
                </div>
              </CardRow>
            );
          })}
          {setup.isComplete ? (
            <div className="p-gutter-xl">
              <Alert variant="success">{t("setup.complete")}</Alert>
            </div>
          ) : null}
        </Card>
      )}
    </QueryState>
  );
}

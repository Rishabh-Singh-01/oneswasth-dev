import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { Button } from "../../components/ui/button";
import { useMe } from "../../features/auth";
import {
  ActivationSupportDialog,
  ClinicStatusBadge,
  SetupChecklist,
  useClinic,
} from "../../features/clinic";
import { SummaryStats } from "./SummaryStats";

export function SetupSummaryPage() {
  const { t } = useTranslation("clinic");
  const clinicName = useMe().data?.clinic.name ?? "";
  const city = useClinic().data?.city;
  const [support, setSupport] = useState(false);
  return (
    <>
      <CommandBar
        title={t("setup.title")}
        status={<ClinicStatusBadge />}
        meta={[clinicName, city].filter(Boolean).join(", ")}
        actions={
          <Button
            size="sm"
            variant="secondary"
            leadingIcon="support_agent"
            onClick={() => setSupport(true)}
          >
            {t("setup.contactSupport")}
          </Button>
        }
      />
      <PageBody>
        <SetupChecklist onSupport={() => setSupport(true)}>
          <SummaryStats />
        </SetupChecklist>
      </PageBody>
      <ActivationSupportDialog open={support} onOpenChange={setSupport} />
    </>
  );
}

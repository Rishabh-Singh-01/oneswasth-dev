import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { ClinicStatusBadge, ContactForm, useClinic } from "../../features/clinic";

export function ContactPage() {
  const { t } = useTranslation("clinic");
  const clinic = useClinic();
  const bar = (actions?: ReactNode) => (
    <CommandBar
      title={t("contact.title")}
      status={<ClinicStatusBadge />}
      meta={t("contact.meta")}
      actions={actions}
    />
  );
  if (clinic.data) {
    return <ContactForm clinic={clinic.data} bar={bar} onReload={() => void clinic.refetch()} />;
  }
  return (
    <>
      {bar()}
      <PageBody>
        <QueryState query={clinic}>{() => null}</QueryState>
      </PageBody>
    </>
  );
}

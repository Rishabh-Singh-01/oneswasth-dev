import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { QueryState } from "../../components/QueryState";
import { ContactForm, useClinic } from "../../features/clinic";

export function ContactPage() {
  const { t } = useTranslation("clinic");
  const clinic = useClinic();
  return (
    <>
      <PageHeader title={t("contact.title")} description={t("contact.description")} />
      <PageBody width="settings">
        <QueryState query={clinic}>
          {(c) => <ContactForm clinic={c} onReload={() => void clinic.refetch()} />}
        </QueryState>
      </PageBody>
    </>
  );
}

import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { Card } from "../../components/ui/card";
import { EmptyState } from "../../components/ui/empty-state";

/** Placeholder for a nav item whose feature ships in a later phase. */
export function ComingSoon({ title }: { title: string }) {
  const { t } = useTranslation("nav");
  return (
    <>
      <PageHeader title={title} />
      <PageBody>
        <Card>
          <EmptyState
            icon="construction"
            title={t("comingSoon.title")}
            body={t("comingSoon.body")}
          />
        </Card>
      </PageBody>
    </>
  );
}

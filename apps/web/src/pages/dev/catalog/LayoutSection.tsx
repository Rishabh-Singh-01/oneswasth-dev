import { useTranslation } from "react-i18next";
import { Logo } from "../../../components/Logo";
import { PageBody } from "../../../components/layout/PageBody";
import { PageHeader } from "../../../components/layout/PageHeader";
import { SideNav } from "../../../components/layout/SideNav";
import { SideNavFooter } from "../../../components/layout/SideNavFooter";
import { SideNavHeader } from "../../../components/layout/SideNavHeader";
import { SideNavItem } from "../../../components/layout/SideNavItem";
import { UserBlock } from "../../../components/layout/UserBlock";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Sample, Section } from "./Section";

export function LayoutSection() {
  const { t } = useTranslation("dev");
  return (
    <Section id="layout" title={t("layout.title")} note={t("layout.note")}>
      <Sample label={t("layout.sideNav")}>
        <div className="flex overflow-hidden rounded-lg border border-outline-variant">
          <SideNav
            label={t("layout.sideNav")}
            className="lg:w-rail"
            header={
              <SideNavHeader
                logo={<Logo />}
                subtitle={t("layout.clinic")}
                badge={<Badge variant="info">{t("layout.role")}</Badge>}
              />
            }
            footer={
              <SideNavFooter>
                <UserBlock name={t("misc.person")} subtitle={t("layout.role")} />
              </SideNavFooter>
            }
          >
            <SideNavItem href="#layout" icon="dashboard" aria-current="page">
              {t("layout.itemActive")}
            </SideNavItem>
            <SideNavItem href="#layout" icon="format_list_numbered" count={4}>
              {t("layout.itemCount")}
            </SideNavItem>
            <SideNavItem href="#layout" icon="event_repeat" count={2} countVariant="warning">
              {t("layout.itemWarning")}
            </SideNavItem>
          </SideNav>
        </div>
      </Sample>
      <Sample label={t("layout.pageHeader")}>
        <div className="overflow-hidden rounded-lg border border-outline-variant bg-surface">
          <PageHeader
            title={t("layout.pageTitle")}
            description={t("layout.pageDescription")}
            status={
              <Badge variant="success" dot>
                {t("layout.status")}
              </Badge>
            }
            actions={<Button variant="secondary">{t("layout.action")}</Button>}
          />
          <PageBody width="narrow" className="pb-gutter-xl">
            <p className="text-body-md text-on-surface-variant">{t("layout.pageBody")}</p>
          </PageBody>
        </div>
      </Sample>
    </Section>
  );
}

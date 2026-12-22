import type { MeResponse } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { CommandBar } from "../../components/layout/CommandBar";
import { Badge } from "../../components/ui/badge";
import { TabItem, Tabs } from "../../components/ui/tabs";
import { ProfileDetailsForm } from "../../features/account";
import { roleLabel, useMe } from "../../features/auth";
import { AccessPanel, PasswordPanel } from "./ProfilePanels";

const TABS = ["profile", "password", "access"] as const;
type Tab = (typeof TABS)[number];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t === v);

function ProfileBar({
  me,
  tab,
  actions,
  dirty,
}: {
  me: MeResponse;
  tab: Tab;
  actions: ReactNode;
  dirty: boolean;
}) {
  const { t } = useTranslation(["profile", "nav", "common"]);
  const role = t(`nav:roles.${roleLabel(me.roles)}`);
  return (
    <CommandBar
      monogram={me.user.fullName}
      title={me.user.fullName}
      status={
        <Badge variant="success" dot>
          {t("profile:active")}
        </Badge>
      }
      meta={t("profile:roleAt", { role, clinic: me.clinic.name })}
      actions={actions}
      tabs={
        <Tabs aria-label={t("profile:tabs.label")}>
          {TABS.map((id) => (
            <TabItem
              key={id}
              asChild
              active={id === tab}
              dirtyLabel={id === "profile" && dirty ? t("common:unsaved") : undefined}
            >
              <Link to={`?tab=${id}`} replace>
                {t(`profile:tabs.${id}`)}
              </Link>
            </TabItem>
          ))}
        </Tabs>
      }
    />
  );
}

export function ProfilePage() {
  const me = useMe().data;
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab = isTab(requested) ? requested : "profile";
  // A new key empties the password form after a successful change.
  const [changes, setChanges] = useState(0);
  if (!me) {
    return null;
  }
  return (
    <ProfileDetailsForm
      me={me}
      hidden={tab !== "profile"}
      onInvalid={() => setParams({ tab: "profile" }, { replace: true })}
      bar={(actions, dirty) => <ProfileBar me={me} tab={tab} actions={actions} dirty={dirty} />}
    >
      <div hidden={tab !== "password"}>
        <PasswordPanel key={changes} changed={changes > 0} onDone={() => setChanges(changes + 1)} />
      </div>
      <div hidden={tab !== "access"}>
        <AccessPanel me={me} />
      </div>
    </ProfileDetailsForm>
  );
}

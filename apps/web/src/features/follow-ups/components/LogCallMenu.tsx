import { CallOutcome, type FollowUp } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { Menu, MenuItem } from "../../../components/ui/menu";
import type { FollowUpActions } from "../use-follow-up-actions";

/** Notes what came of a phone call. It changes nothing else. */
export function LogCallMenu({
  followUp,
  actions,
}: {
  followUp: FollowUp;
  actions: FollowUpActions;
}) {
  const { t } = useTranslation("followUps");
  const label = t("actions.logCall");
  return (
    <Menu
      trigger={
        <Button
          variant="ghost"
          size="xs"
          trailingIcon="expand_more"
          disabled={actions.offline || actions.busy}
          aria-label={t("actions.named", { action: label, name: followUp.patient.fullName })}
        >
          {label}
        </Button>
      }
    >
      {CallOutcome.options.map((outcome) => (
        <MenuItem key={outcome} onSelect={() => actions.logCall(followUp, outcome)}>
          {t(`call.${outcome}`)}
        </MenuItem>
      ))}
    </Menu>
  );
}

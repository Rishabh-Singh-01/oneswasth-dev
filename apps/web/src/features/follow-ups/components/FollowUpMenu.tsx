import { canReopenFollowUp, type FollowUp } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { IconButton } from "../../../components/ui/icon-button";
import { Menu, MenuItem } from "../../../components/ui/menu";
import type { FollowUpActions } from "../use-follow-up-actions";

/** The less usual actions on a follow-up; nothing when there are none. */
export function FollowUpMenu({
  followUp,
  actions,
  ownDoctorId,
  onEdit,
  onOpenProfile,
  onCancel,
}: {
  followUp: FollowUp;
  actions: FollowUpActions;
  /** Set for a doctor, who can take one that nobody has. */
  ownDoctorId?: string | undefined;
  /** Left out where Edit is a button of its own. */
  onEdit?: (() => void) | undefined;
  /** Left out where Open profile is a button, or the profile is already open. */
  onOpenProfile?: (() => void) | undefined;
  onCancel: () => void;
}) {
  const { t } = useTranslation("followUps");
  const isActive = followUp.status === "active";
  if (!(isActive || canReopenFollowUp(followUp))) {
    return null;
  }
  const canTake = ownDoctorId !== undefined && !followUp.assignedDoctorId;
  return (
    <Menu
      trigger={
        <IconButton
          icon="more_horiz"
          size="sm"
          disabled={actions.offline || actions.busy}
          label={t("actions.named", {
            action: t("actions.more"),
            name: followUp.patient.fullName,
          })}
        />
      }
    >
      {isActive ? (
        <>
          {onEdit ? (
            <MenuItem icon="edit" onSelect={onEdit}>
              {t("actions.edit")}
            </MenuItem>
          ) : null}
          {canTake ? (
            <MenuItem icon="how_to_reg" onSelect={() => actions.assignTo(followUp, ownDoctorId)}>
              {t("actions.assignToMe")}
            </MenuItem>
          ) : null}
          <MenuItem icon="check_circle" onSelect={() => actions.complete(followUp)}>
            {t("actions.complete")}
          </MenuItem>
          {onOpenProfile ? (
            <MenuItem icon="folder_shared" onSelect={onOpenProfile}>
              {t("actions.openProfile")}
            </MenuItem>
          ) : null}
          <MenuItem icon="event_busy" danger onSelect={onCancel}>
            {t("actions.cancel")}
          </MenuItem>
        </>
      ) : (
        <MenuItem icon="history" onSelect={() => actions.reopen(followUp)}>
          {t("actions.reopen")}
        </MenuItem>
      )}
    </Menu>
  );
}

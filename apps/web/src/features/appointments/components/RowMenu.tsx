import { useTranslation } from "react-i18next";
import { IconButton } from "../../../components/ui/icon-button";
import { Menu, MenuItem } from "../../../components/ui/menu";
import { menuOf } from "../appointment-list";
import type { RowActionsProps } from "../row-actions";

const ICON = { noShow: "person_off", restore: "history", cancel: "event_busy" } as const;

/** The less usual actions on an appointment; nothing when there are none. */
export function RowMenu({ appointment, today, now, actions, open }: RowActionsProps) {
  const { t } = useTranslation("appointments");
  const items = menuOf(appointment, { today, now });
  if (items.length === 0) {
    return null;
  }
  const label = {
    noShow: t("actions.noShow"),
    restore: t(appointment.status === "arrived" ? "actions.undoArrival" : "actions.restore"),
    cancel: t("actions.cancel"),
  };
  const run = {
    noShow: () => actions.noShow(appointment),
    restore: () => actions.restore(appointment),
    cancel: () => open("cancel", appointment),
  };
  return (
    <Menu
      trigger={
        <IconButton
          icon="more_horiz"
          size="sm"
          disabled={actions.offline || actions.busy}
          label={t("actions.named", {
            action: t("actions.more"),
            name: appointment.patient.fullName,
          })}
        />
      }
    >
      {items.map((item) => (
        <MenuItem key={item} icon={ICON[item]} danger={item === "cancel"} onSelect={run[item]}>
          {label[item]}
        </MenuItem>
      ))}
    </Menu>
  );
}

import { type ComponentProps, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { useOffline } from "../../../lib/realtime";
import type { FollowUpOptions } from "../follow-up-form";
import {
  CreateFollowUpDialog,
  type FindFollowUpPatient,
  type FollowUpStart,
} from "./CreateFollowUpDialog";

/** Opens the form for a new follow-up. */
export function CreateFollowUpButton({
  start = {},
  options,
  findPatient,
  label,
  ...button
}: Pick<ComponentProps<typeof Button>, "variant" | "size"> & {
  start?: FollowUpStart;
  options: FollowUpOptions | undefined;
  /** Needed when `start` names no patient. */
  findPatient?: FindFollowUpPatient;
  /** Default: "Create follow-up", which it is called for assistive tech in any case. */
  label?: string;
}) {
  const { t } = useTranslation("followUps");
  const offline = useOffline();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        leadingIcon="add"
        disabled={offline || !options}
        aria-label={t("actions.create")}
        onClick={() => setOpen(true)}
        {...button}
      >
        {label ?? t("actions.create")}
      </Button>
      {open && options ? (
        <CreateFollowUpDialog
          start={start}
          options={options}
          findPatient={findPatient}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

import type { FollowUp } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import type { FollowUpOptions } from "../follow-up-form";
import type { FollowUpActions } from "../use-follow-up-actions";
import { CancelFollowUpDialog } from "./CancelFollowUpDialog";
import { EditFollowUpDialog } from "./EditFollowUpDialog";

export type OpenFollowUpDialog = (kind: "edit" | "cancel", followUp: FollowUp) => void;

/** A list of follow-ups and the dialogs its rows open. */
export function WithFollowUpDialogs({
  followUps,
  options,
  actions,
  children,
}: {
  followUps: readonly FollowUp[];
  /** Editing waits for these. */
  options: FollowUpOptions | undefined;
  actions: FollowUpActions;
  children: (open: OpenFollowUpDialog) => ReactNode;
}) {
  const [picked, setPicked] = useState<{ kind: "edit" | "cancel"; followUp: FollowUp }>();
  const close = () => setPicked(undefined);
  const followUp = followUps.find((f) => f.id === picked?.followUp.id) ?? picked?.followUp;
  return (
    <>
      {children((kind, f) => setPicked({ kind, followUp: f }))}
      {followUp && picked?.kind === "edit" && options ? (
        <EditFollowUpDialog
          key={followUp.id}
          followUp={followUp}
          options={options}
          onClose={close}
        />
      ) : null}
      {followUp && picked?.kind === "cancel" ? (
        <CancelFollowUpDialog followUp={followUp} onCancelled={actions.cancelled} onClose={close} />
      ) : null}
    </>
  );
}

import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Icon } from "../../../components/ui/icon";
import type { DuplicateReview } from "../use-duplicate-review";
import { DuplicatePanel, type MatchAction } from "./DuplicatePanel";

/** The live check's result: the matches, "none found", or that it could not run. */
export function DuplicateCheck({
  review,
  typedName,
  focus,
  matchAction,
}: {
  review: DuplicateReview;
  typedName: string;
  /** The API refused the save because of a match: move to the matches once they are here. */
  focus: boolean;
  matchAction?: MatchAction | undefined;
}) {
  const { t } = useTranslation("patients");
  const { check, probe, panel } = review;
  const ready = focus && !check.isFetching && Boolean(check.data?.items.length);
  useEffect(() => {
    if (ready) {
      panel.current?.focus();
    }
  }, [ready, panel]);
  if (!probe) {
    return null;
  }
  if (check.isError) {
    return <Alert variant="warning">{t("duplicates.failed")}</Alert>;
  }
  if (check.data?.items.length) {
    return (
      <DuplicatePanel
        ref={panel}
        matches={check.data.items}
        typedName={typedName}
        mustAnswer={review.mustAnswer}
        asked={review.asked}
        onDifferent={review.answerDifferent}
        matchAction={matchAction}
      />
    );
  }
  return (
    <p
      role="status"
      className="flex items-center gap-gutter-sm px-gutter-xs text-body-sm text-on-surface-variant"
    >
      {check.data ? (
        <>
          <Icon name="check_circle" size="sm" className="text-success" />
          {t("duplicates.none")}
        </>
      ) : null}
    </p>
  );
}

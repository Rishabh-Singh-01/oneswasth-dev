import type { PatientMatch } from "@oneswasth/shared";
import type { ReactNode, Ref } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";
import { IdChip } from "../../../components/ui/id-chip";
import { cn } from "../../../lib/utils";
import { usePatientText } from "../use-patient-text";
import { Mark, Marked } from "./Marked";

export type MatchAction = (match: PatientMatch) => ReactNode;

function Match({
  match,
  typedName,
  action,
}: {
  match: PatientMatch;
  typedName: string;
  action?: MatchAction | undefined;
}) {
  const { t } = useTranslation("patients");
  const text = usePatientText();
  const about = text.ageGender(match);
  const mobile = text.mobile(match);
  return (
    <li className="flex flex-wrap items-center gap-gutter-md px-gutter-xl py-gutter-md">
      <Avatar name={match.fullName} tone="soft" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-gutter-sm">
          <span className="font-semibold">
            <Marked text={match.fullName} typed={typedName} />
          </span>
          <IdChip>{text.number(match)}</IdChip>
          {match.reasons.map((r) => (
            <Badge key={r} variant={match.likelySame ? "warning" : "neutral"}>
              {t(`duplicates.reasons.${r}`)}
            </Badge>
          ))}
        </p>
        <p className="text-body-sm text-on-surface-variant tabular">
          {about}
          {about && mobile ? " · " : null}
          {/* Only a complete mobile is compared, so all of it matched or none. */}
          {mobile && match.reasons.includes("mobile") ? <Mark>{mobile}</Mark> : mobile}
        </p>
      </div>
      {/* A new tab, so looking at a match does not throw away what is typed here. */}
      <Button asChild variant="secondary" size="sm">
        <Link
          to={`/patients/${match.id}`}
          target="_blank"
          rel="noopener"
          aria-label={`${t("list.open")}: ${match.fullName}`}
        >
          {t("list.open")}
          <Icon name="open_in_new" size="md" />
        </Link>
      </Button>
      {action?.(match)}
    </li>
  );
}

/**
 * Existing patients who may be the person being registered. It never blocks: a likely same person
 * asks for one deliberate "different person", anything weaker is only a hint.
 */
export function DuplicatePanel({
  matches,
  typedName,
  mustAnswer,
  asked,
  onDifferent,
  matchAction,
  ref,
}: {
  matches: PatientMatch[];
  /** The name in the form, to mark what matched. */
  typedName: string;
  /** A match looks like the same person, and nobody has said it is someone else yet. */
  mustAnswer: boolean;
  /** Someone tried to register without answering. */
  asked: boolean;
  onDifferent: () => void;
  /** E.g. Use this patient. */
  matchAction?: MatchAction | undefined;
  ref?: Ref<HTMLElement>;
}) {
  const { t } = useTranslation("patients");
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="possible-duplicates"
      className={cn(
        "overflow-hidden rounded-xl border bg-surface-container-lowest shadow-panel",
        mustAnswer ? "border-warning/30" : "border-outline-variant",
      )}
    >
      <div
        className={cn(
          "flex items-start gap-gutter-md px-gutter-xl py-gutter-md",
          mustAnswer
            ? "bg-warning-container text-on-warning-container"
            : "bg-surface-container-low text-on-surface",
        )}
      >
        <Icon
          name="person_search"
          className={mustAnswer ? "text-warning" : "text-on-surface-variant"}
        />
        <div>
          <h2 id="possible-duplicates" className="font-semibold">
            {mustAnswer
              ? t("duplicates.likelyTitle")
              : t("duplicates.title", { count: matches.length })}
          </h2>
          <p className="text-body-sm">
            {t(mustAnswer ? "duplicates.likelyHelp" : "duplicates.help")}
          </p>
        </div>
      </div>
      <ul className="divide-y divide-outline-variant">
        {matches.map((m) => (
          <Match key={m.id} match={m} typedName={typedName} action={matchAction} />
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-outline-variant px-gutter-xl py-gutter-md text-body-sm text-on-surface-variant">
        {mustAnswer ? (
          <>
            <p role="alert" className="font-semibold text-error">
              {asked ? t("duplicates.askFirst") : null}
            </p>
            <Button type="button" variant="secondary" size="sm" onClick={onDifferent}>
              {t("duplicates.different")}
            </Button>
          </>
        ) : (
          <p className="flex items-center gap-gutter-md">
            <Icon name="info" size="sm" />
            {t("duplicates.carryOn")}
          </p>
        )}
      </div>
    </section>
  );
}

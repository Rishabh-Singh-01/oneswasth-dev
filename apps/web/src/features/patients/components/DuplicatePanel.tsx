import type { PatientMatch } from "@oneswasth/shared";
import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";
import { cn } from "../../../lib/utils";
import { usePatientText } from "../use-patient-text";

function Match({ match }: { match: PatientMatch }) {
  const { t } = useTranslation("patients");
  const text = usePatientText();
  return (
    <li className="flex flex-wrap items-center gap-gutter-md px-gutter-xl py-gutter-md">
      <Avatar name={match.fullName} tone="soft" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-gutter-sm">
          <span className="font-semibold">{match.fullName}</span>
          {match.reasons.map((r) => (
            <Badge key={r} variant={match.likelySame ? "warning" : "neutral"}>
              {t(`duplicates.reasons.${r}`)}
            </Badge>
          ))}
        </p>
        <p className="text-body-sm text-on-surface-variant tabular">
          {[text.number(match), text.facts(match)].filter(Boolean).join(" · ")}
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
    </li>
  );
}

/**
 * Existing patients who may be the person being registered. It never blocks: a likely same person
 * asks for one deliberate "different person", anything weaker is only a hint.
 */
export function DuplicatePanel({
  matches,
  mustAnswer,
  asked,
  onDifferent,
  ref,
}: {
  matches: PatientMatch[];
  /** A match looks like the same person, and nobody has said it is someone else yet. */
  mustAnswer: boolean;
  /** Someone tried to register without answering. */
  asked: boolean;
  onDifferent: () => void;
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
          <Match key={m.id} match={m} />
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
          <p>{t("duplicates.carryOn")}</p>
        )}
      </div>
    </section>
  );
}

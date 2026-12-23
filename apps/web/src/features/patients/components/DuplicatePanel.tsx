import type { PatientMatch } from "@oneswasth/shared";
import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";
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
            <Badge key={r} variant="warning">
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

/** Existing patients who may be the person being registered. It informs; it never blocks. */
export function DuplicatePanel({
  matches,
  ref,
}: {
  matches: PatientMatch[];
  ref?: Ref<HTMLElement>;
}) {
  const { t } = useTranslation("patients");
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="possible-duplicates"
      className="overflow-hidden rounded-xl border border-warning/30 bg-surface-container-lowest shadow-panel"
    >
      <div className="flex items-start gap-gutter-md bg-warning-container px-gutter-xl py-gutter-md text-on-warning-container">
        <Icon name="person_search" className="text-warning" />
        <div>
          <h2 id="possible-duplicates" className="font-semibold">
            {t("duplicates.title", { count: matches.length })}
          </h2>
          <p className="text-body-sm">{t("duplicates.help")}</p>
        </div>
      </div>
      <ul className="divide-y divide-outline-variant">
        {matches.map((m) => (
          <Match key={m.id} match={m} />
        ))}
      </ul>
      <p className="border-t border-outline-variant px-gutter-xl py-gutter-md text-body-sm text-on-surface-variant">
        {t("duplicates.carryOn")}
      </p>
    </section>
  );
}

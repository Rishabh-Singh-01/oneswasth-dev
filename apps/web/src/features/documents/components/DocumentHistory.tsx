import { type DocumentEvent, formatVisitNumber } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { useClinicTime } from "../../auth";

type Facts = NonNullable<DocumentEvent["from"]>;

/** What was changed on a document, by whom and when. */
export function DocumentHistory({ events }: { events: readonly DocumentEvent[] }) {
  const { t } = useTranslation("documents");
  const { date, dateTime } = useClinicTime();
  const valuesOf = (f: Facts) => [
    { field: t("form.type"), value: t(`type.${f.type}`) },
    { field: t("form.name"), value: f.title },
    { field: t("form.date"), value: f.documentDate && date(f.documentDate) },
    {
      field: t("form.visit"),
      value: f.visitNumber === undefined ? undefined : formatVisitNumber(f.visitNumber),
    },
  ];
  const changesOf = ({ from, to }: DocumentEvent): string[] => {
    if (!(from && to)) {
      return [];
    }
    const after = valuesOf(to);
    const none = t("preview.none");
    return valuesOf(from).flatMap(({ field, value }, i) =>
      value === after[i]?.value
        ? []
        : [t("preview.change", { field, from: value ?? none, to: after[i]?.value ?? none })],
    );
  };
  return (
    <section aria-label={t("preview.history")}>
      <h3 className="font-title text-title-sm">{t("preview.history")}</h3>
      <ul className="mt-gutter-sm flex flex-col gap-gutter-sm text-body-sm">
        {events.map((e) => (
          <li key={e.id}>
            <p>
              {t(`preview.${e.kind}`, { name: e.actorName, reason: e.reason })}
              <span className="text-on-surface-variant tabular">{` · ${dateTime(e.at)}`}</span>
            </p>
            {changesOf(e).map((change) => (
              <p key={change} className="wrap-break-word text-on-surface-variant">
                {change}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

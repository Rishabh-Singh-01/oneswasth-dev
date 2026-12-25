import { NOTE_PREVIEW_CHARS, type PatientVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";

/**
 * What a doctor sees of a visit without opening it. Amendments are always mentioned, because one
 * may correct the text shown here.
 */
export function NoteSummary({ visit }: { visit: PatientVisit }) {
  const { t } = useTranslation("visits");
  const { notePreview, noteCount } = visit;
  if (!notePreview) {
    return (
      <p className="wrap-break-word text-body-sm text-on-surface-variant">
        {[visit.reason, t("history.noNotes")].filter(Boolean).join(" · ")}
      </p>
    );
  }
  const isCut = notePreview.length >= NOTE_PREVIEW_CHARS;
  return (
    <div className="text-body-sm">
      <p className="wrap-break-word">{isCut ? `${notePreview}…` : notePreview}</p>
      {noteCount > 1 ? (
        <p className="mt-0.5 font-medium text-primary">
          {t("history.amendments", { count: noteCount - 1 })}
        </p>
      ) : null}
    </div>
  );
}

import type { ConsultationNote } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "../../../components/ui/badge";
import { useClinicTime } from "../use-clinic-time";

/** One signed and dated entry of a visit's notes, as it was written. */
export function NoteEntry({ note }: { note: ConsultationNote }) {
  const { t } = useTranslation("visits");
  const { dateTime } = useClinicTime();
  const isOriginal = note.entryNumber === 1;
  return (
    <article className="rounded-lg border border-outline-variant px-4.5 py-gutter-lg">
      <div className="flex flex-wrap items-center gap-gutter-sm text-label-sm font-normal text-on-surface-variant">
        <Badge variant={isOriginal ? "neutral" : "info"}>
          {t(isOriginal ? "notes.original" : "notes.amendment")}
        </Badge>
        <span className="font-medium text-on-surface">{note.doctorName}</span>
        <time dateTime={note.createdAt} className="tabular">
          {dateTime(note.createdAt)}
        </time>
      </div>
      <p className="mt-gutter-md whitespace-pre-wrap wrap-break-word text-body-md">{note.body}</p>
    </article>
  );
}

import type { VisitDetail } from "@oneswasth/shared";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "../../../components/ui/badge";
import { Card, CardBody, CardDescription, CardHeader } from "../../../components/ui/card";
import { useNoteDraft } from "../use-note-draft";
import { LeaveDialog } from "./LeaveDialog";
import { NoteEditor } from "./NoteEditor";
import { NoteEntry } from "./NoteEntry";

function NoNotes({ visit }: { visit: VisitDetail }) {
  const { t } = useTranslation("visits");
  const notStarted = visit.status === "registered" || visit.status === "waiting";
  return (
    <div className="text-body-md text-on-surface-variant">
      <p>{t("notes.empty")}</p>
      {notStarted ? <p className="text-body-sm">{t("notes.notStarted")}</p> : null}
    </div>
  );
}

type NotesPanelProps = {
  visit: VisitDetail;
  /** Reception reads only. */
  viewOnly: boolean;
  /** The box for an amendment is open. The first note's box is open by itself. */
  amending: boolean;
  onAmendingChange: (amending: boolean) => void;
  /** The API has stored the entry. `message` says so. */
  onSaved: (message: string) => void;
};

/**
 * A visit's notes: the original, then the amendments below it, and the box for the visit's doctor.
 * Text in the box survives everything that happens to the visit meanwhile.
 */
export function NotesPanel(props: NotesPanelProps) {
  const { visit, viewOnly, amending, onAmendingChange, onSaved } = props;
  const { t } = useTranslation("visits");
  const headingId = useId();
  const draft = useNoteDraft(visit.id);
  const [original, ...amendments] = visit.notes;
  const kind = original ? "amendment" : "note";
  const writing = draft.dirty || (visit.canAddNote && (amending || !original));
  const closed = draft.dirty && !visit.canAddNote;
  const close = () => {
    draft.clear();
    onAmendingChange(false);
  };
  const save = () =>
    draft.save(() => {
      onAmendingChange(false);
      onSaved(t(original ? "notes.amendmentSaved" : "notes.noteSaved"));
    });
  return (
    <Card>
      <section aria-labelledby={headingId}>
        <CardHeader
          actions={
            viewOnly ? (
              <Badge variant="outline" icon="visibility">
                {t("notes.viewOnly")}
              </Badge>
            ) : undefined
          }
        >
          <h2 id={headingId} className="font-headline text-headline-md">
            {t("notes.title")}
          </h2>
          <CardDescription>{t("notes.help")}</CardDescription>
        </CardHeader>
        <CardBody className="flex flex-col gap-gutter-lg">
          {original ? <NoteEntry note={original} /> : null}
          {amendments.length > 0 ? (
            <div className="ml-4.5 flex flex-col gap-gutter-lg border-primary-line border-l-2 pl-4.5">
              {amendments.map((note) => (
                <NoteEntry key={note.id} note={note} />
              ))}
            </div>
          ) : null}
          {original || writing ? null : <NoNotes visit={visit} />}
          {writing ? (
            <NoteEditor
              draft={draft}
              kind={kind}
              closed={closed}
              focus={amending}
              onChange={draft.setText}
              onSave={save}
              onCancel={original || closed ? close : undefined}
            />
          ) : null}
        </CardBody>
      </section>
      <LeaveDialog dirty={draft.dirty} />
    </Card>
  );
}

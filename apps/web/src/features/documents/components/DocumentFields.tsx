import { DOCUMENT_TITLE_MAX, DocumentType, formatVisitNumber } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Field, FieldShell } from "../../../components/ui/field";
import { Select } from "../../../components/ui/select";
import { useClinicTime } from "../../auth";
import { type DocumentDraft, type DocumentOptions, isDateValid } from "../document-form";

/** Type, date, name and visit; shared by uploading and correcting. */
export function DocumentFields({
  draft,
  onChange,
  options: { today, visits },
  withTitle = true,
  explainVisit = false,
  tried,
  disabled = false,
}: {
  draft: DocumentDraft;
  onChange: (change: Partial<DocumentDraft>) => void;
  options: DocumentOptions;
  /** Several files at once cannot share one name. */
  withTitle?: boolean;
  /** Says that the user picks the visit: none was filled in. */
  explainVisit?: boolean;
  /** Someone tried to save: say what is missing. */
  tried: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation(["documents", "common"]);
  const { date } = useClinicTime();
  return (
    <fieldset disabled={disabled} className="m-0 grid min-w-0 gap-gutter-lg sm:grid-cols-2">
      <FieldShell
        label={t("documents:form.type")}
        required
        error={tried && !draft.type ? t("documents:form.typeRequired") : undefined}
      >
        {(a11y) => (
          <Select
            {...a11y}
            required
            value={draft.type}
            onChange={(e) => onChange({ type: DocumentType.parse(e.target.value) })}
          >
            <option value="" disabled>
              {t("documents:form.choose")}
            </option>
            {DocumentType.options.map((type) => (
              <option key={type} value={type}>
                {t(`documents:type.${type}`)}
              </option>
            ))}
          </Select>
        )}
      </FieldShell>
      <Field
        label={t("documents:form.date")}
        optionalLabel={t("common:optional")}
        type="date"
        tabular
        max={today}
        value={draft.documentDate}
        onChange={(e) => onChange({ documentDate: e.target.value })}
        helper={t("documents:form.dateHelp")}
        error={isDateValid(draft.documentDate, today) ? undefined : t("documents:form.dateInvalid")}
      />
      {withTitle ? (
        <Field
          className="sm:col-span-2"
          label={t("documents:form.name")}
          optionalLabel={t("common:optional")}
          placeholder={t("documents:form.namePlaceholder")}
          autoComplete="off"
          maxLength={DOCUMENT_TITLE_MAX}
          value={draft.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />
      ) : null}
      <FieldShell
        className="sm:col-span-2"
        label={t("documents:form.visit")}
        optionalLabel={t("common:optional")}
        helper={explainVisit ? t("documents:form.visitHelp") : undefined}
      >
        {(a11y) => (
          <Select
            {...a11y}
            value={draft.visitId}
            onChange={(e) => onChange({ visitId: e.target.value })}
          >
            <option value="">{t("documents:form.noVisit")}</option>
            {visits.map((v) => (
              <option key={v.id} value={v.id}>
                {[formatVisitNumber(v.visitNumber), date(v.clinicDate), v.doctorName]
                  .filter(Boolean)
                  .join(" · ")}
              </option>
            ))}
          </Select>
        )}
      </FieldShell>
    </fieldset>
  );
}

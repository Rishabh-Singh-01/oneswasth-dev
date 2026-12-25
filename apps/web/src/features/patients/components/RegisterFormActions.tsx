import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "../../../components/ui/button";

/** The command bar's right side while the form is being filled in. */
export function RegisterFormActions({
  form,
  saving,
  hasMatches,
  submitLabel,
}: {
  /** The id of the form to submit. */
  form: string;
  saving: boolean;
  hasMatches: boolean;
  /** Replaces the label when registering does more than that. */
  submitLabel?: string | undefined;
}) {
  const { t } = useTranslation(["patients", "common"]);
  if (saving) {
    return (
      <Button size="sm" loading>
        {t("patients:form.submitting")}
      </Button>
    );
  }
  return (
    <>
      <span className="mr-gutter-xs inline-flex items-center gap-1.5 text-body-sm text-on-surface-variant">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />
        {t("patients:form.notSaved")}
      </span>
      <Button asChild variant="ghost" size="sm">
        <Link to="/patients">{t("common:cancel")}</Link>
      </Button>
      <Button type="submit" form={form} size="sm" leadingIcon="how_to_reg">
        {submitLabel ?? t(hasMatches ? "patients:form.submitNew" : "patients:form.submit")}
      </Button>
    </>
  );
}

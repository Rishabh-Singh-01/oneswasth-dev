import { CreatePatientRequest, formatPatientNumber, newId } from "@oneswasth/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { FormProblem } from "../../../components/FormProblem";
import { PageBody } from "../../../components/layout/PageBody";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";
import { ApiError } from "../../../lib/api/client";
import { requestResolver, useClearOnEdit } from "../../../lib/form";
import { useRegisterPatient } from "../api";
import {
  EMPTY_PATIENT,
  isDobRefused,
  type PatientValues,
  toCreate,
  valuesFromSearch,
} from "../patient-form";
import { patientKeys } from "../query-keys";
import { type DuplicateReview, useDuplicateReview } from "../use-duplicate-review";
import { DuplicatePanel } from "./DuplicatePanel";
import { PatientFields } from "./PatientFields";

const FORM_ID = "register-patient";
type Bar = (actions: ReactNode) => ReactNode;

/** The live check's result: the matches, "none found", or that it could not run. */
function DuplicateCheck({
  review,
  typedName,
  focus,
}: {
  review: DuplicateReview;
  typedName: string;
  /** The API refused the save because of a match: move to the matches once they are here. */
  focus: boolean;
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

/** The command bar's right side while the form is being filled in. */
function FormActions({ saving, hasMatches }: { saving: boolean; hasMatches: boolean }) {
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
      <Button type="submit" form={FORM_ID} size="sm" leadingIcon="how_to_reg">
        {t(hasMatches ? "patients:form.submitNew" : "patients:form.submit")}
      </Button>
    </>
  );
}

/** …and once the patient is registered. */
function DoneActions({ patientId, onAnother }: { patientId: string; onAnother: () => void }) {
  const { t } = useTranslation("patients");
  return (
    <>
      <span className="mr-gutter-xs inline-flex items-center gap-1.5 text-body-sm text-on-success-container">
        <Icon name="check_circle" size="sm" className="text-success" />
        {t("done.state")}
      </span>
      <Button variant="secondary" size="sm" leadingIcon="person_add" autoFocus onClick={onAnother}>
        {t("done.another")}
      </Button>
      <Button asChild size="sm">
        <Link to={`/patients/${patientId}`}>
          {t("done.open")}
          <Icon name="arrow_forward" size="md" />
        </Link>
      </Button>
    </>
  );
}

/** The new patient's number is at the top, and the form may be scrolled down. */
const showIt = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: "center" });

function RegisterForm({
  bar,
  start,
  onAnother,
}: {
  bar: Bar;
  start: PatientValues;
  onAnother: () => void;
}) {
  const { t } = useTranslation("patients");
  // One id per form, so a retry after a lost response does not register the patient twice.
  const [id] = useState(newId);
  const save = useRegisterPatient();
  const form = useForm<PatientValues>({
    defaultValues: start,
    resolver: requestResolver<PatientValues>(CreatePatientRequest, toCreate(id, [])),
  });
  useClearOnEdit(form.watch, save.reset);

  const refused = save.error instanceof ApiError && save.error.code === "possible_duplicate";
  // Once refused, even a name too short to check while typing is checked: the API found a match.
  const [wasRefused, setWasRefused] = useState(false);
  const values = form.watch();
  const done = save.data;
  // Nothing to check once registered: the only match would be the new patient.
  const review = useDuplicateReview(done ? EMPTY_PATIENT : values, wasRefused);

  const submit = form.handleSubmit((v) => {
    if (review.mustAnswer) {
      review.ask();
      return;
    }
    const body = CreatePatientRequest.parse(toCreate(id, review.seenIds)(v));
    save.mutate(body, {
      onError: (e) => setWasRefused(e instanceof ApiError && e.code === "possible_duplicate"),
    });
  });
  return (
    <>
      {bar(
        done ? (
          <DoneActions patientId={done.id} onAnother={onAnother} />
        ) : (
          <FormActions saving={save.isPending} hasMatches={review.hasMatches} />
        ),
      )}
      <PageBody>
        {done ? (
          <Alert
            ref={showIt}
            variant="success"
            title={t("done.title", {
              name: done.fullName,
              number: formatPatientNumber(done.patientNumber),
            })}
          />
        ) : null}
        <form
          id={FORM_ID}
          noValidate
          onSubmit={(e) => {
            // Enter in a field submits too, and must not send the same form twice.
            if (save.isPending) {
              e.preventDefault();
              return;
            }
            void submit(e);
          }}
        >
          {/* What was registered stays readable, but can no longer be changed here. */}
          <fieldset disabled={Boolean(done)} className="flex min-w-0 flex-col gap-gutter-lg">
            <FormProblem error={save.error} onReload={save.reset} />
            <PatientFields form={form} dobRefused={isDobRefused(save.error, values)}>
              <DuplicateCheck review={review} typedName={values.fullName} focus={refused} />
            </PatientFields>
          </fieldset>
        </form>
      </PageBody>
    </>
  );
}

/**
 * Registers one patient, then offers the next. Each round starts with a fresh form and id; the
 * first one starts with what was typed in the search, if the person came from there.
 */
export function RegisterPatientForm({ bar }: { bar: Bar }) {
  const qc = useQueryClient();
  const [start, setStart] = useState(() =>
    valuesFromSearch(qc.getQueryData<string>(patientKeys.typed()) ?? ""),
  );
  // Used once: opening the form again later must not bring an old name back.
  useEffect(() => qc.removeQueries({ queryKey: patientKeys.typed() }), [qc]);
  const [round, setRound] = useState(0);
  return (
    <RegisterForm
      key={round}
      bar={bar}
      start={start}
      onAnother={() => {
        setStart(EMPTY_PATIENT);
        setRound(round + 1);
      }}
    />
  );
}

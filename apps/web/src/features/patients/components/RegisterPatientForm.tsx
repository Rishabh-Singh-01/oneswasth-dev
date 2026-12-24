import {
  CreatePatientRequest,
  formatPatientNumber,
  newId,
  type PatientDetail,
} from "@oneswasth/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { FormProblem } from "../../../components/FormProblem";
import { PageBody } from "../../../components/layout/PageBody";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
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
type Bar = (actions?: ReactNode) => ReactNode;

/** The live check's result: the matches, "none found", or that it could not run. */
function DuplicateCheck({
  review,
  focus,
}: {
  review: DuplicateReview;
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
        mustAnswer={review.mustAnswer}
        asked={review.asked}
        onDifferent={review.answerDifferent}
      />
    );
  }
  return (
    <p role="status" className="text-body-sm text-on-surface-variant">
      {check.data ? t("duplicates.none") : null}
    </p>
  );
}

function RegisterForm({
  bar,
  start,
  onDone,
}: {
  bar: Bar;
  start: PatientValues;
  onDone: (patient: PatientDetail) => void;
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
  const review = useDuplicateReview(values, wasRefused);

  const submit = form.handleSubmit((v) => {
    if (review.mustAnswer) {
      review.ask();
      return;
    }
    const body = CreatePatientRequest.parse(toCreate(id, review.seenIds)(v));
    save.mutate(body, {
      onSuccess: onDone,
      onError: (e) => setWasRefused(e instanceof ApiError && e.code === "possible_duplicate"),
    });
  });
  return (
    <>
      {bar(
        <Button type="submit" form={FORM_ID} size="sm" loading={save.isPending}>
          {save.isPending ? t("form.submitting") : null}
          {!save.isPending && review.hasMatches ? t("form.submitNew") : null}
          {!save.isPending && !review.hasMatches ? t("form.submit") : null}
        </Button>,
      )}
      <PageBody>
        <form
          id={FORM_ID}
          noValidate
          className="flex flex-col gap-gutter-lg"
          onSubmit={(e) => {
            // Enter in a field submits too, and must not send the same form twice.
            if (save.isPending) {
              e.preventDefault();
              return;
            }
            void submit(e);
          }}
        >
          <FormProblem error={save.error} onReload={save.reset} />
          <PatientFields form={form} dobRefused={isDobRefused(save.error, values)}>
            <DuplicateCheck review={review} focus={refused} />
          </PatientFields>
        </form>
      </PageBody>
    </>
  );
}

function Registered({ patient, onAnother }: { patient: PatientDetail; onAnother: () => void }) {
  const { t } = useTranslation("patients");
  const number = formatPatientNumber(patient.patientNumber);
  return (
    <PageBody>
      <Alert variant="success" title={t("done.title", { name: patient.fullName, number })} />
      <div className="flex flex-wrap gap-gutter-sm">
        <Button asChild>
          <Link to={`/patients/${patient.id}`}>{t("done.open")}</Link>
        </Button>
        <Button variant="secondary" leadingIcon="person_add" autoFocus onClick={onAnother}>
          {t("done.another")}
        </Button>
      </div>
    </PageBody>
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
  const [done, setDone] = useState<PatientDetail>();
  if (done) {
    return (
      <>
        {bar()}
        <Registered
          patient={done}
          onAnother={() => {
            setStart(EMPTY_PATIENT);
            setDone(undefined);
          }}
        />
      </>
    );
  }
  return <RegisterForm bar={bar} start={start} onDone={setDone} />;
}

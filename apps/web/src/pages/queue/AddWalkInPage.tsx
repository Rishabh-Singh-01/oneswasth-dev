import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { PatientFinder, RegisterPatientLink } from "../../features/patients";
import { AddToQueueButton } from "../../features/queue";

/** A walk-in: find the patient first, register them only if they are new. */
export function AddWalkInPage() {
  const { t } = useTranslation(["queue", "patients"]);
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const register = <RegisterPatientLink typed={text} />;
  return (
    <>
      <CommandBar
        leading={<BackLink to="/queue" label={t("queue:backToQueue")} />}
        title={t("queue:add.pageTitle")}
        meta={t("queue:add.pageMeta")}
        actions={register}
      />
      <PageBody>
        <PatientFinder
          text={text}
          onTextChange={setText}
          title={t("patients:list.recent")}
          noMatchBody={t("patients:list.noMatchReception")}
          register={register}
          action={(patient) => (
            <AddToQueueButton
              patient={patient}
              usePatient
              size="xs"
              onAdded={() => void navigate("/queue")}
            />
          )}
        />
      </PageBody>
    </>
  );
}

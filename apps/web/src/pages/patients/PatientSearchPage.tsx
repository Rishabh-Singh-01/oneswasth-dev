import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { PatientFinder } from "../../features/patients";

/** The doctor's way to any patient of the clinic. */
export function PatientSearchPage() {
  const { t } = useTranslation("patients");
  const [text, setText] = useState("");
  return (
    <>
      <CommandBar title={t("searchTitle")} meta={t("searchMeta")} />
      <PageBody>
        <PatientFinder
          text={text}
          onTextChange={setText}
          title={t("list.recent")}
          noMatchBody={t("list.noMatchDoctor")}
        />
      </PageBody>
    </>
  );
}

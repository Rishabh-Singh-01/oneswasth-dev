import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FileDrop } from "../../../components/FileDrop";
import { PasswordField } from "../../../components/PasswordField";
import { SearchField } from "../../../components/SearchField";
import { CheckboxCard } from "../../../components/ui/checkbox-card";
import { Field, FieldShell } from "../../../components/ui/field";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
import { Select } from "../../../components/ui/select";
import { Textarea } from "../../../components/ui/textarea";
import { Sample, Section } from "./Section";

export function FormsSection() {
  const { t } = useTranslation("dev");
  const [query, setQuery] = useState("");
  return (
    <Section id="forms" title={t("forms.title")} note={t("forms.note")}>
      <div className="grid gap-gutter-xl md:grid-cols-2">
        <Sample label={t("forms.states")}>
          <div className="flex flex-col gap-gutter-lg">
            <Field label={t("forms.name")} helper={t("forms.helper")} required />
            <Field label={t("forms.name")} optionalLabel={t("forms.optional")} />
            <Field label={t("forms.name")} error={t("forms.error")} defaultValue="98765" />
            <Field label={t("forms.name")} disabled defaultValue={t("forms.disabled")} />
          </div>
        </Sample>
        <Sample label={t("forms.adornments")}>
          <div className="flex flex-col gap-gutter-lg">
            <Field
              label={t("forms.mobile")}
              tabular
              inputMode="numeric"
              addon="+91"
              placeholder={t("forms.mobilePlaceholder")}
            />
            <PasswordField label={t("forms.password")} />
            <SearchField
              label={t("forms.search")}
              placeholder={t("forms.search")}
              clearLabel={t("forms.searchClear")}
              value={query}
              onValueChange={setQuery}
            />
          </div>
        </Sample>
        <Sample label={t("forms.controls")}>
          <div className="flex flex-col gap-gutter-lg">
            <FieldShell label={t("forms.gender")}>
              {(a11y) => (
                <Select {...a11y} defaultValue="f">
                  <option value="f">{t("forms.female")}</option>
                  <option value="m">{t("forms.male")}</option>
                </Select>
              )}
            </FieldShell>
            <FieldShell label={t("forms.notes")}>
              {(a11y) => <Textarea {...a11y} placeholder={t("forms.notes")} />}
            </FieldShell>
          </div>
        </Sample>
        <Sample label={t("forms.radioCards")}>
          <RadioCardGroup legend={t("forms.channel")} description={t("forms.channelHelp")}>
            <RadioCard
              name="catalog-channel"
              defaultChecked
              title={t("forms.whatsapp")}
              description={t("forms.whatsappHelp")}
            />
            <RadioCard name="catalog-channel" title={t("forms.sms")} />
          </RadioCardGroup>
        </Sample>
        <Sample label={t("forms.fileDrop")}>
          <FileDrop
            accept="image/*"
            onFiles={() => undefined}
            title={t("forms.fileDropTitle")}
            help={t("forms.fileDropHelp")}
          />
        </Sample>
        <Sample label={t("forms.checkboxCards")}>
          <RadioCardGroup stacked legend={t("forms.channel")} description={t("forms.severalHelp")}>
            <CheckboxCard defaultChecked title={t("forms.whatsapp")} />
            <CheckboxCard title={t("forms.sms")} />
          </RadioCardGroup>
        </Sample>
      </div>
    </Section>
  );
}

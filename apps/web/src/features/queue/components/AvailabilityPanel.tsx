import { Availability, type DoctorAvailability } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
import { useAvailabilityAction } from "../use-availability-action";

/** The doctor's own availability, right now. Applies at once; there is no Save. */
export function AvailabilityPanel({ availability }: { availability: DoctorAvailability }) {
  const { t } = useTranslation("queue");
  const action = useAvailabilityAction(availability);
  return (
    <SettingsPanel>
      <SettingsRow
        title={t("myAvailability.now")}
        help={
          <>
            {t("myAvailability.nowHelp")}
            <span className="mt-gutter-md block">{t("myAvailability.dayHelp")}</span>
          </>
        }
        className="md:grid-cols-1"
      >
        <RadioCardGroup aria-label={t("availability.label")} disabled={action.disabled}>
          {Availability.options.map((status) => (
            <RadioCard
              key={status}
              name="availability"
              value={status}
              checked={status === availability.status}
              onChange={() => action.set(status)}
              title={t(`availability.${status}`)}
              description={t(`myAvailability.help.${status}`)}
            />
          ))}
        </RadioCardGroup>
      </SettingsRow>
    </SettingsPanel>
  );
}

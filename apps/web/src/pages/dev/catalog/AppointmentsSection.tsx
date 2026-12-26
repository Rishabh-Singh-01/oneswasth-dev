import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DayNav } from "../../../components/DayNav";
import { SlotPicker } from "../../../components/SlotPicker";
import { IconButton } from "../../../components/ui/icon-button";
import { Menu, MenuItem } from "../../../components/ui/menu";
import { formatTimeOfDay } from "../../../lib/format";
import { Sample, Section } from "./Section";

const TODAY = "2026-12-18";
const SLOTS = ["11:30", "11:45", "12:15", "12:30", "17:00", "17:15"];

export function AppointmentsSection() {
  const { t } = useTranslation("dev");
  const [date, setDate] = useState(TODAY);
  const [slot, setSlot] = useState("11:45");
  return (
    <Section id="appointments" title={t("appointments.title")}>
      <Sample label={t("appointments.day")}>
        <DayNav date={date} today={TODAY} onChange={setDate} />
      </Sample>
      <Sample label={t("appointments.slots")}>
        <SlotPicker
          legend={t("appointments.time")}
          slots={SLOTS.map((value) => ({ value, label: formatTimeOfDay(value) }))}
          value={slot}
          onChange={setSlot}
          helper={t("appointments.free")}
        />
      </Sample>
      <Sample label={t("appointments.menu")}>
        <Menu trigger={<IconButton icon="more_horiz" label={t("appointments.more")} />}>
          <MenuItem icon="person_off">{t("appointments.noShow")}</MenuItem>
          <MenuItem icon="history" disabled>
            {t("appointments.undo")}
          </MenuItem>
          <MenuItem icon="event_busy" danger>
            {t("appointments.cancel")}
          </MenuItem>
        </Menu>
      </Sample>
    </Section>
  );
}

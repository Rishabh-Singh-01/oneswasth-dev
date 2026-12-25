import type { NoSlotsReason } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { SlotPicker } from "../../../components/SlotPicker";
import { Alert } from "../../../components/ui/alert";
import { Field, FieldShell } from "../../../components/ui/field";
import { Select } from "../../../components/ui/select";
import { useAppointmentText } from "../use-appointment-text";
import type { BookableDoctor, SlotChoice } from "../use-slot-choice";

/** The free times of the chosen doctor and day, or why there are none. */
function Times({
  choice,
  doctorName,
  error,
  onPick,
}: {
  choice: SlotChoice;
  doctorName: string;
  error: string | undefined;
  onPick: () => void;
}) {
  const { t } = useTranslation("appointments");
  const text = useAppointmentText();
  if (!(choice.doctorId && choice.isBookable)) {
    return <p className="text-body-sm text-on-surface-variant">{t("book.timeFirst")}</p>;
  }
  const noSlots = (reason: NoSlotsReason | undefined) => (
    <Alert variant="info" icon="event_busy">
      {t(`noSlots.${reason ?? "full"}`)}
    </Alert>
  );
  return (
    <QueryState query={choice.slots} keepData>
      {({ slots, slotMinutes, reason }) =>
        slots.length === 0 ? (
          noSlots(reason)
        ) : (
          <SlotPicker
            legend={t("book.time")}
            slots={slots.map((s) => ({ value: s, label: text.time(s) }))}
            value={choice.startsAt}
            onChange={(startsAt) => {
              choice.pick(startsAt);
              onPick();
            }}
            helper={t("book.timeHelp", { doctor: doctorName, minutes: slotMinutes })}
            error={error}
          />
        )
      }
    </QueryState>
  );
}

/** Doctor, date and one of the free slots; shared by booking and rescheduling. */
export function SlotFields({
  choice,
  doctors,
  timeError,
  tried,
  onEdit,
}: {
  choice: SlotChoice;
  doctors: readonly BookableDoctor[];
  /** What to say about a missing time. */
  timeError: string | undefined;
  /** Someone tried to save: say what is missing. */
  tried: boolean;
  /** Something was changed: an old refusal no longer applies. */
  onEdit: () => void;
}) {
  const { t } = useTranslation("appointments");
  const text = useAppointmentText();
  const doctorName = doctors.find((d) => d.doctorId === choice.doctorId)?.fullName ?? "";
  const gone = choice.gone ? t("book.timeGone", { time: text.time(choice.gone) }) : undefined;
  const change = (next: { doctorId?: string; date?: string }) => {
    choice.change(next);
    onEdit();
  };
  return (
    <>
      <div className="grid gap-gutter-lg sm:grid-cols-2">
        <FieldShell
          label={t("book.doctor")}
          required
          error={tried && !choice.doctorId ? t("book.doctorRequired") : undefined}
        >
          {(a11y) => (
            <Select
              {...a11y}
              value={choice.doctorId}
              onChange={(e) => change({ doctorId: e.target.value })}
            >
              <option value="">{t("book.chooseDoctor")}</option>
              {doctors.map((d) => (
                <option key={d.doctorId} value={d.doctorId}>
                  {d.fullName}
                </option>
              ))}
            </Select>
          )}
        </FieldShell>
        <Field
          label={t("book.date")}
          type="date"
          tabular
          required
          min={choice.today}
          max={choice.lastDate}
          value={choice.date}
          onChange={(e) => change({ date: e.target.value })}
          error={
            choice.isBookable
              ? undefined
              : t("book.dateOutside", { date: text.date(choice.lastDate) })
          }
        />
      </div>
      <Times choice={choice} doctorName={doctorName} error={gone ?? timeError} onPick={onEdit} />
    </>
  );
}

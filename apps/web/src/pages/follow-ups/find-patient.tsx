import type { FindFollowUpPatient } from "../../features/follow-ups";
import { PatientPicker } from "../../features/patients";

/** The patient search in the follow-up form. Only someone registered can have a follow-up. */
export const findFollowUpPatient: FindFollowUpPatient = ({ onPick, error }) => (
  <PatientPicker
    error={error}
    onPick={({ id, fullName, mobileE164 }) =>
      onPick({ id, fullName, hasMobile: Boolean(mobileE164) })
    }
  />
);

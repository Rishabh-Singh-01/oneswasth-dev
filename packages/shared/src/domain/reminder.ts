import { z } from "zod";

/** How a clinic reaches patients by default; timing offsets arrive in P8. */
export const ReminderChannel = z.enum(["whatsapp", "sms", "phone", "none"]);
export type ReminderChannel = z.infer<typeof ReminderChannel>;

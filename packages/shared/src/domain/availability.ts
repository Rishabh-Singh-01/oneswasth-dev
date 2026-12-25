import { z } from "zod";

/** A doctor's live availability. It counts for one clinic day; each day starts as `available`. */
export const Availability = z.enum(["available", "delayed", "temporarily_unavailable", "absent"]);
export type Availability = z.infer<typeof Availability>;

const BLOCKING: readonly Availability[] = ["temporarily_unavailable", "absent"];

/** True when no new patient may be given to the doctor. Patients already waiting stay. */
export const blocksAssignment = (availability: Availability): boolean =>
  BLOCKING.includes(availability);

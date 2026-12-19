import { v7 as uuidv7 } from "uuid";
import { z } from "zod";

export const Uuid = z.uuid();
export type Uuid = z.infer<typeof Uuid>;

/** New UUIDv7 (time-sortable). Clients generate these for creates. */
export const newId = (): string => uuidv7();

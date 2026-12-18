import { v7 as uuidv7 } from "uuid";
import { z } from "zod";

export const UuidSchema = z.uuid();

/** New UUIDv7 (time-sortable). Clients generate these for creates. */
export const newId = (): string => uuidv7();

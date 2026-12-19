import { z } from "zod";

export const languages = ["en", "hi"] as const;

export const Language = z.enum(languages);
export type Language = z.infer<typeof Language>;

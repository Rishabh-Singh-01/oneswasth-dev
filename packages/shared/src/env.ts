import { z } from "zod";

export const AppEnv = z.enum(["local", "staging", "prod"]);
export type AppEnv = z.infer<typeof AppEnv>;

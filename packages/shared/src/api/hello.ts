import { z } from "zod";
import { AppEnv } from "../env";

export const HelloResponse = z.object({
  message: z.string(),
  env: AppEnv,
  version: z.string(),
});
export type HelloResponse = z.infer<typeof HelloResponse>;

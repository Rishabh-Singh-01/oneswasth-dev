import { z } from "zod";

export const HelloResponse = z.object({
  message: z.string(),
  env: z.enum(["local", "staging", "prod"]),
  version: z.string(),
});
export type HelloResponse = z.infer<typeof HelloResponse>;

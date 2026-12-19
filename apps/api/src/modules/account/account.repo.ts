import type { Language } from "@oneswasth/shared";
import { eq } from "drizzle-orm";
import { users } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";

/** `users` has no clinic_id; RLS limits updates to the caller's own row (id = app.user_id). */
export const setPreferredLanguage = (tx: Tx, userId: string, language: Language) =>
  tx
    .update(users)
    .set({ preferredLanguage: language, updatedAt: new Date() })
    .where(eq(users.id, userId));

export const clearMustChangePassword = (tx: Tx, userId: string) =>
  tx
    .update(users)
    .set({ mustChangePassword: false, updatedAt: new Date() })
    .where(eq(users.id, userId));

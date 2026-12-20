import type { Language } from "@oneswasth/shared";
import { eq, sql } from "drizzle-orm";
import { users } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";

/** `users` has no clinic_id; RLS limits updates to the caller's own row (id = app.user_id). */
export const updateOwnProfile = (
  tx: Tx,
  userId: string,
  set: { preferredLanguage?: Language; fullName?: string; email?: string },
) =>
  tx
    .update(users)
    .set({ ...set, updatedAt: new Date() })
    .where(eq(users.id, userId));

/** Also revokes every access token issued before now (`tokens_valid_after`, DB clock). */
export const clearMustChangePassword = (tx: Tx, userId: string) =>
  tx
    .update(users)
    .set({ mustChangePassword: false, tokensValidAfter: sql`now()`, updatedAt: new Date() })
    .where(eq(users.id, userId));

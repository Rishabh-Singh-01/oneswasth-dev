import { type MobileE164, normalizeIndianMobile } from "@oneswasth/shared";
import { withAdminLookupTx } from "../../db/with-admin-tx";
import type { AuthClient } from "../../lib/supabase-auth";
import { PlatformError } from "./platform.errors";
import * as repo from "./platform.repo";

/** The GoTrue admin calls provisioning needs. A narrow seam so tests can wrap it. */
export type AdminAuth = Pick<
  AuthClient["admin"],
  "createUser" | "updateUser" | "deleteUser" | "getUser"
>;

/** What the clinic and user services share. */
export type PlatformCtx = {
  auth: AdminAuth;
  /** `withAdminTx` scope for one clinic (and optionally one of its users). */
  scope: (
    clinicId: string,
    userId?: string,
  ) => { clinicId: string; userId?: string; requestId?: string };
  newPassword: () => string;
};

export async function clinicByCode(code: string) {
  const clinic = await withAdminLookupTx({ clinicCode: code }, (tx) => repo.clinicByCode(tx, code));
  if (!clinic) {
    throw new PlatformError("not_found", `No clinic with code "${code}"`);
  }
  return clinic;
}

export function mobileOrThrow(input: string): MobileE164 {
  const m = normalizeIndianMobile(input);
  if (!m) {
    throw new PlatformError("invalid", `"${input}" is not a valid Indian mobile number`);
  }
  return m;
}

/** A user, their single clinic (if any) and all their membership rows, found by mobile. */
export async function resolveUser(mobileInput: string) {
  const mobile = mobileOrThrow(mobileInput);
  const user = await withAdminLookupTx({ mobile }, (tx) => repo.userByMobile(tx, mobile));
  if (!user) {
    throw new PlatformError("not_found", `No user with mobile ${mobile}`);
  }
  const rows = await withAdminLookupTx({ userId: user.id }, (tx) =>
    repo.membershipsWithClinic(tx, user.id),
  );
  const clinics = [...new Map(rows.map((r) => [r.clinicId, r.clinicCode])).entries()];
  if (clinics.length > 1) {
    throw new PlatformError(
      "conflict",
      `User ${user.id} belongs to more than one clinic; fix the data first`,
    );
  }
  const clinic = clinics[0] ? { id: clinics[0][0], code: clinics[0][1] } : null;
  return { user, mobile, clinic, memberships: rows };
}

export const needClinic = (r: Awaited<ReturnType<typeof resolveUser>>) => {
  if (!r.clinic) {
    throw new PlatformError("conflict", `User ${r.mobile} has no clinic membership`);
  }
  return r.clinic;
};

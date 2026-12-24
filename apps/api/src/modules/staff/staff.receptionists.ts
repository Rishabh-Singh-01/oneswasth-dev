import type {
  MembershipStatus,
  ReceptionistListQuery,
  ReceptionistListResponse,
  ReceptionistSummary,
} from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { decodeCursor, pageOf } from "../../lib/cursor";
import { mapDbError } from "../../lib/db-errors";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { changeMembership } from "./staff.membership";
import * as repo from "./staff.repo";

export function listReceptionists(
  ctx: ClinicCtx,
  query: ReceptionistListQuery,
): Promise<ReceptionistListResponse> {
  return withClinicTx(ctx, async (tx) => {
    const before = query.cursor ? decodeCursor(query.cursor).id : undefined;
    const rows = await repo.selectReceptionists(tx, ctx.clinicId, before, query.limit + 1);
    return pageOf(rows, query.limit, (r) => r.id);
  });
}

export async function setReceptionistStatus(
  ctx: ClinicCtx,
  receptionistId: string,
  to: MembershipStatus,
): Promise<ReceptionistSummary> {
  try {
    return await withClinicTx(ctx, async (tx) => {
      await changeMembership(tx, ctx, { id: receptionistId, role: "receptionist", to });
      const row = foundOr404(await repo.selectReceptionist(tx, ctx.clinicId, receptionistId));
      return row;
    });
  } catch (err) {
    throw mapDbError(err, {
      clinic_memberships_one_receptionist: () =>
        new AppError("receptionist_already_active", {
          detail: "Deactivate the active receptionist first",
        }),
    });
  }
}

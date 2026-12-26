import { type CreateFollowUpRequest, type FollowUp, newId } from "@oneswasth/shared";
import { expect } from "vitest";
import { appointmentKit } from "./appointment-kit";
import type { QueueClinic, QueueUser } from "./queue-kit";
import type { useApiSuite } from "./suite";

/** What the follow-up suites share, on top of the appointments' clinic. */
export function followUpKit(suite: ReturnType<typeof useApiSuite>) {
  const appointments = appointmentKit(suite);
  const { call, patient } = appointments.queue;
  const { dayFromNow, patch } = appointments;
  const { admin } = suite.fx;

  const tryCreate = async (
    c: QueueClinic,
    over: Partial<CreateFollowUpRequest> = {},
    who: QueueUser = "reception",
  ) =>
    call(
      c,
      "POST",
      "/follow-ups",
      {
        id: newId(),
        patientId: over.patientId ?? (await patient(c)),
        dueDate: dayFromNow(0),
        reminderChannel: "none",
        ...over,
      },
      who,
    );

  /** A follow-up that is due today, unless `over` says otherwise. */
  async function create(
    c: QueueClinic,
    over: Partial<CreateFollowUpRequest> = {},
    who: QueueUser = "reception",
  ): Promise<FollowUp> {
    const res = await tryCreate(c, over, who);
    expect([res.statusCode, res.json().code]).toEqual([201, undefined]);
    return res.json();
  }

  const act = (
    c: QueueClinic,
    f: Pick<FollowUp, "id" | "version">,
    action: "complete" | "cancel" | "reopen",
    body: object = {},
    who: QueueUser = "reception",
  ) =>
    call(c, "POST", `/follow-ups/${f.id}/${action}`, { expectedVersion: f.version, ...body }, who);

  const edit = (
    c: QueueClinic,
    f: Pick<FollowUp, "id" | "version">,
    body: object,
    who: QueueUser = "reception",
  ) => patch(c, `/follow-ups/${f.id}`, { expectedVersion: f.version, ...body }, who);

  async function get(c: QueueClinic, id: string) {
    const res = await call(c, "GET", `/follow-ups/${id}`);
    expect(res.statusCode).toBe(200);
    return res.json();
  }

  const ref = (f: Pick<FollowUp, "id" | "version">) => ({ id: f.id, expectedVersion: f.version });

  /** Makes it due some days ago; the API takes no past date. */
  const overdue = (id: string, days: number) =>
    admin`update app.follow_ups set due_date = ${dayFromNow(-days)} where id = ${id}`;

  /** What must hold after any mix of commands, read as superuser. */
  async function assertConsistent(c: QueueClinic): Promise<void> {
    await appointments.assertConsistent(c);
    const outOfStep = await admin`select f.id from app.follow_ups f
      join app.visits v on v.id = f.resulting_visit_id
      where f.clinic_id = ${c.id} and (
        (v.status = 'completed' and f.status = 'active' and not exists (
          select from app.follow_up_events e where e.follow_up_id = f.id and e.is_correction))
        or (f.completed_by_visit and v.status <> 'completed'))`;
    const history = await admin`select f.id from app.follow_ups f
      join lateral (select to_status from app.follow_up_events e
                    where e.follow_up_id = f.id and e.kind = 'status' order by e.id desc limit 1) last on true
      where f.clinic_id = ${c.id} and last.to_status <> f.status`;
    expect([outOfStep, history].map((r) => r.length)).toEqual([0, 0]);
  }

  return { appointments, tryCreate, create, act, edit, get, ref, overdue, assertConsistent };
}

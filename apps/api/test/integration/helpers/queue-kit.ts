import {
  type CreateVisitRequest,
  newId,
  Problem,
  type QueueBoard,
  type QueueVisit,
} from "@oneswasth/shared";
import { expect } from "vitest";
import type { FixtureClinic } from "./fixtures";
import type { useApiSuite } from "./suite";

export type QueueUser = "reception" | "drA" | "drB" | "owner";
export type QueueClinic = FixtureClinic<QueueUser>;

/** What the queue suites share: a clinic with two doctors, and short names for its routes. */
export function queueKit(suite: ReturnType<typeof useApiSuite>) {
  let patientSeq = 0;
  const { admin } = suite.fx;

  const seedClinic = () =>
    suite.fx.seedClinic({
      users: {
        reception: { roles: ["receptionist"] },
        drA: { roles: ["doctor"] },
        drB: { roles: ["doctor"] },
        owner: { roles: ["owner"] },
      },
    });

  const call = (
    c: QueueClinic,
    method: "GET" | "POST",
    url: string,
    payload?: object,
    who: QueueUser = "reception",
  ) =>
    suite.app.inject({
      method,
      url: `/v1${url}`,
      headers: { authorization: `Bearer ${c.users[who].token}` },
      ...(payload ? { payload } : {}),
    });

  /** Straight into the table: these suites are about visits, not registration. */
  async function patient(c: QueueClinic): Promise<string> {
    const id = newId();
    const n = 1001 + patientSeq++;
    await admin`insert into app.patients (id, clinic_id, patient_number, full_name, name_search, created_by)
      values (${id}, ${c.id}, ${n}, ${`Patient ${n}`}, ${`patient ${n}`}, ${c.users.reception.id})`;
    return id;
  }

  const doctorId = (c: QueueClinic, who: "drA" | "drB") => c.users[who].membershipIds[0] as string;

  const create = (c: QueueClinic, body: Partial<CreateVisitRequest> & { patientId: string }) =>
    call(c, "POST", "/visits", { id: newId(), addToQueue: true, ...body });

  /** A new patient in a doctor's queue. */
  async function queued(c: QueueClinic, who: "drA" | "drB" = "drA"): Promise<QueueVisit> {
    const res = await create(c, { patientId: await patient(c), doctorId: doctorId(c, who) });
    expect(res.statusCode).toBe(201);
    return res.json();
  }

  const act = (
    c: QueueClinic,
    visit: Pick<QueueVisit, "id" | "version">,
    action: string,
    body: object = {},
    who: QueueUser = "reception",
  ) =>
    call(
      c,
      "POST",
      `/visits/${visit.id}/${action}`,
      { expectedVersion: visit.version, ...body },
      who,
    );

  /** As `act`, for a step that has to work; returns the visit. */
  async function done(...args: Parameters<typeof act>): Promise<QueueVisit> {
    const res = await act(...args);
    expect([res.statusCode, res.json().code]).toEqual([200, undefined]);
    return res.json();
  }

  async function board(c: QueueClinic): Promise<QueueBoard> {
    const res = await call(c, "GET", "/queues/today");
    expect(res.statusCode).toBe(200);
    return res.json();
  }

  async function queueOf(c: QueueClinic, who: "drA" | "drB") {
    const queue = (await board(c)).doctors.find((d) => d.doctorId === doctorId(c, who));
    if (!queue) {
      throw new Error(`${who} is not on the board`);
    }
    return queue;
  }

  /** Turns today into yesterday for everything the clinic has. */
  async function nextDay(c: QueueClinic): Promise<void> {
    await admin`update app.visits set clinic_date = clinic_date - 1 where clinic_id = ${c.id}`;
    await admin`update app.doctor_queue_days set clinic_date = clinic_date - 1 where clinic_id = ${c.id}`;
    await admin`update app.doctor_availability set clinic_date = clinic_date - 1 where clinic_id = ${c.id}`;
    await admin`update app.clinic_day_closures set clinic_date = clinic_date - 1 where clinic_id = ${c.id}`;
  }

  /** What must hold after any mix of commands, read as superuser. */
  async function assertConsistent(c: QueueClinic): Promise<void> {
    const consulting = await admin`select queue_day_id from app.visits
      where clinic_id = ${c.id} and status = 'consulting' group by 1 having count(*) > 1`;
    const active = await admin`select patient_id from app.visits
      where clinic_id = ${c.id} and status in ('waiting', 'consulting') group by 1 having count(*) > 1`;
    const positions = await admin`select queue_day_id from app.visits
      where clinic_id = ${c.id} and status = 'waiting' group by queue_day_id, position having count(*) > 1`;
    // The last event of every visit is the status it has.
    const history = await admin`select v.id from app.visits v
      join lateral (select to_status from app.visit_status_events e where e.visit_id = v.id
                    order by e.id desc limit 1) last on true
      where v.clinic_id = ${c.id} and last.to_status <> v.status`;
    expect([consulting, active, positions, history].map((r) => r.length)).toEqual([0, 0, 0, 0]);
  }

  return {
    seedClinic,
    call,
    patient,
    doctorId,
    create,
    queued,
    act,
    done,
    board,
    queueOf,
    nextDay,
    assertConsistent,
  };
}

export const problem = (res: { statusCode: number; json(): unknown }) => [
  res.statusCode,
  Problem.parse(res.json()).code,
];

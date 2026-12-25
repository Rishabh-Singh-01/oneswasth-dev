import { type Appointment, type DoctorSlotsResponse, newId } from "@oneswasth/shared";
import { expect } from "vitest";
import { type QueueClinic, type QueueUser, queueKit } from "./queue-kit";
import type { useApiSuite } from "./suite";

type Doctor = "drA" | "drB";
type Times = { from: string; to: string };

/** What the appointment suites share, on top of the queue's clinic with two doctors. */
export function appointmentKit(suite: ReturnType<typeof useApiSuite>) {
  const queue = queueKit(suite);
  const { admin } = suite.fx;
  const { call, doctorId, patient } = queue;

  /** Open and with both doctors working the same hours on every day of the week. */
  async function seedClinic(hours: Times = { from: "09:00", to: "12:00" }): Promise<QueueClinic> {
    const c = await queue.seedClinic();
    for (const weekday of [1, 2, 3, 4, 5, 6, 7]) {
      await admin`insert into app.clinic_hours (id, clinic_id, weekday, opens_at, closes_at, created_by)
        values (${newId()}, ${c.id}, ${weekday}, ${hours.from}, ${hours.to}, ${c.users.owner.id})`;
      for (const who of ["drA", "drB"] as const) {
        await admin`insert into app.doctor_schedule_blocks (id, clinic_id, doctor_id, weekday, starts_at, ends_at, created_by)
          values (${newId()}, ${c.id}, ${doctorId(c, who)}, ${weekday}, ${hours.from}, ${hours.to}, ${c.users.owner.id})`;
      }
    }
    await admin`update app.doctor_profiles set slot_minutes = 15 where clinic_id = ${c.id}`;
    return c;
  }

  const patch = (c: QueueClinic, url: string, payload: object, who: QueueUser = "reception") =>
    suite.app.inject({
      method: "PATCH",
      url: `/v1${url}`,
      headers: { authorization: `Bearer ${c.users[who].token}` },
      payload,
    });

  /** The clinic's date (Asia/Kolkata) some days from now. */
  const dayFromNow = (days: number): string =>
    new Date(Date.now() + days * 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 10);

  /** A time of the clinic's day as an instant. */
  const at = (time: string, days = 1): string =>
    new Date(`${dayFromNow(days)}T${time}:00+05:30`).toISOString();

  async function slots(c: QueueClinic, who: Doctor = "drA", days = 1) {
    const url = `/doctors/${doctorId(c, who)}/slots?date=${dayFromNow(days)}`;
    const res = await call(c, "GET", url);
    expect(res.statusCode).toBe(200);
    return res.json() as DoctorSlotsResponse;
  }

  type Booking = { patientId?: string; doctorId?: string; startsAt?: string; reason?: string };
  const tryBook = async (c: QueueClinic, booking: Booking = {}) =>
    call(c, "POST", "/appointments", {
      id: newId(),
      doctorId: doctorId(c, "drA"),
      startsAt: at("10:00"),
      patientId: booking.patientId ?? (await patient(c)),
      ...booking,
    });

  async function book(c: QueueClinic, booking: Booking = {}): Promise<Appointment> {
    const res = await tryBook(c, booking);
    expect([res.statusCode, res.json().code]).toEqual([201, undefined]);
    return res.json();
  }

  /**
   * An appointment of today, `minutes` from now. Written into the table: whether today still has a
   * free slot depends on when the suite runs.
   */
  async function bookToday(c: QueueClinic, minutes = 60, booking: Booking = {}) {
    const id = newId();
    const patientId = booking.patientId ?? (await patient(c));
    await admin`insert into app.appointments (id, clinic_id, patient_id, doctor_id, starts_at, slot_minutes, clinic_date, reason, created_by)
      values (${id}, ${c.id}, ${patientId}, ${booking.doctorId ?? doctorId(c, "drA")},
        now() + make_interval(mins => ${minutes}), 5, ${dayFromNow(0)}, ${booking.reason ?? null}, ${c.users.reception.id})`;
    return { id, patientId, version: 1 };
  }

  const act = (
    c: QueueClinic,
    a: Pick<Appointment, "id" | "version">,
    action: "arrive" | "cancel" | "no-show" | "keep" | "correct",
    body: object = {},
  ) =>
    call(c, "POST", `/appointments/${a.id}/${action}`, {
      expectedVersion: a.version,
      ...(action === "arrive" ? { visitId: newId() } : {}),
      ...(action === "correct" ? { to: "scheduled" } : {}),
      ...body,
    });

  /** As `act`, for a step that has to work; returns the appointment. */
  async function done(...args: Parameters<typeof act>): Promise<Appointment> {
    const res = await act(...args);
    expect([res.json().code, res.statusCode < 300]).toEqual([undefined, true]);
    return res.json();
  }

  /** The appointment as it is now, from the table. */
  async function row(id: string) {
    const [found] = await admin`select status, version, attention_reason, kept_reason
      from app.appointments where id = ${id}`;
    return found;
  }

  /** What must hold after any mix of commands, read as superuser. */
  async function assertConsistent(c: QueueClinic): Promise<void> {
    await queue.assertConsistent(c);
    const overlapping = await admin`select a.id from app.appointments a join app.appointments b
        on b.doctor_id = a.doctor_id and b.id > a.id
        and a.starts_at < b.starts_at + make_interval(mins => b.slot_minutes)
        and b.starts_at < a.starts_at + make_interval(mins => a.slot_minutes)
      where a.clinic_id = ${c.id} and a.status in ('scheduled', 'arrived') and b.status in ('scheduled', 'arrived')`;
    const live = await admin`select appointment_id from app.visits
      where clinic_id = ${c.id} and appointment_id is not null and status <> 'cancelled'
      group by 1 having count(*) > 1`;
    const outOfStep = await admin`select a.id from app.appointments a
      left join app.visits v on v.appointment_id = a.id and v.status <> 'cancelled'
      where a.clinic_id = ${c.id} and (
        (a.status = 'completed') <> (coalesce(v.status = 'completed', false))
        or (v.id is not null and a.status not in ('arrived', 'completed')))`;
    const history = await admin`select a.id from app.appointments a
      join lateral (select to_status from app.appointment_events e
                    where e.appointment_id = a.id and e.kind = 'status' order by e.id desc limit 1) last on true
      where a.clinic_id = ${c.id} and last.to_status <> a.status`;
    expect([overlapping, live, outOfStep, history].map((r) => r.length)).toEqual([0, 0, 0, 0]);
  }

  return {
    queue,
    seedClinic,
    patch,
    dayFromNow,
    at,
    slots,
    tryBook,
    book,
    bookToday,
    act,
    done,
    row,
    assertConsistent,
  };
}

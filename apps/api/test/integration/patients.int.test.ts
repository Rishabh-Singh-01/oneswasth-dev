import { type CreatePatientRequest, newId, Problem } from "@oneswasth/shared";
import { beforeAll, describe, expect, it } from "vitest";
import type { FixtureClinic } from "./helpers/fixtures";
import { useApiSuite } from "./helpers/suite";

type Who = "reception" | "doctor";
type Clinic = FixtureClinic<Who>;
const suite = useApiSuite();
/** One clinic per topic, so the lists and numbers of one do not depend on another. */
let main: Clinic;
let searching: Clinic;
let matching: Clinic;
let racing: Clinic;

beforeAll(async () => {
  const users = {
    reception: { roles: ["receptionist" as const] },
    doctor: { roles: ["doctor" as const] },
  };
  [main, searching, matching, racing] = await Promise.all([
    suite.fx.seedClinic({ users }),
    suite.fx.seedClinic({ users }),
    suite.fx.seedClinic({ users }),
    suite.fx.seedClinic({ users }),
  ]);
});

const call = (
  c: Clinic,
  method: "GET" | "PATCH" | "POST",
  url: string,
  payload?: object,
  who: Who = "reception",
) =>
  suite.app.inject({
    method,
    url: `/v1${url}`,
    headers: { authorization: `Bearer ${c.users[who].token}` },
    ...(payload ? { payload } : {}),
  });
type NewPatient = Omit<CreatePatientRequest, "id"> & { id?: string };
const register = (c: Clinic, body: NewPatient) =>
  call(c, "POST", "/patients", { id: newId(), ...body });
/** Registers and returns the patient; fails the test on anything but 201. */
async function registered(c: Clinic, body: NewPatient) {
  const res = await register(c, body);
  expect(res.statusCode).toBe(201);
  return res.json();
}
const problem = (res: { statusCode: number; json(): unknown }) => [
  res.statusCode,
  Problem.parse(res.json()).code,
];
const audits = (id: string) =>
  suite.fx.admin`select * from app.audit_events where entity_id = ${id} order by at`;
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

describe("POST /v1/patients", () => {
  it("needs only a name, numbers from 1001 and audits without personal details", async () => {
    const res = await register(main, { fullName: "  Vandana   Bhosale " });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      id: expect.any(String),
      patientNumber: 1001,
      fullName: "Vandana Bhosale",
      registeredAt: expect.any(String),
      registeredBy: "User reception",
      openCorrections: [],
      version: 1,
    });
    const [row] = await audits(res.json().id);
    expect(row).toMatchObject({ action: "patient.registered", clinic_id: main.id });
    expect(row?.after).toEqual({ patientNumber: 1001, acknowledgedDuplicateIds: [] });
  });

  it("a replay returns the patient, creates nothing and uses no number", async () => {
    const body = { id: newId(), fullName: "Omkar Sawant", mobileE164: "+919800000135" };
    const first = await register(main, body);
    const again = await register(main, body);
    expect([first.statusCode, again.statusCode]).toEqual([201, 200]);
    expect(again.json()).toEqual(first.json());
    expect(await audits(body.id)).toHaveLength(1);
    const next = await registered(main, { fullName: "Zoya Khan" });
    expect(next.patientNumber).toBe(first.json().patientNumber + 1);
  });

  it("a date of birth wins over an age, and gives the age today", async () => {
    const dob = `${Number(today().slice(0, 4)) - 30}-01-01`;
    const p = await registered(main, { fullName: "Priya Nair", dob, ageYears: 77 });
    expect(p).toMatchObject({ dob, ageYears: 30 });
    const [row] = await suite.fx
      .admin`select age_years, age_recorded_on from app.patients where id = ${p.id}`;
    expect(row).toEqual({ age_years: null, age_recorded_on: null });
  });

  it("an age told two years ago has grown by two", async () => {
    const p = await registered(main, { fullName: "Gurpreet Singh", ageYears: 54 });
    expect(p.ageYears).toBe(54);
    await suite.fx.admin`update app.patients
      set age_recorded_on = age_recorded_on - interval '2 years 1 day' where id = ${p.id}`;
    expect((await call(main, "GET", `/patients/${p.id}`)).json().ageYears).toBe(56);
  });

  it("rejects a date of birth in the future", async () => {
    const res = await register(main, { fullName: "Not Yet", dob: "2999-01-01" });
    expect(problem(res)).toEqual([400, "validation_failed"]);
  });
});

describe("possible duplicates", () => {
  const find = async (body: object) => {
    const res = await call(matching, "POST", "/patients/find-duplicates", body);
    expect(res.statusCode).toBe(200);
    return res.json().items as {
      id: string;
      fullName: string;
      reasons: string[];
      likelySame: boolean;
    }[];
  };
  const names = async (body: object) => (await find(body)).map((m) => m.fullName);

  beforeAll(async () => {
    await registered(matching, {
      fullName: "Ramesh Patil",
      mobileE164: "+919811100001",
      ageYears: 54,
      gender: "male",
    });
  });

  it.each([
    ["Ramesh Patil", true],
    ["RAMESH  PATIL", true],
    ["Patil Ramesh", true],
    ["Rames Patil", true],
    ["Rameshwar Patil", true],
    ["Suresh Patil", false], // same surname, another person
    ["Ramesh Kulkarni", false],
    ["Sunita Deshmukh", false],
  ])("name only: %s -> %s", async (fullName, matches) => {
    expect(await names({ fullName })).toEqual(matches ? ["Ramesh Patil"] : []);
  });

  it.each([
    ["an age within 3 years", { ageYears: 57 }, true],
    ["an age 4 years apart", { ageYears: 58 }, false],
    ["another gender", { gender: "female" }, false],
    ["the same gender", { gender: "male" }, true],
  ])("the same name with %s", async (_label, extra, matches) => {
    expect(await names({ fullName: "Ramesh Patil", ...extra })).toHaveLength(matches ? 1 : 0);
  });

  it("the same mobile always matches, and says why", async () => {
    const mobileE164 = "+919811100001";
    const [other] = await find({ fullName: "Sunita Kale", mobileE164, gender: "female" });
    expect(other?.reasons).toEqual(["mobile"]);
    const [same] = await find({ fullName: "Ramesh Patil", mobileE164 });
    expect(same?.reasons).toEqual(["mobile", "name"]);
    expect(await find({})).toEqual([]);
    expect(await find({ gender: "male", ageYears: 54 })).toEqual([]);
  });

  it.each([
    ["the same mobile and name", { fullName: "Ramesh Patil" }, true],
    ["a close spelling of the name", { fullName: "Rames Patil", ageYears: 55 }, true],
    ["another name (family)", { fullName: "Sunita Kale" }, false],
    ["the same name, 20 years younger (a son)", { fullName: "Ramesh Patil", ageYears: 34 }, false],
    ["the same name, another gender", { fullName: "Ramesh Patil", gender: "female" }, false],
  ])("on one mobile, %s: likely the same person or not", async (_label, person, likely) => {
    const [match] = await find({ ...person, mobileE164: "+919811100001" });
    expect(match?.likelySame).toBe(likely);
  });

  it("the same name without the mobile is a match, but not a likely one", async () => {
    const [match] = await find({ fullName: "Ramesh Patil", mobileE164: "+919811199999" });
    expect(match).toMatchObject({ reasons: ["name"], likelySame: false });
  });

  it("a family member: 409 until the match is acknowledged, then registered and audited", async () => {
    const id = newId();
    const person = { fullName: "Sunita Patil", mobileE164: "+919811100001", ageYears: 49 };
    const body = { id, ...person };
    const refused = await register(matching, body);
    expect(problem(refused)).toEqual([409, "possible_duplicate"]);
    expect(refused.body).not.toMatch(/Ramesh|98111/); // no patient data in a problem

    const shown = (await find(person)).map((m) => m.id);
    const wrong = await register(matching, { ...body, acknowledgedDuplicateIds: [newId()] });
    expect(wrong.statusCode).toBe(409);
    const ok = await register(matching, { ...body, acknowledgedDuplicateIds: shown });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().patientNumber).toBe(1002); // the refusals used no number
    const [row] = await audits(id);
    expect(row?.after).toMatchObject({ acknowledgedDuplicateIds: shown });
  });

  it("shows at most 5, and all of them can be acknowledged", async () => {
    const mobileE164 = "+919811100009";
    for (const fullName of ["Aa Bb", "Cc Dd", "Ee Ff", "Gg Hh", "Ii Jj", "Kk Ll", "Mm Nn"]) {
      const acknowledgedDuplicateIds = (await find({ fullName, mobileE164 })).map((m) => m.id);
      await registered(matching, { fullName, mobileE164, acknowledgedDuplicateIds });
    }
    expect(await find({ mobileE164 })).toHaveLength(5);
  });
});

describe("registering at the same time", () => {
  it("the same person twice: one is created, the other is shown the match", async () => {
    const body = { fullName: "Kavita Joshi", mobileE164: "+919811200001" };
    const both = await Promise.all([register(racing, body), register(racing, body)]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([201, 409]);
  });

  it("different people get consecutive numbers with no gap or repeat", async () => {
    const people = [
      "Anil Deshmukh",
      "Farida Shaikh",
      "Joseph Fernandes",
      "Lakshmi Iyer",
      "Tanvi Kale",
    ];
    const all = await Promise.all(people.map((fullName) => registered(racing, { fullName })));
    expect(all.map((p) => p.patientNumber).sort()).toEqual([1002, 1003, 1004, 1005, 1006]);
  });
});

describe("POST /v1/patients/search", () => {
  const search = async (body: object, who: Who = "reception") => {
    const res = await call(searching, "POST", "/patients/search", body, who);
    expect(res.statusCode).toBe(200);
    return res.json() as {
      items: { fullName: string }[];
      nextCursor?: string;
      suggestions?: { fullName: string }[];
    };
  };
  const found = async (query: string) => (await search({ query })).items.map((p) => p.fullName);

  beforeAll(async () => {
    // Registered in this order: numbers 1001 to 1006.
    await registered(searching, { fullName: "Ramesh Patil", mobileE164: "+919823044121" });
    await registered(searching, { fullName: "Lakshmi Iyer", mobileE164: "+917700900102" });
    await registered(searching, { fullName: "José Pinto" });
    await registered(searching, { fullName: "सुनीता देवी", mobileE164: "+916200000555" });
    await registered(searching, { fullName: "Imran 100% Shaikh" });
    await registered(searching, { fullName: "Kiran Kale", mobileE164: "+918800010034" });
  });

  it.each([
    ["ram", ["Ramesh Patil"]],
    ["PATIL ram", ["Ramesh Patil"]],
    ["ramesh iyer", []],
    ["jose", ["José Pinto"]],
    ["सुनी", ["सुनीता देवी"]],
    ["4121", ["Ramesh Patil"]],
    ["98230 44121", ["Ramesh Patil"]],
    ["+91 98230 44121", ["Ramesh Patil"]],
    ["ramesh 9823", ["Ramesh Patil"]],
    ["lakshmi 9823", []],
    ["PAT-1003", ["José Pinto"]],
    ["1002", ["Lakshmi Iyer"]],
    ["1001", ["Ramesh Patil"]],
    ["919", []], // the +91 prefix is not part of the number people search
    ["%", ["Imran 100% Shaikh"]],
    ["_", []],
  ])("%s", async (query, want) => {
    expect(await found(query)).toEqual(want);
  });

  it.each([
    ["rameshh", ["Ramesh Patil"]],
    ["ramish patel", ["Ramesh Patil"]],
    ["laksmi", ["Lakshmi Iyer"]],
    ["सुनिता", ["सुनीता देवी"]],
    ["ramish 9823", ["Ramesh Patil"]],
    ["ramish 7700", undefined], // the digits must still match
    ["suresh patil", undefined], // one word right is not enough
    ["ramesh", undefined], // found, so there is nothing to suggest
    ["zz", undefined],
    ["9999", undefined],
  ])("did you mean, for %s", async (query, want) => {
    const { suggestions } = await search({ query });
    expect(suggestions?.map((p) => p.fullName)).toEqual(want);
  });

  it("an empty search is the whole list, newest first, for a doctor too", async () => {
    const { items, nextCursor } = await search({}, "doctor");
    expect(items.map((p) => p.fullName)).toEqual([
      "Kiran Kale",
      "Imran 100% Shaikh",
      "सुनीता देवी",
      "José Pinto",
      "Lakshmi Iyer",
      "Ramesh Patil",
    ]);
    expect(nextCursor).toBeUndefined();
    const count = await call(searching, "GET", "/patients/count", undefined, "doctor");
    expect(count.json()).toEqual({ count: 6 });
  });

  it("pages without repeats or gaps while a patient is registered", async () => {
    const one = await search({ limit: 3 });
    await registered(searching, { fullName: "Newly Arrived" });
    const two = await search({ limit: 3, cursor: one.nextCursor });
    expect([...one.items, ...two.items].map((p) => p.fullName)).toEqual([
      "Kiran Kale",
      "Imran 100% Shaikh",
      "सुनीता देवी",
      "José Pinto",
      "Lakshmi Iyer",
      "Ramesh Patil",
    ]);
    expect(two.nextCursor).toBeUndefined();
  });

  it("refuses a cursor it did not issue", async () => {
    const position = { k: "x", i: newId() };
    const cursor = Buffer.from(JSON.stringify(position)).toString("base64url");
    for (const bad of ["nonsense", cursor]) {
      const res = await call(searching, "POST", "/patients/search", { cursor: bad });
      expect(problem(res)).toEqual([400, "validation_failed"]);
    }
  });
});

describe("PATCH /v1/patients/{patientId}", () => {
  const patch = (id: string, body: object) => call(main, "PATCH", `/patients/${id}`, body);

  it("changes and clears fields, updates search, and audits old and new values", async () => {
    const p = await registered(main, {
      fullName: "Meena Kulkarni",
      mobileE164: "+919811300001",
      additionalContact: "Baner",
    });
    const res = await patch(p.id, {
      expectedVersion: 1,
      fullName: "Meena  Kulkarni Rao",
      mobileE164: null,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ fullName: "Meena Kulkarni Rao", version: 2 });
    expect(res.json()).not.toHaveProperty("mobileE164");
    expect(res.json().additionalContact).toBe("Baner");
    const hits = await call(main, "POST", "/patients/search", { query: "kulkarni rao" });
    expect(hits.json().items).toHaveLength(1);
    const row = (await audits(p.id)).at(-1);
    expect(row).toMatchObject({
      action: "patient.updated",
      before: { fullName: "Meena Kulkarni", mobileE164: "+919811300001" },
      after: { fullName: "Meena Kulkarni Rao", mobileE164: null },
    });
  });

  it("a date of birth and an age replace each other", async () => {
    const { id } = await registered(main, { fullName: "Sanjay Chavan", ageYears: 55 });
    const withDob = await patch(id, { expectedVersion: 1, dob: "1970-01-01" });
    expect(withDob.json().dob).toBe("1970-01-01");
    const withAge = await patch(id, { expectedVersion: 2, ageYears: 40 });
    expect(withAge.json()).toMatchObject({ ageYears: 40, version: 3 });
    expect(withAge.json()).not.toHaveProperty("dob");
    const cleared = await patch(id, { expectedVersion: 3, ageYears: null, dob: null });
    expect(cleared.json()).not.toHaveProperty("ageYears");
    expect(problem(await patch(id, { expectedVersion: 4, dob: "2999-01-01" }))).toEqual([
      400,
      "validation_failed",
    ]);
  });

  it("an edit that changes nothing keeps the version and writes no audit row", async () => {
    const { id } = await registered(main, { fullName: "Ganesh More", ageYears: 33 });
    const res = await patch(id, { expectedVersion: 1, fullName: "Ganesh More" });
    expect(res.json().version).toBe(1);
    expect(await audits(id)).toHaveLength(1);
  });

  it("a stale version is refused and changes nothing", async () => {
    const { id } = await registered(main, { fullName: "Rekha Jadhav" });
    await patch(id, { expectedVersion: 1, gender: "female" });
    const stale = await patch(id, { expectedVersion: 1, fullName: "Old Tab" });
    expect(problem(stale)).toEqual([409, "stale_version"]);
    expect((await call(main, "GET", `/patients/${id}`)).json().fullName).toBe("Rekha Jadhav");
  });
});

describe("correction suggestions", () => {
  const suggest = (patientId: string, body: object) =>
    call(main, "POST", `/patients/${patientId}/corrections`, body, "doctor");
  const open = async (query = "") =>
    (await call(main, "GET", `/patient-corrections${query}`)).json();
  let patient: { id: string; patientNumber: number };

  beforeAll(async () => {
    patient = await registered(main, { fullName: "Harpreet Kaur", ageYears: 39 });
  });

  it("a doctor suggests, reception sees it in the list and on the patient, and applies it once", async () => {
    const body = { id: newId(), note: "Age should be 49" };
    const first = await suggest(patient.id, body);
    const replay = await suggest(patient.id, body);
    expect([first.statusCode, replay.statusCode]).toEqual([201, 200]);
    const wanted = { id: body.id, note: body.note, status: "open", suggestedBy: "User doctor" };
    expect(first.json()).toMatchObject(wanted);
    expect((await open()).items).toEqual([
      expect.objectContaining({
        ...wanted,
        patientName: "Harpreet Kaur",
        patientNumber: patient.patientNumber,
      }),
    ]);
    const profile = async () => (await call(main, "GET", `/patients/${patient.id}`)).json();
    expect((await profile()).openCorrections).toEqual([expect.objectContaining(wanted)]);

    const applied = await call(main, "POST", `/patient-corrections/${body.id}/apply`);
    expect(applied.json().status).toBe("applied");
    const twice = await call(main, "POST", `/patient-corrections/${body.id}/dismiss`);
    expect(problem(twice)).toEqual([409, "invalid_transition"]);
    expect((await open()).items).toEqual([]);
    // Resolving never edits the patient.
    expect(await profile()).toMatchObject({ ageYears: 39, version: 1, openCorrections: [] });

    const rows = await audits(body.id);
    expect(rows.map((r) => r.action)).toEqual([
      "patient_correction.suggested",
      "patient_correction.applied",
    ]);
    expect(JSON.stringify(rows)).not.toContain("should be 49");
  });

  it("lists oldest first, in pages", async () => {
    const ids = [newId(), newId(), newId()].sort();
    for (const id of ids) {
      expect((await suggest(patient.id, { id, note: "Check the spelling" })).statusCode).toBe(201);
    }
    const one = await open("?limit=2");
    const two = await open(`?limit=2&cursor=${one.nextCursor}`);
    expect([...one.items, ...two.items].map((c: { id: string }) => c.id)).toEqual(ids);
    const dismissed = await call(main, "POST", `/patient-corrections/${ids[0]}/dismiss`);
    expect(dismissed.json().status).toBe("dismissed");
  });

  it("an id already used for another patient is refused", async () => {
    const id = newId();
    await suggest(patient.id, { id, note: "x" });
    const other = await registered(main, { fullName: "Nitin Shinde" });
    expect(problem(await suggest(other.id, { id, note: "x" }))).toEqual([400, "validation_failed"]);
  });
});

describe("the as-you-type rate limit", () => {
  it("is per user: one user's searching does not use up a colleague's", async () => {
    const send = (who: Who) => call(racing, "POST", "/patients/search", {}, who);
    const codes: number[] = [];
    for (let i = 0; i < 121; i++) {
      codes.push((await send("doctor")).statusCode);
    }
    expect(codes.slice(0, 120).every((c) => c === 200)).toBe(true);
    expect(codes[120]).toBe(429);
    expect((await send("reception")).statusCode).toBe(200);
  });
});

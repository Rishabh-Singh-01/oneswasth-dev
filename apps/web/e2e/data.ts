export type Login = { mobile: string; password: string };
/** What `apps/api/test/e2e/serve-data.ts` prints. Doctors are called "User doctor" and so on. */
export type E2eData = Record<
  | "reception"
  | "doctor"
  | "newcomer"
  | "inactive"
  | "notesReception"
  | "notesDoctor"
  | "bookedOwner"
  | "bookedReception"
  | "bookedDoctor"
  | "returningReception"
  | "returningDoctor",
  Login
>;

const KEY = "E2E_DATA";

/** Hands the data from the global setup to the test workers, which inherit its environment. */
export const shareData = (json: string): void => {
  process.env[KEY] = json;
};
export const e2eData = (): E2eData => JSON.parse(process.env[KEY] ?? "{}") as E2eData;

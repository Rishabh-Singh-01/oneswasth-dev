import { setupServer } from "msw/node";
import { CLINIC } from "../features/setup/helpers";
import { MY_QUEUE, QUEUE_BOARD } from "./empty-queue";
import { mockApi } from "./http";

/**
 * The shared MSW server. Started and reset in `test/setup.ts`; add handlers with `server.use`. The
 * frame of every signed-in screen reads the queues and the follow-ups that are due, and a patient's visits,
 * follow-ups and documents are read in many places, so a day without any is there from the start; the clinic's settings say
 * which reminder a new follow-up starts with.
 */
export const server = setupServer(
  mockApi.get("/v1/queues/today", QUEUE_BOARD),
  mockApi.get("/v1/queues/mine", MY_QUEUE),
  mockApi.get("/v1/doctor-availability", { items: [] }),
  mockApi.get("/v1/clinic", CLINIC),
  mockApi.get("/v1/follow-ups/count", { due: 0 }),
  mockApi.get("/v1/patients/{patientId}/documents", { items: [], count: 0, errorCount: 0 }),
  mockApi.get("/v1/patients/{patientId}/visits", { items: [], clinicDate: QUEUE_BOARD.clinicDate }),
  mockApi.get("/v1/patients/{patientId}/follow-ups", {
    items: [],
    clinicDate: QUEUE_BOARD.clinicDate,
  }),
);

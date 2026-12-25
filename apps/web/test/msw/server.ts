import { setupServer } from "msw/node";
import { MY_QUEUE, QUEUE_BOARD } from "./empty-queue";
import { mockApi } from "./http";

/**
 * The shared MSW server. Started and reset in `test/setup.ts`; add handlers with `server.use`. The
 * frame of every signed-in screen reads the queues, so an empty day is there from the start.
 */
export const server = setupServer(
  mockApi.get("/v1/queues/today", QUEUE_BOARD),
  mockApi.get("/v1/queues/mine", MY_QUEUE),
  mockApi.get("/v1/doctor-availability", { items: [] }),
);

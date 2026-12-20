import { setupServer } from "msw/node";

/** The shared MSW server. Started and reset in `test/setup.ts`; add handlers with `server.use`. */
export const server = setupServer();

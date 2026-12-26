import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterAll, afterEach } from "vitest";
import { server } from "./msw/server";

// The first `findBy*` of a file waits for the session, the shell and a lazily imported page to
// render from cold. On a slow CI runner that passes the 1 s default with the page still blank,
// so the budget is raised for every wait. Assertions are unchanged; nothing is retried (TEST-STYLE-3).
configure({ asyncUtilTimeout: 5000 });

// Started at the top level, not in `beforeAll`: `openapi-fetch` captures `globalThis.fetch` when
// the client module is imported, so MSW must patch fetch before any test file imports the app.
// A request without a handler fails the test instead of reaching the network (TEST-WEB-2).
server.listen({ onUnhandledFrame: "error" });
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach } from "vitest";
import { server } from "./msw/server";

// Started at the top level, not in `beforeAll`: `openapi-fetch` captures `globalThis.fetch` when
// the client module is imported, so MSW must patch fetch before any test file imports the app.
// A request without a handler fails the test instead of reaching the network (TEST-WEB-2).
server.listen({ onUnhandledFrame: "error" });
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

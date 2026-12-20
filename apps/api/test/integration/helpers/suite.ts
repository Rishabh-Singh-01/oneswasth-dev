import { afterAll, beforeAll } from "vitest";
import type { buildApp } from "../../../src/app";
import { closeDb, initDb } from "../../../src/db/client";
import { URLS } from "../env";
import { createFixtures } from "./fixtures";
import { type CollectedRoute, makeTestApp } from "./test-app";

/** Opens the API DB pool before the file's tests and closes it after. */
export function useDb(max = 5): void {
  beforeAll(() => initDb(URLS.api, { max }));
  afterAll(() => closeDb());
}

/**
 * The shared setup of a suite that drives the real app with real fixtures: DB pool, the app (with
 * its routes recorded, plus test-only routes from `extend`) and `createFixtures()`, all closed and
 * cleaned up afterwards. Call it once at the top of the file; its hooks run before the file's own
 * `beforeAll` (so fixtures can be seeded there) and after its `afterAll`. Read `suite.app`,
 * `suite.routes` and `suite.fx` inside tests and hooks.
 */
export function useApiSuite(
  opts: { extend?: (app: Awaited<ReturnType<typeof buildApp>>) => void } = {},
) {
  const fx = createFixtures();
  let app: Awaited<ReturnType<typeof makeTestApp>>["app"] | undefined;
  let routes: CollectedRoute[] = [];

  beforeAll(async () => {
    initDb(URLS.api, { max: 5 });
    ({ app, routes } = await makeTestApp(opts.extend));
  });
  afterAll(async () => {
    await app?.close();
    await closeDb();
    await fx.cleanup();
  });

  return {
    fx,
    get app() {
      if (!app) {
        throw new Error("useApiSuite: the app is only available inside tests and hooks");
      }
      return app;
    },
    get routes() {
      return routes;
    },
  };
}

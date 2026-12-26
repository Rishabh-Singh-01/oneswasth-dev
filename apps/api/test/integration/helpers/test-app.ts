import { buildApp } from "../../../src/app";
import { loadApiEnv } from "../../../src/config/env";
import { URLS } from "../env";

export type CollectedRoute = { methods: string[]; url: string; access: unknown };

/**
 * The real app with every route recorded as it registers. `extend` adds test-only routes before
 * the app is ready (they go through the same auth hooks and are recorded too).
 */
export async function makeTestApp(extend?: (app: Awaited<ReturnType<typeof buildApp>>) => void) {
  const routes: CollectedRoute[] = [];
  const app = await buildApp(
    loadApiEnv({
      APP_ENV: "local",
      LOG_LEVEL: "silent",
      DATABASE_URL_API: URLS.api,
      SUPABASE_URL: URLS.supabaseUrl,
      SUPABASE_PUBLISHABLE_KEY: URLS.publishableKey,
      SUPABASE_STORAGE_PASSWORD: URLS.storagePassword,
    }),
    {
      onRoute: (r) =>
        routes.push({
          methods: [r.method].flat().filter((m) => m !== "HEAD" && m !== "OPTIONS"),
          url: r.url,
          access: r.config?.access,
        }),
    },
  );
  extend?.(app);
  await app.ready();
  // Only routes under the access guard. (`/v1/openapi.json` is the one exempt route; any other
  // /v1 route without an access config would already have failed the app's boot.)
  return {
    app,
    routes: routes.filter((r) => r.url.startsWith("/v1") && r.access && r.methods.length),
  };
}

export const routeKey = (method: string, url: string): string => `${method} ${url}`;

/** Every `METHOD /v1/url` the app serves. */
export const routeKeys = (routes: CollectedRoute[]): string[] =>
  routes.flatMap((r) => r.methods.map((m) => routeKey(m, r.url)));

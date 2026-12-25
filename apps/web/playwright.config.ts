import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against the real API and the local Supabase stack (TEST-E2E-1). Ports of their
 * own, so they run next to `pnpm dev`. Browsers live inside the project (`e2e:install`).
 */
const API_PORT = 3100;
const WEB_PORT = 5174;
const WEB_URL = `http://localhost:${WEB_PORT}`;
const API_URL = `http://localhost:${API_PORT}`;
const OUT_DIR = "node_modules/.e2e-dist";
const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  outputDir: "node_modules/.e2e-results",
  globalSetup: "./e2e/global-setup.ts",
  // Each file has its own users and patients.
  fullyParallel: false,
  workers: 3,
  forbidOnly: isCi,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: isCi ? [["list"], ["github"]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
    baseURL: WEB_URL,
    timezoneId: "Asia/Kolkata",
    // Made-up patients only, so traces are safe to keep.
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node_modules/.bin/tsx --env-file-if-exists=.env src/server.ts",
      cwd: resolve(import.meta.dirname, "../api"),
      url: `${API_URL}/health`,
      env: { APP_ENV: "local", PORT: String(API_PORT), CORS_ORIGINS: WEB_URL, LOG_LEVEL: "warn" },
    },
    {
      command: `vite build --outDir ${OUT_DIR} --logLevel warn && vite preview --outDir ${OUT_DIR} --port ${WEB_PORT} --strictPort`,
      url: WEB_URL,
      env: { VITE_API_URL: API_URL },
    },
  ],
});

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "apps/web",
      {
        test: {
          name: "shared",
          environment: "node",
          include: ["packages/shared/test/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "api-unit",
          environment: "node",
          include: ["apps/api/test/unit/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "api-int",
          environment: "node",
          include: ["apps/api/test/integration/**/*.int.test.ts"],
          globalSetup: ["apps/api/test/integration/global-setup.ts"],
          // Every file seeds and removes its own clinics, so files can run side by side. Limited:
          // each has its own database connections.
          maxWorkers: 4,
          testTimeout: 20_000,
          hookTimeout: 20_000,
        },
      },
    ],
  },
});

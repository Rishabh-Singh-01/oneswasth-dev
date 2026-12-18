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
          passWithNoTests: true,
        },
      },
      {
        test: {
          name: "api-int",
          environment: "node",
          include: ["apps/api/test/integration/**/*.int.test.ts"],
          globalSetup: ["apps/api/test/integration/global-setup.ts"],
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 20_000,
        },
      },
    ],
  },
});

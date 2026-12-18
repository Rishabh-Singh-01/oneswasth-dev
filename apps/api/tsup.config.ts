import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    server: "src/server.ts",
    worker: "src/worker.ts",
    cli: "src/cli/index.ts",
    migrate: "src/migrate.ts",
  },
  format: ["esm"],
  platform: "node",
  target: "node24",
  sourcemap: true,
  clean: true,
  // shared ships TS source (no build step), so inline it; everything else stays external.
  noExternal: ["@oneswasth/shared"],
});

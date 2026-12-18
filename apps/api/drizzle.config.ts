import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/*.ts",
  out: "./db/migrations",
  schemaFilter: ["app"],
  migrations: { schema: "drizzle", table: "__drizzle_migrations" },
  // Only needed by commands that touch the DB (e.g. `drizzle-kit push/studio`); `generate` doesn't.
  dbCredentials: { url: process.env.DATABASE_URL_MIGRATE ?? "" },
});

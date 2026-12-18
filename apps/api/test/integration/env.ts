/** Local-stack defaults (match apps/api/.env.example). Integration tests only run against local. */
export const URLS = {
  api: process.env.DATABASE_URL_API ?? "postgres://app_api:dev_app_api_pw@127.0.0.1:54322/postgres",
  worker:
    process.env.DATABASE_URL_WORKER ??
    "postgres://app_worker:dev_app_worker_pw@127.0.0.1:54322/postgres",
  owner:
    process.env.DATABASE_URL_MIGRATE ??
    "postgres://app_owner:dev_app_owner_pw@127.0.0.1:54322/postgres",
  admin: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
};

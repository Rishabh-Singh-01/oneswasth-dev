import { DEV_PASSWORDS, LOCAL_ADMIN_URL } from "../../scripts/lib/local-db";

const LOCAL_DB = "127.0.0.1:54322/postgres";
const localUrl = (role: keyof typeof DEV_PASSWORDS) =>
  `postgres://${role}:${encodeURIComponent(DEV_PASSWORDS[role])}@${LOCAL_DB}`;

/** Local-stack defaults (match apps/api/.env.example). Integration tests only run against local. */
export const URLS = {
  api: process.env.DATABASE_URL_API ?? localUrl("app_api"),
  worker: process.env.DATABASE_URL_WORKER ?? localUrl("app_worker"),
  owner: process.env.DATABASE_URL_MIGRATE ?? localUrl("app_owner"),
  admin: LOCAL_ADMIN_URL,
};

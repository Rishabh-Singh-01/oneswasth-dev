-- OneSwasth DB bootstrap. Run as `postgres`, once per environment. Fully idempotent.
--   local:   `pnpm db:bootstrap` (also sets dev login passwords)
--   staging/prod: paste into the Supabase SQL editor, then run the three ALTER ROLE ... LOGIN
--   PASSWORD statements from docs/runbooks/ENVIRONMENTS.md. NO passwords live in this file.

-- 1. Roles (NOLOGIN here; login + password are granted out-of-band) -------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_owner') THEN
    CREATE ROLE app_owner NOLOGIN NOBYPASSRLS;   -- owns schemas, runs DDL/migrations
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_api') THEN
    CREATE ROLE app_api NOLOGIN NOBYPASSRLS;     -- API runtime: DML only, RLS enforced
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_worker') THEN
    CREATE ROLE app_worker NOLOGIN NOBYPASSRLS;  -- worker runtime: DML + owns pgboss schema
  END IF;
END $$;

-- postgres must be able to SET ROLE to the owners to create schemas owned by them.
GRANT app_owner, app_worker TO CURRENT_USER WITH SET TRUE;

DO $$
BEGIN
  EXECUTE format('GRANT CREATE ON DATABASE %I TO app_owner', current_database());
END $$;

-- 2. Schemas ------------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS app     AUTHORIZATION app_owner;
CREATE SCHEMA IF NOT EXISTS drizzle AUTHORIZATION app_owner;   -- drizzle migrations table
CREATE SCHEMA IF NOT EXISTS pgboss  AUTHORIZATION app_worker;  -- pg-boss creates its tables here

-- 3. Lockdown: Supabase's Data API roles get nothing on our schemas ------------------------
DO $$
DECLARE
  r text;
  s text;
BEGIN
  FOREACH s IN ARRAY ARRAY['app', 'drizzle', 'pgboss'] LOOP
    EXECUTE format('REVOKE ALL ON SCHEMA %I FROM PUBLIC', s);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON SCHEMA %I FROM %I', s, r);
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- 4. Runtime roles: schema access (no CREATE: they can never alter the schema) --------------
GRANT USAGE ON SCHEMA app TO app_api, app_worker;

-- pg_trgm (name similarity for the duplicate check, P3). It lives in Supabase's `extensions`
-- schema, which the runtime roles cannot use by default. Migrations cannot do this: app_owner has
-- no rights there. No table in it is ours; the roles only get to call its functions.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
GRANT USAGE ON SCHEMA extensions TO app_api, app_worker;

-- 5. Default privileges for everything app_owner creates later ------------------------------
-- No implicit PUBLIC execute on functions app_owner creates (applies to all its schemas).
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app REVOKE ALL ON TABLES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app REVOKE ALL ON SEQUENCES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app REVOKE ALL ON FUNCTIONS FROM %I', r);
    END IF;
  END LOOP;
END $$;

-- Future tables are readable and writable by the runtime roles, but NOT deletable: "no hard
-- deletes" must not depend on every migration remembering a REVOKE. A table that really needs
-- DELETE grants it explicitly. Append-only tables also get UPDATE revoked per table in the
-- migration that creates them (see CLAUDE.md).
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app
  GRANT SELECT, INSERT, UPDATE ON TABLES TO app_api, app_worker;
-- Environments bootstrapped before this change still carry DELETE in their defaults: remove it.
-- (Idempotent. Tables that already exist keep their own grants; migrations revoke those.)
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app
  REVOKE DELETE ON TABLES FROM app_api, app_worker;
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app
  GRANT USAGE, SELECT ON SEQUENCES TO app_api, app_worker;
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app
  GRANT EXECUTE ON FUNCTIONS TO app_api, app_worker;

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
    CREATE ROLE app_worker NOLOGIN NOBYPASSRLS;  -- worker runtime: owns pgboss schema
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

-- Future tables are readable and writable by the API, but NOT deletable: "no hard
-- deletes" must not depend on every migration remembering a REVOKE. A table that really needs
-- DELETE grants it explicitly. Append-only tables also get UPDATE revoked per table in the
-- migration that creates them (see CLAUDE.md).
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app
  GRANT SELECT, INSERT, UPDATE ON TABLES TO app_api;
-- Environments bootstrapped before this change still carry DELETE in their defaults: remove it.
-- (Idempotent. Tables that already exist keep their own grants; migrations revoke those.)
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app
  REVOKE DELETE ON TABLES FROM app_api, app_worker;
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app
  GRANT USAGE, SELECT ON SEQUENCES TO app_api;
-- The worker gets nothing by default: the migration that gives it a job grants what the job needs.
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app
  REVOKE ALL ON TABLES FROM app_worker;
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app
  REVOKE ALL ON SEQUENCES FROM app_worker;
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app
  GRANT EXECUTE ON FUNCTIONS TO app_api, app_worker;

-- 6. Realtime signals (P4, ADR §5) ----------------------------------------------------------
-- The browser gets a "something changed" signal with ids only, never data. Two narrow SECURITY
-- DEFINER functions in a private schema (not exposed by the Data API) are the only exception to
-- "no security-definer functions": app_api has no rights on `realtime`, and `authenticated` must
-- not get any on `app`. Owned by postgres; bodies are resolved when called, so this file can run
-- before the migrations.
CREATE SCHEMA IF NOT EXISTS live;
REVOKE ALL ON SCHEMA live FROM PUBLIC;
GRANT USAGE ON SCHEMA live TO app_api, app_worker, authenticated;

-- Sends to the caller's own clinic only: the topic comes from the transaction's clinic context.
-- realtime.send never raises; it turns a failure into a WARNING, which the API logs.
CREATE OR REPLACE FUNCTION live.signal(entity text, id uuid, doctor_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  clinic text := nullif(current_setting('app.clinic_id', true), '');
BEGIN
  IF clinic IS NULL THEN
    RAISE EXCEPTION 'live.signal needs a clinic context';
  END IF;
  PERFORM realtime.send(
    jsonb_build_object('entity', entity, 'entityId', id, 'doctorId', doctor_id),
    'changed', 'clinic:' || clinic, true);
END $$;

-- May the signed-in user listen to this topic? Checked by Realtime when a browser subscribes.
CREATE OR REPLACE FUNCTION live.can_join(topic text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RETURN EXISTS (
    SELECT FROM app.clinic_memberships m
    JOIN app.users u ON u.id = m.user_id
    JOIN app.clinics c ON c.id = m.clinic_id
    WHERE 'clinic:' || m.clinic_id = topic
      AND m.user_id = auth.uid()
      AND m.status = 'active'
      AND u.status = 'active'
      AND c.subscription_status = 'active'
      AND c.suspended_at IS NULL
  );
END $$;

REVOKE ALL ON FUNCTION live.signal(text, uuid, uuid), live.can_join(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION live.signal(text, uuid, uuid) TO app_api, app_worker;
GRANT EXECUTE ON FUNCTION live.can_join(text) TO authenticated;

-- Listening only. There is no INSERT policy, so a browser cannot broadcast.
DROP POLICY IF EXISTS clinic_members_listen ON realtime.messages;
CREATE POLICY clinic_members_listen ON realtime.messages FOR SELECT TO authenticated
  USING (extension = 'broadcast' AND (SELECT live.can_join((SELECT realtime.topic()))));

-- 7. Document files (P7, ADR §7) ------------------------------------------------------------
-- A private bucket. The API signs in to Storage as a service account (`cli storage:setup`), marked
-- in `app_metadata`, which only the Auth admin API can write. That account may add and read files
-- here and nothing else: with no UPDATE or DELETE policy, a stored file can never be changed.
-- Nobody else has a policy, so a clinic user's own token reaches no file.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('documents', 'documents', false, 10485760,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO UPDATE SET
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

DROP POLICY IF EXISTS documents_service_select ON storage.objects;
CREATE POLICY documents_service_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'documents'
    AND (SELECT auth.jwt()) -> 'app_metadata' ->> 'service' = 'documents');
DROP POLICY IF EXISTS documents_service_insert ON storage.objects;
CREATE POLICY documents_service_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents'
    AND (SELECT auth.jwt()) -> 'app_metadata' ->> 'service' = 'documents');

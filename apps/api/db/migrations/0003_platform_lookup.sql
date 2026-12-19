-- Directory lookups for platform support tooling (P1, WP5).
-- The admin CLI takes `--clinic <code>` and `--mobile <number>`, but under RLS a clinic or user is
-- invisible until a context names it. Two narrow read-only settings fix that without a
-- security-definer function or a BYPASSRLS role:
--   app.lookup_clinic_code -> makes the one clinic with that code visible
--   app.lookup_mobile      -> makes the one user with that mobile number visible
-- Only withAdminLookupTx (db/with-admin-tx.ts, depcruise: admin-tx-cli-only) sets them. They widen
-- SELECT only; INSERT/UPDATE policies are unchanged, and no new table is referenced, so the
-- policies still cannot recurse.
CREATE OR REPLACE FUNCTION app.lookup_clinic_code() RETURNS text
  LANGUAGE sql STABLE
  AS $$ select nullif(current_setting('app.lookup_clinic_code', true), '') $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.lookup_mobile() RETURNS text
  LANGUAGE sql STABLE
  AS $$ select nullif(current_setting('app.lookup_mobile', true), '') $$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.lookup_clinic_code(), app.lookup_mobile() TO app_api, app_worker;
--> statement-breakpoint
ALTER POLICY clinics_select ON app.clinics
  USING (
    id = app.current_clinic_id()
    OR id IN (SELECT clinic_id FROM app.clinic_memberships WHERE user_id = app.current_user_id())
    OR code = app.lookup_clinic_code()
  );
--> statement-breakpoint
ALTER POLICY users_select ON app.users
  USING (
    id = app.current_user_id()
    OR id IN (SELECT user_id FROM app.clinic_memberships WHERE clinic_id = app.current_clinic_id())
    OR mobile_e164 = app.lookup_mobile()
  );

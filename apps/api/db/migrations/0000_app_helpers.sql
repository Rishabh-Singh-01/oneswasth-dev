-- Context helpers read by RLS policies (P1+). Values are set per transaction by withClinicTx().
-- `missing_ok = true` + nullif => unset context yields NULL, so policies match no rows.
CREATE OR REPLACE FUNCTION app.current_clinic_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ select nullif(current_setting('app.clinic_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.current_user_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.current_clinic_id(), app.current_user_id() TO app_api, app_worker;

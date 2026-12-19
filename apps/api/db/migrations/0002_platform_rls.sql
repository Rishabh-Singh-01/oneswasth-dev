-- Row-level security and privileges for the platform tables (P1, WP2).
-- Context comes from app.current_clinic_id() / app.current_user_id() (0000_app_helpers.sql), set
-- per transaction by withClinicTx. Unset context yields NULL, so a policy matches no rows.
--
-- No policy references a table whose policy references it back, so evaluation cannot recurse:
--   clinics -> clinic_memberships        (memberships never reads clinics or users)
--   users   -> clinic_memberships
-- No DELETE policy exists anywhere: deletes match no rows (no hard deletes, CLAUDE.md).

ALTER TABLE app.clinics            ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.clinics            FORCE  ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.users              ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.users              FORCE  ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.clinic_memberships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.clinic_memberships FORCE  ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.audit_events       ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.audit_events       FORCE  ROW LEVEL SECURITY;
--> statement-breakpoint

-- clinics: the current clinic, or any clinic the current user is a member of (auth lookup) ------
CREATE POLICY clinics_select ON app.clinics FOR SELECT TO app_api, app_worker
  USING (
    id = app.current_clinic_id()
    OR id IN (SELECT clinic_id FROM app.clinic_memberships WHERE user_id = app.current_user_id())
  );
--> statement-breakpoint
CREATE POLICY clinics_insert ON app.clinics FOR INSERT TO app_api, app_worker
  WITH CHECK (id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY clinics_update ON app.clinics FOR UPDATE TO app_api, app_worker
  USING (id = app.current_clinic_id())
  WITH CHECK (id = app.current_clinic_id());
--> statement-breakpoint

-- clinic_memberships: the current clinic's rows, or the current user's own rows ----------------
CREATE POLICY memberships_select ON app.clinic_memberships FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id() OR user_id = app.current_user_id());
--> statement-breakpoint
CREATE POLICY memberships_insert ON app.clinic_memberships FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY memberships_update ON app.clinic_memberships FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint

-- users: the current user, or members of the current clinic -------------------------------------
-- UPDATE is own-row only. P2 widens it so an owner can deactivate staff.
CREATE POLICY users_select ON app.users FOR SELECT TO app_api, app_worker
  USING (
    id = app.current_user_id()
    OR id IN (SELECT user_id FROM app.clinic_memberships WHERE clinic_id = app.current_clinic_id())
  );
--> statement-breakpoint
CREATE POLICY users_insert ON app.users FOR INSERT TO app_api, app_worker
  WITH CHECK (id = app.current_user_id());
--> statement-breakpoint
CREATE POLICY users_update ON app.users FOR UPDATE TO app_api, app_worker
  USING (id = app.current_user_id())
  WITH CHECK (id = app.current_user_id());
--> statement-breakpoint

-- audit_events: written and read within the current clinic; platform-level events (clinic_id
-- NULL) can be written only when no clinic context is set, and are never readable by tenants.
CREATE POLICY audit_select ON app.audit_events FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY audit_insert ON app.audit_events FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id IS NOT DISTINCT FROM app.current_clinic_id());
--> statement-breakpoint

-- Privileges: audit is append-only; nothing here is ever hard-deleted ---------------------------
REVOKE UPDATE, DELETE, TRUNCATE ON app.audit_events FROM app_api, app_worker;
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON app.clinics, app.users, app.clinic_memberships FROM app_api, app_worker;

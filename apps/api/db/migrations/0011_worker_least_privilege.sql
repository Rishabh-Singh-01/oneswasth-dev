-- The worker only runs a heartbeat (P8 adds jobs), yet it could read and change every clinic table,
-- consultation notes included. It keeps its pgboss schema. A later migration that gives it a job
-- grants what that job needs; the RLS policies that name app_worker stay and apply then.
REVOKE ALL ON ALL TABLES IN SCHEMA app FROM app_worker;
--> statement-breakpoint
REVOKE ALL ON ALL SEQUENCES IN SCHEMA app FROM app_worker;
--> statement-breakpoint
-- Tables created from now on. bootstrap.sql says the same; this covers databases set up before it.
ALTER DEFAULT PRIVILEGES IN SCHEMA app REVOKE ALL ON TABLES FROM app_worker;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA app REVOKE ALL ON SEQUENCES FROM app_worker;

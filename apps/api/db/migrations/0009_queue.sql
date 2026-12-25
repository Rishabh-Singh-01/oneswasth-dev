-- Hand edit (re-apply if this file is regenerated): the exclusion constraint and the RLS + grants
-- section are appended (BE-DB-4). Same pattern as 0008_patients.sql.
CREATE TYPE "app"."availability" AS ENUM('available', 'delayed', 'temporarily_unavailable', 'absent');--> statement-breakpoint
CREATE TYPE "app"."visit_queue_event_kind" AS ENUM('reorder', 'reassign');--> statement-breakpoint
CREATE TYPE "app"."visit_status" AS ENUM('registered', 'waiting', 'consulting', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "app"."visit_type" AS ENUM('walk_in', 'appointment');--> statement-breakpoint
CREATE TABLE "app"."clinic_day_closures" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"clinic_date" date NOT NULL,
	"closed_by" uuid NOT NULL,
	"closed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"unresolved_snapshot" jsonb NOT NULL,
	"reopened_by" uuid,
	"reopened_at" timestamp with time zone,
	CONSTRAINT "clinic_day_closures_reopened_check" CHECK (("app"."clinic_day_closures"."reopened_at" is null) = ("app"."clinic_day_closures"."reopened_by" is null))
);
--> statement-breakpoint
CREATE TABLE "app"."doctor_availability" (
	"doctor_id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"status" "app"."availability" NOT NULL,
	"clinic_date" date NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."doctor_queue_days" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"doctor_id" uuid NOT NULL,
	"clinic_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_queue_days_doctor_id_clinic_date_key" UNIQUE("doctor_id","clinic_date"),
	CONSTRAINT "doctor_queue_days_clinic_id_id_doctor_id_key" UNIQUE("clinic_id","id","doctor_id")
);
--> statement-breakpoint
CREATE TABLE "app"."visit_counters" (
	"clinic_id" uuid PRIMARY KEY NOT NULL,
	"last_number" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."visit_queue_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"visit_id" uuid NOT NULL,
	"kind" "app"."visit_queue_event_kind" NOT NULL,
	"from_doctor_id" uuid NOT NULL,
	"to_doctor_id" uuid NOT NULL,
	"from_position" integer NOT NULL,
	"to_position" integer NOT NULL,
	"actor_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."visit_status_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"visit_id" uuid NOT NULL,
	"from_status" "app"."visit_status",
	"to_status" "app"."visit_status" NOT NULL,
	"is_correction" boolean DEFAULT false NOT NULL,
	"corrects_event_id" uuid,
	"is_auto" boolean DEFAULT false NOT NULL,
	"cause_event_id" uuid,
	"actor_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."visits" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"visit_number" integer NOT NULL,
	"patient_id" uuid NOT NULL,
	"doctor_id" uuid,
	"queue_day_id" uuid,
	"visit_type" "app"."visit_type" NOT NULL,
	"status" "app"."visit_status" NOT NULL,
	"position" integer,
	"clinic_date" date NOT NULL,
	"reason" text,
	"registered_at" timestamp with time zone NOT NULL,
	"waiting_at" timestamp with time zone,
	"consulting_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_from" "app"."visit_status",
	"cancel_reason" text,
	"replaced_visit_id" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "visits_clinic_id_id_key" UNIQUE("clinic_id","id"),
	CONSTRAINT "visits_clinic_id_visit_number_key" UNIQUE("clinic_id","visit_number"),
	CONSTRAINT "visits_position_check" CHECK (("app"."visits"."status" = 'waiting') = ("app"."visits"."position" is not null)),
	CONSTRAINT "visits_queue_day_check" CHECK ("app"."visits"."status" in ('registered', 'cancelled')
        or ("app"."visits"."doctor_id" is not null and "app"."visits"."queue_day_id" is not null)),
	CONSTRAINT "visits_cancelled_check" CHECK (("app"."visits"."status" = 'cancelled') = ("app"."visits"."cancelled_at" is not null)
        and ("app"."visits"."status" = 'cancelled') = ("app"."visits"."cancelled_from" is not null)),
	CONSTRAINT "visits_reason_check" CHECK (char_length("app"."visits"."reason") between 1 and 200),
	CONSTRAINT "visits_cancel_reason_check" CHECK (char_length("app"."visits"."cancel_reason") between 1 and 200)
);
--> statement-breakpoint
ALTER TABLE "app"."clinic_day_closures" ADD CONSTRAINT "clinic_day_closures_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_day_closures" ADD CONSTRAINT "clinic_day_closures_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_day_closures" ADD CONSTRAINT "clinic_day_closures_reopened_by_users_id_fk" FOREIGN KEY ("reopened_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_availability" ADD CONSTRAINT "doctor_availability_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_availability" ADD CONSTRAINT "doctor_availability_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_availability" ADD CONSTRAINT "doctor_availability_doctor_fkey" FOREIGN KEY ("clinic_id","doctor_id") REFERENCES "app"."doctor_profiles"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_queue_days" ADD CONSTRAINT "doctor_queue_days_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_queue_days" ADD CONSTRAINT "doctor_queue_days_doctor_fkey" FOREIGN KEY ("clinic_id","doctor_id") REFERENCES "app"."doctor_profiles"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_counters" ADD CONSTRAINT "visit_counters_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_queue_events" ADD CONSTRAINT "visit_queue_events_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_queue_events" ADD CONSTRAINT "visit_queue_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_queue_events" ADD CONSTRAINT "visit_queue_events_visit_fkey" FOREIGN KEY ("clinic_id","visit_id") REFERENCES "app"."visits"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_status_events" ADD CONSTRAINT "visit_status_events_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_status_events" ADD CONSTRAINT "visit_status_events_corrects_event_id_visit_status_events_id_fk" FOREIGN KEY ("corrects_event_id") REFERENCES "app"."visit_status_events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_status_events" ADD CONSTRAINT "visit_status_events_cause_event_id_visit_status_events_id_fk" FOREIGN KEY ("cause_event_id") REFERENCES "app"."visit_status_events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_status_events" ADD CONSTRAINT "visit_status_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visit_status_events" ADD CONSTRAINT "visit_status_events_visit_fkey" FOREIGN KEY ("clinic_id","visit_id") REFERENCES "app"."visits"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visits" ADD CONSTRAINT "visits_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visits" ADD CONSTRAINT "visits_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visits" ADD CONSTRAINT "visits_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visits" ADD CONSTRAINT "visits_patient_fkey" FOREIGN KEY ("clinic_id","patient_id") REFERENCES "app"."patients"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visits" ADD CONSTRAINT "visits_doctor_fkey" FOREIGN KEY ("clinic_id","doctor_id") REFERENCES "app"."doctor_profiles"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visits" ADD CONSTRAINT "visits_queue_day_fkey" FOREIGN KEY ("clinic_id","queue_day_id","doctor_id") REFERENCES "app"."doctor_queue_days"("clinic_id","id","doctor_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."visits" ADD CONSTRAINT "visits_replaced_visit_fkey" FOREIGN KEY ("clinic_id","replaced_visit_id") REFERENCES "app"."visits"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_day_closures_one_open" ON "app"."clinic_day_closures" USING btree ("clinic_id","clinic_date") WHERE "app"."clinic_day_closures"."reopened_at" is null;--> statement-breakpoint
CREATE INDEX "visit_queue_events_visit_idx" ON "app"."visit_queue_events" USING btree ("clinic_id","visit_id","id");--> statement-breakpoint
CREATE INDEX "visit_status_events_visit_idx" ON "app"."visit_status_events" USING btree ("clinic_id","visit_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "visits_one_active_per_patient" ON "app"."visits" USING btree ("clinic_id","patient_id") WHERE "app"."visits"."status" in ('waiting', 'consulting');--> statement-breakpoint
CREATE UNIQUE INDEX "visits_one_consulting_per_queue_day" ON "app"."visits" USING btree ("queue_day_id") WHERE "app"."visits"."status" = 'consulting';--> statement-breakpoint
CREATE INDEX "visits_clinic_id_clinic_date_idx" ON "app"."visits" USING btree ("clinic_id","clinic_date");--> statement-breakpoint
CREATE INDEX "visits_open_idx" ON "app"."visits" USING btree ("clinic_id","clinic_date") WHERE "app"."visits"."status" in ('registered', 'waiting', 'consulting');--> statement-breakpoint
CREATE INDEX "visits_clinic_id_patient_id_idx" ON "app"."visits" USING btree ("clinic_id","patient_id");
--> statement-breakpoint
-- One position per waiting visit in a queue. Deferrable, so one UPDATE can swap two neighbours;
-- a partial unique index cannot do that.
ALTER TABLE app.visits ADD CONSTRAINT visits_waiting_position_excl
  EXCLUDE USING btree (queue_day_id WITH =, position WITH =) WHERE (status = 'waiting')
  DEFERRABLE INITIALLY IMMEDIATE;
--> statement-breakpoint
ALTER TABLE app.visit_counters ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.visit_counters FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY visit_counters_select ON app.visit_counters FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY visit_counters_insert ON app.visit_counters FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY visit_counters_update ON app.visit_counters FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.doctor_queue_days ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.doctor_queue_days FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY doctor_queue_days_select ON app.doctor_queue_days FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY doctor_queue_days_insert ON app.doctor_queue_days FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY doctor_queue_days_update ON app.doctor_queue_days FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.visits ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.visits FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY visits_select ON app.visits FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY visits_insert ON app.visits FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY visits_update ON app.visits FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.visit_status_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.visit_status_events FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY visit_status_events_select ON app.visit_status_events FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY visit_status_events_insert ON app.visit_status_events FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.visit_queue_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.visit_queue_events FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY visit_queue_events_select ON app.visit_queue_events FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY visit_queue_events_insert ON app.visit_queue_events FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.doctor_availability ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.doctor_availability FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY doctor_availability_select ON app.doctor_availability FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY doctor_availability_insert ON app.doctor_availability FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY doctor_availability_update ON app.doctor_availability FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.clinic_day_closures ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.clinic_day_closures FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY clinic_day_closures_select ON app.clinic_day_closures FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY clinic_day_closures_insert ON app.clinic_day_closures FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY clinic_day_closures_update ON app.clinic_day_closures FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON app.visit_counters, app.doctor_queue_days, app.visits, app.visit_status_events, app.visit_queue_events, app.doctor_availability, app.clinic_day_closures
  FROM app_api, app_worker;
--> statement-breakpoint
-- Append-only history.
REVOKE UPDATE ON app.visit_status_events, app.visit_queue_events FROM app_api, app_worker;

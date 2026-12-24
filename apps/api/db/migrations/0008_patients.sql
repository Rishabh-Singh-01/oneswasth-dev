-- Hand edit (re-apply if this file is regenerated): the RLS + grants section is appended
-- (BE-DB-4: a tenant table never exists without its policies). Same pattern as 0005_clinic_setup.sql.
CREATE TYPE "app"."correction_status" AS ENUM('open', 'applied', 'dismissed');--> statement-breakpoint
CREATE TYPE "app"."gender" AS ENUM('male', 'female', 'other');--> statement-breakpoint
CREATE TABLE "app"."patient_correction_suggestions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"note" text NOT NULL,
	"status" "app"."correction_status" DEFAULT 'open' NOT NULL,
	"suggested_by" uuid NOT NULL,
	"resolved_by" uuid,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "patient_correction_suggestions_note_check" CHECK (char_length("app"."patient_correction_suggestions"."note") between 1 and 500),
	CONSTRAINT "patient_correction_suggestions_resolved_check" CHECK (("app"."patient_correction_suggestions"."status" = 'open' and "app"."patient_correction_suggestions"."resolved_by" is null and "app"."patient_correction_suggestions"."resolved_at" is null)
        or ("app"."patient_correction_suggestions"."status" <> 'open' and "app"."patient_correction_suggestions"."resolved_by" is not null and "app"."patient_correction_suggestions"."resolved_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."patient_counters" (
	"clinic_id" uuid PRIMARY KEY NOT NULL,
	"last_number" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."patients" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"patient_number" integer NOT NULL,
	"full_name" text NOT NULL,
	"name_search" text NOT NULL,
	"dob" date,
	"age_years" smallint,
	"age_recorded_on" date,
	"gender" "app"."gender",
	"mobile_e164" text,
	"additional_contact" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "patients_clinic_id_id_key" UNIQUE("clinic_id","id"),
	CONSTRAINT "patients_clinic_id_patient_number_key" UNIQUE("clinic_id","patient_number"),
	CONSTRAINT "patients_mobile_e164_check" CHECK ("app"."patients"."mobile_e164" ~ '^\+91[6-9][0-9]{9}$'),
	CONSTRAINT "patients_age_years_check" CHECK ("app"."patients"."age_years" between 0 and 120),
	CONSTRAINT "patients_dob_or_age_check" CHECK ("app"."patients"."dob" is null or "app"."patients"."age_years" is null),
	CONSTRAINT "patients_age_recorded_on_check" CHECK (("app"."patients"."age_years" is null) = ("app"."patients"."age_recorded_on" is null)),
	CONSTRAINT "patients_additional_contact_check" CHECK (char_length("app"."patients"."additional_contact") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "app"."patient_correction_suggestions" ADD CONSTRAINT "patient_correction_suggestions_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."patient_correction_suggestions" ADD CONSTRAINT "patient_correction_suggestions_suggested_by_users_id_fk" FOREIGN KEY ("suggested_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."patient_correction_suggestions" ADD CONSTRAINT "patient_correction_suggestions_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."patient_correction_suggestions" ADD CONSTRAINT "patient_correction_suggestions_patient_fkey" FOREIGN KEY ("clinic_id","patient_id") REFERENCES "app"."patients"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."patient_counters" ADD CONSTRAINT "patient_counters_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."patients" ADD CONSTRAINT "patients_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."patients" ADD CONSTRAINT "patients_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."patients" ADD CONSTRAINT "patients_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "patient_correction_suggestions_open_idx" ON "app"."patient_correction_suggestions" USING btree ("clinic_id","id") WHERE "app"."patient_correction_suggestions"."status" = 'open';--> statement-breakpoint
CREATE INDEX "patient_correction_suggestions_patient_idx" ON "app"."patient_correction_suggestions" USING btree ("clinic_id","patient_id");--> statement-breakpoint
CREATE INDEX "patients_clinic_id_mobile_e164_idx" ON "app"."patients" USING btree ("clinic_id","mobile_e164");
--> statement-breakpoint
ALTER TABLE app.patients ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.patients FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY patients_select ON app.patients FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY patients_insert ON app.patients FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY patients_update ON app.patients FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.patient_counters ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.patient_counters FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY patient_counters_select ON app.patient_counters FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY patient_counters_insert ON app.patient_counters FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY patient_counters_update ON app.patient_counters FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.patient_correction_suggestions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.patient_correction_suggestions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY patient_correction_suggestions_select ON app.patient_correction_suggestions FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY patient_correction_suggestions_insert ON app.patient_correction_suggestions FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY patient_correction_suggestions_update ON app.patient_correction_suggestions FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON app.patients, app.patient_counters, app.patient_correction_suggestions FROM app_api, app_worker;

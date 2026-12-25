-- Hand edit (re-apply if this file is regenerated): the RLS + grants section is appended (BE-DB-4).
-- Same pattern as 0009_queue.sql.
CREATE TABLE "app"."consultation_notes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"visit_id" uuid NOT NULL,
	"doctor_id" uuid NOT NULL,
	"entry_number" integer NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consultation_notes_visit_id_entry_number_key" UNIQUE("clinic_id","visit_id","entry_number"),
	CONSTRAINT "consultation_notes_entry_number_check" CHECK ("app"."consultation_notes"."entry_number" >= 1),
	CONSTRAINT "consultation_notes_body_check" CHECK (char_length("app"."consultation_notes"."body") between 1 and 5000)
);
--> statement-breakpoint
DROP INDEX "app"."visits_clinic_id_patient_id_idx";--> statement-breakpoint
ALTER TABLE "app"."consultation_notes" ADD CONSTRAINT "consultation_notes_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."consultation_notes" ADD CONSTRAINT "consultation_notes_visit_fkey" FOREIGN KEY ("clinic_id","visit_id") REFERENCES "app"."visits"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."consultation_notes" ADD CONSTRAINT "consultation_notes_doctor_fkey" FOREIGN KEY ("clinic_id","doctor_id") REFERENCES "app"."doctor_profiles"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "visits_patient_id_visit_number_idx" ON "app"."visits" USING btree ("clinic_id","patient_id","visit_number");--> statement-breakpoint
CREATE INDEX "visits_doctor_id_visit_number_idx" ON "app"."visits" USING btree ("clinic_id","doctor_id","visit_number");
--> statement-breakpoint
ALTER TABLE app.consultation_notes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.consultation_notes FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY consultation_notes_select ON app.consultation_notes FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY consultation_notes_insert ON app.consultation_notes FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
-- Append-only: an amendment is a new row.
REVOKE UPDATE, DELETE, TRUNCATE ON app.consultation_notes FROM app_api, app_worker;

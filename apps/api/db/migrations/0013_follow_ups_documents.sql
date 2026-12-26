-- Hand edits (re-apply if this file is regenerated): the two unique keys of visits and appointments
-- come before the foreign keys that need them, and the RLS + grants section is appended (BE-DB-4).
-- Same pattern as 0012_appointments.sql.
CREATE TYPE "app"."document_event_kind" AS ENUM('corrected', 'replaced', 'marked_error', 'restored');
--> statement-breakpoint
CREATE TYPE "app"."document_mime_type" AS ENUM('image/jpeg', 'image/png', 'image/webp', 'application/pdf');
--> statement-breakpoint
CREATE TYPE "app"."document_type" AS ENUM('prescription', 'medical_report', 'other');
--> statement-breakpoint
CREATE TYPE "app"."call_outcome" AS ENUM('reached', 'no_answer', 'wrong_number');
--> statement-breakpoint
CREATE TYPE "app"."follow_up_event_kind" AS ENUM('status', 'edited', 'linked', 'call');
--> statement-breakpoint
CREATE TYPE "app"."follow_up_status" AS ENUM('active', 'completed', 'cancelled');
--> statement-breakpoint
CREATE TABLE "app"."document_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"kind" "app"."document_event_kind" NOT NULL,
	"from_type" "app"."document_type",
	"to_type" "app"."document_type",
	"from_title" text,
	"to_title" text,
	"from_date" date,
	"to_date" date,
	"from_visit_id" uuid,
	"to_visit_id" uuid,
	"reason" text,
	"actor_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_events_kind_check" CHECK (("app"."document_events"."kind" = 'corrected') = ("app"."document_events"."from_type" is not null and "app"."document_events"."to_type" is not null)
        and ("app"."document_events"."kind" = 'marked_error') = ("app"."document_events"."reason" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."document_files" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"storage_path" text NOT NULL,
	"mime_type" "app"."document_mime_type" NOT NULL,
	"size_bytes" integer NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_files_document_id_version_number_key" UNIQUE("clinic_id","document_id","version_number"),
	CONSTRAINT "document_files_storage_path_key" UNIQUE("storage_path"),
	CONSTRAINT "document_files_version_number_check" CHECK ("app"."document_files"."version_number" >= 1),
	CONSTRAINT "document_files_size_bytes_check" CHECK ("app"."document_files"."size_bytes" between 1 and 10485760)
);
--> statement-breakpoint
CREATE TABLE "app"."documents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"visit_id" uuid,
	"type" "app"."document_type" NOT NULL,
	"title" text,
	"document_date" date,
	"sort_date" date NOT NULL,
	"error_at" timestamp with time zone,
	"error_by" uuid,
	"error_reason" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documents_clinic_id_id_key" UNIQUE("clinic_id","id"),
	CONSTRAINT "documents_error_check" CHECK (("app"."documents"."error_at" is null) = ("app"."documents"."error_by" is null)
        and ("app"."documents"."error_at" is null) = ("app"."documents"."error_reason" is null)),
	CONSTRAINT "documents_title_check" CHECK (char_length("app"."documents"."title") between 1 and 120),
	CONSTRAINT "documents_error_reason_check" CHECK (char_length("app"."documents"."error_reason") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "app"."follow_up_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"follow_up_id" uuid NOT NULL,
	"kind" "app"."follow_up_event_kind" NOT NULL,
	"from_status" "app"."follow_up_status",
	"to_status" "app"."follow_up_status",
	"due_date" date,
	"assigned_doctor_id" uuid,
	"visit_id" uuid,
	"appointment_id" uuid,
	"call_outcome" "app"."call_outcome",
	"is_correction" boolean DEFAULT false NOT NULL,
	"actor_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "follow_up_events_kind_check" CHECK (("app"."follow_up_events"."kind" = 'status') = ("app"."follow_up_events"."to_status" is not null)
        and ("app"."follow_up_events"."kind" = 'call') = ("app"."follow_up_events"."call_outcome" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."follow_ups" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"source_visit_id" uuid,
	"assigned_doctor_id" uuid,
	"due_date" date NOT NULL,
	"instructions" text,
	"reminder_channel" "app"."reminder_channel" NOT NULL,
	"status" "app"."follow_up_status" DEFAULT 'active' NOT NULL,
	"appointment_id" uuid,
	"resulting_visit_id" uuid,
	"completed_at" timestamp with time zone,
	"completed_by_visit" boolean DEFAULT false NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "follow_ups_clinic_id_id_key" UNIQUE("clinic_id","id"),
	CONSTRAINT "follow_ups_status_check" CHECK (("app"."follow_ups"."status" = 'completed') = ("app"."follow_ups"."completed_at" is not null)
        and ("app"."follow_ups"."status" = 'cancelled') = ("app"."follow_ups"."cancelled_at" is not null)
        and ("app"."follow_ups"."cancel_reason" is null or "app"."follow_ups"."status" = 'cancelled')),
	CONSTRAINT "follow_ups_completed_by_visit_check" CHECK (not "app"."follow_ups"."completed_by_visit" or ("app"."follow_ups"."status" = 'completed' and "app"."follow_ups"."resulting_visit_id" is not null)),
	CONSTRAINT "follow_ups_instructions_check" CHECK (char_length("app"."follow_ups"."instructions") between 1 and 500),
	CONSTRAINT "follow_ups_cancel_reason_check" CHECK (char_length("app"."follow_ups"."cancel_reason") between 1 and 200)
);
--> statement-breakpoint
ALTER TABLE "app"."appointments" ADD CONSTRAINT "appointments_clinic_id_id_patient_id_key" UNIQUE("clinic_id","id","patient_id");
--> statement-breakpoint
ALTER TABLE "app"."visits" ADD CONSTRAINT "visits_clinic_id_id_patient_id_key" UNIQUE("clinic_id","id","patient_id");
--> statement-breakpoint
ALTER TABLE "app"."document_events" ADD CONSTRAINT "document_events_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."document_events" ADD CONSTRAINT "document_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."document_events" ADD CONSTRAINT "document_events_document_fkey" FOREIGN KEY ("clinic_id","document_id") REFERENCES "app"."documents"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."document_events" ADD CONSTRAINT "document_events_from_visit_fkey" FOREIGN KEY ("clinic_id","from_visit_id") REFERENCES "app"."visits"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."document_events" ADD CONSTRAINT "document_events_to_visit_fkey" FOREIGN KEY ("clinic_id","to_visit_id") REFERENCES "app"."visits"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."document_files" ADD CONSTRAINT "document_files_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."document_files" ADD CONSTRAINT "document_files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."document_files" ADD CONSTRAINT "document_files_document_fkey" FOREIGN KEY ("clinic_id","document_id") REFERENCES "app"."documents"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."documents" ADD CONSTRAINT "documents_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."documents" ADD CONSTRAINT "documents_error_by_users_id_fk" FOREIGN KEY ("error_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."documents" ADD CONSTRAINT "documents_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."documents" ADD CONSTRAINT "documents_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."documents" ADD CONSTRAINT "documents_patient_fkey" FOREIGN KEY ("clinic_id","patient_id") REFERENCES "app"."patients"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."documents" ADD CONSTRAINT "documents_visit_fkey" FOREIGN KEY ("clinic_id","visit_id","patient_id") REFERENCES "app"."visits"("clinic_id","id","patient_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_up_events" ADD CONSTRAINT "follow_up_events_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_up_events" ADD CONSTRAINT "follow_up_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_up_events" ADD CONSTRAINT "follow_up_events_follow_up_fkey" FOREIGN KEY ("clinic_id","follow_up_id") REFERENCES "app"."follow_ups"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_up_events" ADD CONSTRAINT "follow_up_events_doctor_fkey" FOREIGN KEY ("clinic_id","assigned_doctor_id") REFERENCES "app"."doctor_profiles"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_up_events" ADD CONSTRAINT "follow_up_events_visit_fkey" FOREIGN KEY ("clinic_id","visit_id") REFERENCES "app"."visits"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_up_events" ADD CONSTRAINT "follow_up_events_appointment_fkey" FOREIGN KEY ("clinic_id","appointment_id") REFERENCES "app"."appointments"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_ups" ADD CONSTRAINT "follow_ups_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_ups" ADD CONSTRAINT "follow_ups_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_ups" ADD CONSTRAINT "follow_ups_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_ups" ADD CONSTRAINT "follow_ups_patient_fkey" FOREIGN KEY ("clinic_id","patient_id") REFERENCES "app"."patients"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_ups" ADD CONSTRAINT "follow_ups_source_visit_fkey" FOREIGN KEY ("clinic_id","source_visit_id","patient_id") REFERENCES "app"."visits"("clinic_id","id","patient_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_ups" ADD CONSTRAINT "follow_ups_resulting_visit_fkey" FOREIGN KEY ("clinic_id","resulting_visit_id","patient_id") REFERENCES "app"."visits"("clinic_id","id","patient_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_ups" ADD CONSTRAINT "follow_ups_appointment_fkey" FOREIGN KEY ("clinic_id","appointment_id","patient_id") REFERENCES "app"."appointments"("clinic_id","id","patient_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."follow_ups" ADD CONSTRAINT "follow_ups_assigned_doctor_fkey" FOREIGN KEY ("clinic_id","assigned_doctor_id") REFERENCES "app"."doctor_profiles"("clinic_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "document_events_document_idx" ON "app"."document_events" USING btree ("clinic_id","document_id","id");
--> statement-breakpoint
CREATE INDEX "documents_patient_idx" ON "app"."documents" USING btree ("clinic_id","patient_id","sort_date","id");
--> statement-breakpoint
CREATE INDEX "documents_visit_idx" ON "app"."documents" USING btree ("clinic_id","visit_id") WHERE "app"."documents"."visit_id" is not null;
--> statement-breakpoint
CREATE INDEX "follow_up_events_follow_up_idx" ON "app"."follow_up_events" USING btree ("clinic_id","follow_up_id","id");
--> statement-breakpoint
CREATE INDEX "follow_ups_active_due_idx" ON "app"."follow_ups" USING btree ("clinic_id","due_date","id") WHERE "app"."follow_ups"."status" = 'active';
--> statement-breakpoint
CREATE INDEX "follow_ups_active_doctor_idx" ON "app"."follow_ups" USING btree ("clinic_id","assigned_doctor_id","due_date","id") WHERE "app"."follow_ups"."status" = 'active';
--> statement-breakpoint
CREATE INDEX "follow_ups_closed_idx" ON "app"."follow_ups" USING btree ("clinic_id","status","updated_at","id") WHERE "app"."follow_ups"."status" <> 'active';
--> statement-breakpoint
CREATE INDEX "follow_ups_patient_idx" ON "app"."follow_ups" USING btree ("clinic_id","patient_id","due_date");
--> statement-breakpoint
CREATE INDEX "follow_ups_source_visit_idx" ON "app"."follow_ups" USING btree ("clinic_id","source_visit_id") WHERE "app"."follow_ups"."source_visit_id" is not null;
--> statement-breakpoint
CREATE INDEX "follow_ups_resulting_visit_idx" ON "app"."follow_ups" USING btree ("clinic_id","resulting_visit_id") WHERE "app"."follow_ups"."resulting_visit_id" is not null;
--> statement-breakpoint
CREATE INDEX "follow_ups_appointment_idx" ON "app"."follow_ups" USING btree ("clinic_id","appointment_id") WHERE "app"."follow_ups"."appointment_id" is not null;
--> statement-breakpoint
ALTER TABLE app.follow_ups ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.follow_ups FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY follow_ups_select ON app.follow_ups FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY follow_ups_insert ON app.follow_ups FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY follow_ups_update ON app.follow_ups FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.documents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.documents FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY documents_select ON app.documents FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY documents_insert ON app.documents FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY documents_update ON app.documents FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.follow_up_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.follow_up_events FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY follow_up_events_select ON app.follow_up_events FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY follow_up_events_insert ON app.follow_up_events FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.document_files ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.document_files FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY document_files_select ON app.document_files FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY document_files_insert ON app.document_files FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.document_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.document_events FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY document_events_select ON app.document_events FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY document_events_insert ON app.document_events FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON app.follow_ups, app.documents, app.follow_up_events, app.document_files,
  app.document_events FROM app_api, app_worker;
--> statement-breakpoint
-- Append-only history, and files that are never changed.
REVOKE UPDATE ON app.follow_up_events, app.document_files, app.document_events
  FROM app_api, app_worker;

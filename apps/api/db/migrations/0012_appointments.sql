-- Hand edit (re-apply if this file is regenerated): the RLS + grants section is appended (BE-DB-4).
-- Same pattern as 0009_queue.sql.
CREATE TYPE "app"."appointment_event_kind" AS ENUM('status', 'rescheduled', 'kept');--> statement-breakpoint
CREATE TYPE "app"."appointment_status" AS ENUM('scheduled', 'arrived', 'completed', 'cancelled', 'no_show');--> statement-breakpoint
CREATE TYPE "app"."attention_reason" AS ENUM('doctor_inactive', 'clinic_closed', 'doctor_on_leave', 'doctor_absent', 'outside_schedule');--> statement-breakpoint
CREATE TYPE "app"."doctor_date_exception_kind" AS ENUM('unavailable', 'modified_hours');--> statement-breakpoint
CREATE TABLE "app"."appointment_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"appointment_id" uuid NOT NULL,
	"kind" "app"."appointment_event_kind" NOT NULL,
	"from_status" "app"."appointment_status",
	"to_status" "app"."appointment_status",
	"from_doctor_id" uuid,
	"to_doctor_id" uuid,
	"from_starts_at" timestamp with time zone,
	"to_starts_at" timestamp with time zone,
	"is_correction" boolean DEFAULT false NOT NULL,
	"cause_visit_id" uuid,
	"actor_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."appointments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"doctor_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"slot_minutes" smallint NOT NULL,
	"clinic_date" date NOT NULL,
	"reason" text,
	"status" "app"."appointment_status" DEFAULT 'scheduled' NOT NULL,
	"arrived_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_from" "app"."appointment_status",
	"cancel_reason" text,
	"no_show_at" timestamp with time zone,
	"attention_reason" "app"."attention_reason",
	"kept_reason" "app"."attention_reason",
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appointments_clinic_id_id_key" UNIQUE("clinic_id","id"),
	CONSTRAINT "appointments_slot_minutes_check" CHECK ("app"."appointments"."slot_minutes" between 5 and 60 and "app"."appointments"."slot_minutes" % 5 = 0),
	CONSTRAINT "appointments_status_check" CHECK (("app"."appointments"."arrived_at" is not null) = ("app"."appointments"."status" in ('arrived', 'completed') or coalesce("app"."appointments"."cancelled_from" = 'arrived', false))
        and ("app"."appointments"."completed_at" is not null) = ("app"."appointments"."status" = 'completed')
        and ("app"."appointments"."cancelled_at" is not null) = ("app"."appointments"."status" = 'cancelled')
        and ("app"."appointments"."cancelled_from" is not null) = ("app"."appointments"."status" = 'cancelled')
        and ("app"."appointments"."no_show_at" is not null) = ("app"."appointments"."status" = 'no_show')),
	CONSTRAINT "appointments_attention_check" CHECK ("app"."appointments"."attention_reason" is null or "app"."appointments"."status" = 'scheduled'),
	CONSTRAINT "appointments_reason_check" CHECK (char_length("app"."appointments"."reason") between 1 and 200),
	CONSTRAINT "appointments_cancel_reason_check" CHECK (char_length("app"."appointments"."cancel_reason") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "app"."doctor_date_exceptions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"doctor_id" uuid NOT NULL,
	"date" date NOT NULL,
	"kind" "app"."doctor_date_exception_kind" NOT NULL,
	"starts_at" time,
	"ends_at" time,
	"note" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_date_exceptions_times_check" CHECK (("app"."doctor_date_exceptions"."kind" = 'unavailable' and "app"."doctor_date_exceptions"."starts_at" is null and "app"."doctor_date_exceptions"."ends_at" is null)
        or ("app"."doctor_date_exceptions"."kind" = 'modified_hours' and "app"."doctor_date_exceptions"."starts_at" is not null and "app"."doctor_date_exceptions"."ends_at" is not null and "app"."doctor_date_exceptions"."starts_at" < "app"."doctor_date_exceptions"."ends_at")),
	CONSTRAINT "doctor_date_exceptions_note_check" CHECK (char_length("app"."doctor_date_exceptions"."note") <= 200),
	CONSTRAINT "doctor_date_exceptions_cancelled_check" CHECK (("app"."doctor_date_exceptions"."cancelled_at" is null) = ("app"."doctor_date_exceptions"."cancelled_by" is null))
);
--> statement-breakpoint
ALTER TABLE "app"."visits" ADD COLUMN "appointment_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."appointment_events" ADD CONSTRAINT "appointment_events_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointment_events" ADD CONSTRAINT "appointment_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointment_events" ADD CONSTRAINT "appointment_events_appointment_fkey" FOREIGN KEY ("clinic_id","appointment_id") REFERENCES "app"."appointments"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointment_events" ADD CONSTRAINT "appointment_events_cause_visit_fkey" FOREIGN KEY ("clinic_id","cause_visit_id") REFERENCES "app"."visits"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointments" ADD CONSTRAINT "appointments_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointments" ADD CONSTRAINT "appointments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointments" ADD CONSTRAINT "appointments_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointments" ADD CONSTRAINT "appointments_patient_fkey" FOREIGN KEY ("clinic_id","patient_id") REFERENCES "app"."patients"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."appointments" ADD CONSTRAINT "appointments_doctor_fkey" FOREIGN KEY ("clinic_id","doctor_id") REFERENCES "app"."doctor_profiles"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_date_exceptions" ADD CONSTRAINT "doctor_date_exceptions_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_date_exceptions" ADD CONSTRAINT "doctor_date_exceptions_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_date_exceptions" ADD CONSTRAINT "doctor_date_exceptions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_date_exceptions" ADD CONSTRAINT "doctor_date_exceptions_doctor_fkey" FOREIGN KEY ("clinic_id","doctor_id") REFERENCES "app"."doctor_profiles"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointment_events_appointment_idx" ON "app"."appointment_events" USING btree ("clinic_id","appointment_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_doctor_id_starts_at_key" ON "app"."appointments" USING btree ("doctor_id","starts_at") WHERE "app"."appointments"."status" in ('scheduled', 'arrived');--> statement-breakpoint
CREATE INDEX "appointments_clinic_id_clinic_date_idx" ON "app"."appointments" USING btree ("clinic_id","clinic_date","starts_at");--> statement-breakpoint
CREATE INDEX "appointments_doctor_id_starts_at_idx" ON "app"."appointments" USING btree ("clinic_id","doctor_id","starts_at","id");--> statement-breakpoint
CREATE INDEX "appointments_scheduled_idx" ON "app"."appointments" USING btree ("clinic_id","starts_at") WHERE "app"."appointments"."status" = 'scheduled';--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_date_exceptions_doctor_id_date_key" ON "app"."doctor_date_exceptions" USING btree ("clinic_id","doctor_id","date") WHERE "app"."doctor_date_exceptions"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "doctor_date_exceptions_cursor_idx" ON "app"."doctor_date_exceptions" USING btree ("clinic_id","doctor_id","date","id");--> statement-breakpoint
ALTER TABLE "app"."visits" ADD CONSTRAINT "visits_appointment_fkey" FOREIGN KEY ("clinic_id","appointment_id") REFERENCES "app"."appointments"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "visits_one_live_per_appointment" ON "app"."visits" USING btree ("appointment_id") WHERE "app"."visits"."status" <> 'cancelled';--> statement-breakpoint
CREATE INDEX "visits_appointment_id_idx" ON "app"."visits" USING btree ("clinic_id","appointment_id") WHERE "app"."visits"."appointment_id" is not null;--> statement-breakpoint
ALTER TABLE "app"."visits" ADD CONSTRAINT "visits_appointment_check" CHECK (("app"."visits"."visit_type" = 'appointment') = ("app"."visits"."appointment_id" is not null));
--> statement-breakpoint
ALTER TABLE app.appointments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.appointments FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY appointments_select ON app.appointments FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY appointments_insert ON app.appointments FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY appointments_update ON app.appointments FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.doctor_date_exceptions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.doctor_date_exceptions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY doctor_date_exceptions_select ON app.doctor_date_exceptions FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY doctor_date_exceptions_insert ON app.doctor_date_exceptions FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY doctor_date_exceptions_update ON app.doctor_date_exceptions FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.appointment_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.appointment_events FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY appointment_events_select ON app.appointment_events FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY appointment_events_insert ON app.appointment_events FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON app.appointments, app.doctor_date_exceptions, app.appointment_events
  FROM app_api, app_worker;
--> statement-breakpoint
-- Append-only history.
REVOKE UPDATE ON app.appointment_events FROM app_api, app_worker;

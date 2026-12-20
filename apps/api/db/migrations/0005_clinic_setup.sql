-- Hand edits (re-apply if this file is regenerated): the unqualified enum type on
-- clinic_date_exceptions.kind is schema-qualified, and the RLS + grants section is appended
-- (BE-DB-4: a tenant table never exists without its policies). Same pattern as 0002_platform_rls.sql.
CREATE TYPE "app"."date_exception_kind" AS ENUM('closed', 'modified_hours');--> statement-breakpoint
CREATE TYPE "app"."reminder_channel" AS ENUM('whatsapp', 'sms', 'phone', 'none');--> statement-breakpoint
CREATE TABLE "app"."clinic_date_exceptions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"date" date NOT NULL,
	"kind" "app"."date_exception_kind" NOT NULL,
	"opens_at" time,
	"closes_at" time,
	"note" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_date_exceptions_times_check" CHECK (("app"."clinic_date_exceptions"."kind" = 'closed' and "app"."clinic_date_exceptions"."opens_at" is null and "app"."clinic_date_exceptions"."closes_at" is null)
        or ("app"."clinic_date_exceptions"."kind" = 'modified_hours' and "app"."clinic_date_exceptions"."opens_at" is not null and "app"."clinic_date_exceptions"."closes_at" is not null and "app"."clinic_date_exceptions"."opens_at" < "app"."clinic_date_exceptions"."closes_at")),
	CONSTRAINT "clinic_date_exceptions_note_check" CHECK (char_length("app"."clinic_date_exceptions"."note") <= 200),
	CONSTRAINT "clinic_date_exceptions_cancelled_check" CHECK (("app"."clinic_date_exceptions"."cancelled_at" is null) = ("app"."clinic_date_exceptions"."cancelled_by" is null))
);
--> statement-breakpoint
CREATE TABLE "app"."clinic_hours" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"weekday" smallint NOT NULL,
	"opens_at" time NOT NULL,
	"closes_at" time NOT NULL,
	"retired_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_hours_weekday_check" CHECK ("app"."clinic_hours"."weekday" between 1 and 7),
	CONSTRAINT "clinic_hours_times_check" CHECK ("app"."clinic_hours"."opens_at" < "app"."clinic_hours"."closes_at")
);
--> statement-breakpoint
CREATE TABLE "app"."clinic_settings" (
	"clinic_id" uuid PRIMARY KEY NOT NULL,
	"reception_phone_e164" text,
	"whatsapp_number_e164" text,
	"default_reminder_channel" "app"."reminder_channel" DEFAULT 'whatsapp' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"hours_version" integer DEFAULT 1 NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."doctor_profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"specialization" text,
	"registration_number" text,
	"room" text,
	"slot_minutes" smallint DEFAULT 10 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_profiles_clinic_id_id_key" UNIQUE("clinic_id","id"),
	CONSTRAINT "doctor_profiles_slot_minutes_check" CHECK ("app"."doctor_profiles"."slot_minutes" between 5 and 60 and "app"."doctor_profiles"."slot_minutes" % 5 = 0)
);
--> statement-breakpoint
CREATE TABLE "app"."doctor_schedule_blocks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"doctor_id" uuid NOT NULL,
	"weekday" smallint NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"retired_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_schedule_blocks_weekday_check" CHECK ("app"."doctor_schedule_blocks"."weekday" between 1 and 7),
	CONSTRAINT "doctor_schedule_blocks_times_check" CHECK ("app"."doctor_schedule_blocks"."starts_at" < "app"."doctor_schedule_blocks"."ends_at")
);
--> statement-breakpoint
ALTER TABLE "app"."clinics" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "app"."clinic_date_exceptions" ADD CONSTRAINT "clinic_date_exceptions_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_date_exceptions" ADD CONSTRAINT "clinic_date_exceptions_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_date_exceptions" ADD CONSTRAINT "clinic_date_exceptions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_hours" ADD CONSTRAINT "clinic_hours_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_hours" ADD CONSTRAINT "clinic_hours_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_settings" ADD CONSTRAINT "clinic_settings_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_settings" ADD CONSTRAINT "clinic_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_profiles" ADD CONSTRAINT "doctor_profiles_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_profiles" ADD CONSTRAINT "doctor_profiles_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_profiles" ADD CONSTRAINT "doctor_profiles_clinic_id_id_fkey" FOREIGN KEY ("clinic_id","id") REFERENCES "app"."clinic_memberships"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_schedule_blocks" ADD CONSTRAINT "doctor_schedule_blocks_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_schedule_blocks" ADD CONSTRAINT "doctor_schedule_blocks_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."doctor_schedule_blocks" ADD CONSTRAINT "doctor_schedule_blocks_doctor_fkey" FOREIGN KEY ("clinic_id","doctor_id") REFERENCES "app"."doctor_profiles"("clinic_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_date_exceptions_clinic_id_date_key" ON "app"."clinic_date_exceptions" USING btree ("clinic_id","date") WHERE "app"."clinic_date_exceptions"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "clinic_date_exceptions_cursor_idx" ON "app"."clinic_date_exceptions" USING btree ("clinic_id","date","id");--> statement-breakpoint
CREATE INDEX "clinic_hours_active_idx" ON "app"."clinic_hours" USING btree ("clinic_id","weekday") WHERE "app"."clinic_hours"."retired_at" is null;--> statement-breakpoint
CREATE INDEX "doctor_schedule_blocks_active_idx" ON "app"."doctor_schedule_blocks" USING btree ("clinic_id","doctor_id","weekday") WHERE "app"."doctor_schedule_blocks"."retired_at" is null;

--> statement-breakpoint
-- Row-level security: every row belongs to the current clinic. No DELETE policy, no DELETE grant.
ALTER TABLE app.clinic_settings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.clinic_settings FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY clinic_settings_select ON app.clinic_settings FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY clinic_settings_insert ON app.clinic_settings FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY clinic_settings_update ON app.clinic_settings FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.clinic_hours ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.clinic_hours FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY clinic_hours_select ON app.clinic_hours FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY clinic_hours_insert ON app.clinic_hours FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY clinic_hours_update ON app.clinic_hours FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.clinic_date_exceptions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.clinic_date_exceptions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY clinic_date_exceptions_select ON app.clinic_date_exceptions FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY clinic_date_exceptions_insert ON app.clinic_date_exceptions FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY clinic_date_exceptions_update ON app.clinic_date_exceptions FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.doctor_profiles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.doctor_profiles FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY doctor_profiles_select ON app.doctor_profiles FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY doctor_profiles_insert ON app.doctor_profiles FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY doctor_profiles_update ON app.doctor_profiles FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
ALTER TABLE app.doctor_schedule_blocks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.doctor_schedule_blocks FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY doctor_schedule_blocks_select ON app.doctor_schedule_blocks FOR SELECT TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY doctor_schedule_blocks_insert ON app.doctor_schedule_blocks FOR INSERT TO app_api, app_worker
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
CREATE POLICY doctor_schedule_blocks_update ON app.doctor_schedule_blocks FOR UPDATE TO app_api, app_worker
  USING (clinic_id = app.current_clinic_id())
  WITH CHECK (clinic_id = app.current_clinic_id());
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON app.clinic_settings, app.clinic_hours, app.clinic_date_exceptions, app.doctor_profiles, app.doctor_schedule_blocks FROM app_api, app_worker;

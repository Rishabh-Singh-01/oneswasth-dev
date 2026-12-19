-- Hand edit: the `app` schema is created and owned by db/bootstrap/bootstrap.sql, so drizzle-kit's
-- leading CREATE SCHEMA is removed. Re-apply this edit whenever this file is regenerated.
CREATE TYPE "app"."audit_actor_kind" AS ENUM('user', 'platform_admin', 'system');--> statement-breakpoint
CREATE TYPE "app"."membership_role" AS ENUM('owner', 'receptionist', 'doctor');--> statement-breakpoint
CREATE TYPE "app"."membership_status" AS ENUM('active', 'deactivated');--> statement-breakpoint
CREATE TYPE "app"."preferred_language" AS ENUM('en', 'hi');--> statement-breakpoint
CREATE TYPE "app"."setup_status" AS ENUM('setup_incomplete', 'pending_activation', 'active');--> statement-breakpoint
CREATE TYPE "app"."subscription_status" AS ENUM('active', 'inactive');--> statement-breakpoint
CREATE TYPE "app"."user_status" AS ENUM('active', 'deactivated');--> statement-breakpoint
CREATE TABLE "app"."audit_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid,
	"actor_user_id" uuid,
	"actor_kind" "app"."audit_actor_kind" NOT NULL,
	"actor_roles" "app"."membership_role"[],
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"request_id" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."clinic_memberships" (
	"id" uuid PRIMARY KEY NOT NULL,
	"clinic_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "app"."membership_role" NOT NULL,
	"status" "app"."membership_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_memberships_clinic_user_role" UNIQUE("clinic_id","user_id","role"),
	CONSTRAINT "clinic_memberships_clinic_id_id" UNIQUE("clinic_id","id")
);
--> statement-breakpoint
CREATE TABLE "app"."clinics" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"primary_phone" text,
	"email" text,
	"logo_path" text,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"subscription_status" "app"."subscription_status" DEFAULT 'inactive' NOT NULL,
	"suspended_at" timestamp with time zone,
	"suspension_reason" text,
	"setup_status" "app"."setup_status" DEFAULT 'setup_incomplete' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinics_code_unique" UNIQUE("code"),
	CONSTRAINT "clinics_code_format" CHECK ("app"."clinics"."code" ~ '^[a-z0-9][a-z0-9-]{2,31}$'),
	CONSTRAINT "clinics_suspension_pair" CHECK (("app"."clinics"."suspended_at" is null) = ("app"."clinics"."suspension_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "app"."users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"mobile_e164" text NOT NULL,
	"email" text,
	"status" "app"."user_status" DEFAULT 'active' NOT NULL,
	"deactivated_at" timestamp with time zone,
	"must_change_password" boolean DEFAULT true NOT NULL,
	"preferred_language" "app"."preferred_language" DEFAULT 'en' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_mobile_e164_unique" UNIQUE("mobile_e164"),
	CONSTRAINT "users_mobile_format" CHECK ("app"."users"."mobile_e164" ~ '^\+91[6-9][0-9]{9}$'),
	CONSTRAINT "users_status_deactivated_at" CHECK (("app"."users"."status" = 'active' and "app"."users"."deactivated_at" is null) or ("app"."users"."status" = 'deactivated' and "app"."users"."deactivated_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "app"."audit_events" ADD CONSTRAINT "audit_events_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_memberships" ADD CONSTRAINT "clinic_memberships_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "app"."clinics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."clinic_memberships" ADD CONSTRAINT "clinic_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_clinic_at" ON "app"."audit_events" USING btree ("clinic_id","at" desc);--> statement-breakpoint
CREATE INDEX "audit_events_entity" ON "app"."audit_events" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "clinic_memberships_one_receptionist" ON "app"."clinic_memberships" USING btree ("clinic_id") WHERE "app"."clinic_memberships"."role" = 'receptionist' and "app"."clinic_memberships"."status" = 'active';--> statement-breakpoint
CREATE INDEX "clinic_memberships_user_active" ON "app"."clinic_memberships" USING btree ("user_id") WHERE "app"."clinic_memberships"."status" = 'active';
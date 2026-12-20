-- Data backfill for P2 (BE-MIG-1: its own migration). Idempotent.
-- Clinics that were already subscribed before P2 are marked setup_status = 'active' (what the CLI
-- now does when it activates a clinic), so their setup status matches their subscription.
-- One clinic_settings row per clinic, and one doctor_profiles row per doctor membership (active or
-- not; the membership status is the only status).
-- The tables are FORCE ROW LEVEL SECURITY, which applies to the owner too, and no policy admits the
-- migration role. So FORCE is switched off for the two inserts and back on right after, in the same
-- migration transaction.
ALTER TABLE app.clinics NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.clinic_settings NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.doctor_profiles NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
INSERT INTO app.clinic_settings (clinic_id)
SELECT id FROM app.clinics
ON CONFLICT (clinic_id) DO NOTHING;
--> statement-breakpoint
INSERT INTO app.doctor_profiles (id, clinic_id)
SELECT id, clinic_id FROM app.clinic_memberships WHERE role = 'doctor'
ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
UPDATE app.clinics SET setup_status = 'active'
WHERE subscription_status = 'active' AND setup_status <> 'active';
--> statement-breakpoint
ALTER TABLE app.clinics FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.clinic_settings FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE app.doctor_profiles FORCE ROW LEVEL SECURITY;

-- AMD Quantum admin role and cash-movement review audit.
-- Run after 0003_demo_examples.sql. Safe to re-run.

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'app_users_role_check'
      AND conrelid = 'app_users'::regclass
  ) THEN
    ALTER TABLE app_users
      ADD CONSTRAINT app_users_role_check CHECK (role IN ('user', 'admin'));
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS admin_audit_events (
  id UUID PRIMARY KEY,
  admin_user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id UUID NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS admin_audit_events_admin_date_idx
  ON admin_audit_events(admin_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS admin_audit_events_entity_idx
  ON admin_audit_events(entity_type, entity_id, created_at DESC);

-- AMD Quantum role, Google identity, admin controls and gateway deposit records.
-- This is additive to migrations 0001 through 0003.

ALTER TABLE app_users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='app_users_role_check') THEN
    ALTER TABLE app_users ADD CONSTRAINT app_users_role_check CHECK (role IN ('user','admin'));
  END IF;
END $$;

ALTER TABLE app_users ADD COLUMN IF NOT EXISTS google_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS app_users_google_sub_unique
  ON app_users(google_sub) WHERE google_sub IS NOT NULL;

ALTER TABLE cash_movement_requests ADD COLUMN IF NOT EXISTS destination_bank VARCHAR(80);
ALTER TABLE cash_movement_requests ADD COLUMN IF NOT EXISTS destination_account_name VARCHAR(120);
ALTER TABLE cash_movement_requests ADD COLUMN IF NOT EXISTS destination_account_number VARCHAR(80);
ALTER TABLE cash_movement_requests ADD COLUMN IF NOT EXISTS settlement_reference VARCHAR(160);
ALTER TABLE cash_movement_requests ADD COLUMN IF NOT EXISTS settled_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id UUID PRIMARY KEY,
  admin_user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  action VARCHAR(80) NOT NULL,
  target_type VARCHAR(60) NOT NULL,
  target_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS admin_audit_logs_created_idx ON admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_logs_admin_idx ON admin_audit_logs(admin_user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS payment_intents (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  idempotency_key UUID NOT NULL,
  provider VARCHAR(40) NOT NULL,
  provider_reference VARCHAR(160),
  amount BIGINT NOT NULL CHECK (amount > 0 AND amount <= 1000000000000),
  currency CHAR(3) NOT NULL DEFAULT 'IDR' CHECK (currency='IDR'),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','paid','failed','expired','cancelled')),
  checkout_url TEXT,
  expires_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  provider_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id,idempotency_key),
  UNIQUE(provider,provider_reference)
);
CREATE INDEX IF NOT EXISTS payment_intents_user_idx
  ON payment_intents(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS payment_gateway_events (
  id UUID PRIMARY KEY,
  provider VARCHAR(40) NOT NULL,
  provider_event_id VARCHAR(180) NOT NULL,
  payment_intent_id UUID REFERENCES payment_intents(id) ON DELETE RESTRICT,
  event_type VARCHAR(100) NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider,provider_event_id)
);

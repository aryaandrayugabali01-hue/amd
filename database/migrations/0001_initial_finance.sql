-- AMD Quantum PostgreSQL schema
-- This migration is additive and safe to re-run.

CREATE TABLE IF NOT EXISTS app_users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL,
  normalized_email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  email_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT app_users_email_length CHECK (length(email) BETWEEN 3 AND 254),
  CONSTRAINT app_users_name_length CHECK (length(display_name) BETWEEN 2 AND 100)
);

CREATE TABLE IF NOT EXISTS app_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS app_sessions_user_active_idx
  ON app_sessions(user_id, expires_at DESC)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  identifier_hash CHAR(64) PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS finance_transactions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  idempotency_key UUID NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('income', 'expense')),
  amount BIGINT NOT NULL CHECK (amount > 0 AND amount <= 1000000000000),
  currency CHAR(3) NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
  title VARCHAR(100) NOT NULL,
  category VARCHAR(50) NOT NULL,
  notes VARCHAR(500),
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_transactions_user_idempotency_unique UNIQUE (user_id, idempotency_key),
  CONSTRAINT finance_transactions_title_length CHECK (length(trim(title)) BETWEEN 2 AND 100),
  CONSTRAINT finance_transactions_category_length CHECK (length(trim(category)) BETWEEN 2 AND 50)
);

CREATE INDEX IF NOT EXISTS finance_transactions_user_date_idx
  ON finance_transactions(user_id, occurred_at DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS finance_transactions_user_direction_idx
  ON finance_transactions(user_id, direction, occurred_at DESC);

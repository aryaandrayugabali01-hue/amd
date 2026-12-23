-- Retain Google OAuth callback state until token exchange and account mapping finish.
-- Concurrent/retried callbacks can reuse the first request's completed result or error.
ALTER TABLE google_oauth_transactions
  ADD COLUMN status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN completed_user_id UUID REFERENCES app_users(id) ON DELETE SET NULL,
  ADD COLUMN failure_code TEXT,
  ADD COLUMN processing_started_at TIMESTAMPTZ,
  ADD COLUMN completed_at TIMESTAMPTZ;

ALTER TABLE google_oauth_transactions
  ADD CONSTRAINT google_oauth_transactions_status_check
  CHECK (status IN ('pending', 'processing', 'completed', 'failed'));

CREATE INDEX google_oauth_transactions_status_expiry_idx
  ON google_oauth_transactions(status, expires_at);

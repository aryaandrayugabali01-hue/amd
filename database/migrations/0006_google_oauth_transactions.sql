-- Store OAuth state, nonce, and PKCE verifier server-side.
-- The browser only round-trips the opaque random state parameter.
-- Callback atomically consumes a matching, unexpired transaction.

CREATE TABLE IF NOT EXISTS google_oauth_transactions (
  state_hash CHAR(64) PRIMARY KEY,
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS google_oauth_transactions_expiry_idx
  ON google_oauth_transactions(expires_at);


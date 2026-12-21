-- AMD Quantum investment and balanced ledger schema.
-- Applied to database amd_quantum. Idempotent object creation.

CREATE TABLE IF NOT EXISTS investor_profiles (
  user_id UUID PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  risk_tolerance TEXT NOT NULL DEFAULT 'not_set'
    CHECK (risk_tolerance IN ('not_set','conservative','moderate','aggressive')),
  investment_experience TEXT NOT NULL DEFAULT 'not_set'
    CHECK (investment_experience IN ('not_set','beginner','intermediate','experienced')),
  investment_horizon TEXT NOT NULL DEFAULT 'not_set'
    CHECK (investment_horizon IN ('not_set','under_1_year','1_to_3_years','over_3_years')),
  risk_acknowledged_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS investment_products (
  id UUID PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(2000) NOT NULL,
  asset_class VARCHAR(60) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
  minimum_amount BIGINT NOT NULL CHECK (minimum_amount > 0),
  target_amount BIGINT CHECK (target_amount IS NULL OR target_amount > 0),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low','moderate','high')),
  term_days INTEGER CHECK (term_days IS NULL OR term_days > 0),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','open','paused','closed','matured')),
  risk_disclosure VARCHAR(2000) NOT NULL,
  opens_at TIMESTAMPTZ,
  closes_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (closes_at IS NULL OR opens_at IS NULL OR closes_at > opens_at)
);
CREATE INDEX IF NOT EXISTS investment_products_status_idx
  ON investment_products(status, opens_at, closes_at);

CREATE TABLE IF NOT EXISTS investment_subscriptions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES investment_products(id) ON DELETE RESTRICT,
  idempotency_key UUID NOT NULL,
  requested_amount BIGINT NOT NULL CHECK (requested_amount > 0),
  currency CHAR(3) NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
  status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review','awaiting_funding','active','rejected','cancelled','redeemed')),
  risk_tolerance_snapshot TEXT NOT NULL
    CHECK (risk_tolerance_snapshot IN ('conservative','moderate','aggressive')),
  risk_acknowledged_at TIMESTAMPTZ NOT NULL,
  units NUMERIC(24,8),
  entry_nav NUMERIC(24,8),
  activated_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT investment_subscriptions_idempotency_unique UNIQUE(user_id,idempotency_key),
  CONSTRAINT investment_subscription_units_positive CHECK (units IS NULL OR units > 0),
  CONSTRAINT investment_subscription_entry_nav_positive CHECK (entry_nav IS NULL OR entry_nav > 0)
);
CREATE INDEX IF NOT EXISTS investment_subscriptions_user_idx
  ON investment_subscriptions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS investment_subscriptions_product_idx
  ON investment_subscriptions(product_id, status);
CREATE INDEX IF NOT EXISTS investment_subscriptions_active_user_idx
  ON investment_subscriptions(user_id, product_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS investment_valuations (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL REFERENCES investment_products(id) ON DELETE RESTRICT,
  valuation_date DATE NOT NULL,
  nav_per_unit NUMERIC(24,8) NOT NULL CHECK (nav_per_unit > 0),
  total_asset_value BIGINT NOT NULL CHECK (total_asset_value >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
  methodology VARCHAR(1000) NOT NULL,
  source_reference VARCHAR(255),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','superseded')),
  approved_by UUID REFERENCES app_users(id) ON DELETE RESTRICT,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(product_id, valuation_date),
  CHECK ((status = 'published' AND published_at IS NOT NULL AND approved_by IS NOT NULL)
      OR status <> 'published')
);
CREATE INDEX IF NOT EXISTS investment_valuations_product_date_idx
  ON investment_valuations(product_id, valuation_date DESC)
  WHERE status = 'published';

CREATE TABLE IF NOT EXISTS cash_movement_requests (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  idempotency_key UUID NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('deposit','withdrawal')),
  amount BIGINT NOT NULL CHECK (amount > 0 AND amount <= 1000000000000),
  currency CHAR(3) NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
  payment_method VARCHAR(60),
  reference_note VARCHAR(255),
  status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review','approved','rejected','cancelled','settled')),
  reviewed_by UUID REFERENCES app_users(id) ON DELETE RESTRICT,
  reviewed_at TIMESTAMPTZ,
  review_note VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cash_movement_user_idempotency_unique UNIQUE(user_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS cash_movement_user_idx
  ON cash_movement_requests(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ledger_accounts (
  id UUID PRIMARY KEY,
  owner_user_id UUID REFERENCES app_users(id) ON DELETE RESTRICT,
  code VARCHAR(80) NOT NULL,
  name VARCHAR(120) NOT NULL,
  account_type TEXT NOT NULL
    CHECK (account_type IN ('asset','liability','equity','income','expense')),
  currency CHAR(3) NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((is_system = TRUE AND owner_user_id IS NULL) OR (is_system = FALSE AND owner_user_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS ledger_system_account_code_unique
  ON ledger_accounts(code) WHERE owner_user_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ledger_user_account_code_unique
  ON ledger_accounts(owner_user_id,code) WHERE owner_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS ledger_journals (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES app_users(id) ON DELETE RESTRICT,
  reference VARCHAR(120) NOT NULL,
  source_type VARCHAR(60) NOT NULL,
  source_id UUID,
  idempotency_key UUID NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
  description VARCHAR(500) NOT NULL,
  recorded_by UUID REFERENCES app_users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS ledger_entries (
  id UUID PRIMARY KEY,
  journal_id UUID NOT NULL REFERENCES ledger_journals(id) ON DELETE RESTRICT,
  account_id UUID NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
  debit BIGINT NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit BIGINT NOT NULL DEFAULT 0 CHECK (credit >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);
CREATE INDEX IF NOT EXISTS ledger_entries_account_idx
  ON ledger_entries(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ledger_journals_user_idx
  ON ledger_journals(user_id, created_at DESC) WHERE user_id IS NOT NULL;

CREATE OR REPLACE FUNCTION post_ledger_journal(
  p_user_id UUID,
  p_reference VARCHAR,
  p_source_type VARCHAR,
  p_source_id UUID,
  p_idempotency_key UUID,
  p_description VARCHAR,
  p_recorded_by UUID,
  p_entries JSONB
) RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_journal_id UUID;
  v_entry JSONB;
  v_debits NUMERIC;
  v_credits NUMERIC;
  v_count INTEGER;
  v_account_id UUID;
  v_debit BIGINT;
  v_credit BIGINT;
  v_account_owner UUID;
BEGIN
  IF jsonb_typeof(p_entries) <> 'array' THEN
    RAISE EXCEPTION 'Ledger entries must be a JSON array';
  END IF;

  SELECT COUNT(*),
         COALESCE(SUM((item->>'debit')::NUMERIC),0),
         COALESCE(SUM((item->>'credit')::NUMERIC),0)
    INTO v_count, v_debits, v_credits
    FROM jsonb_array_elements(p_entries) AS items(item);

  IF v_count < 2 OR v_debits <= 0 OR v_debits <> v_credits THEN
    RAISE EXCEPTION 'Ledger journal must have at least two balanced entries';
  END IF;

  INSERT INTO ledger_journals (
    id,user_id,reference,source_type,source_id,idempotency_key,
    description,recorded_by
  )
  VALUES (
    gen_random_uuid(),p_user_id,p_reference,p_source_type,p_source_id,
    p_idempotency_key,p_description,p_recorded_by
  )
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING id INTO v_journal_id;

  IF v_journal_id IS NULL THEN
    SELECT id INTO v_journal_id
      FROM ledger_journals WHERE idempotency_key = p_idempotency_key;
    RETURN v_journal_id;
  END IF;

  FOR v_entry IN SELECT item FROM jsonb_array_elements(p_entries) AS items(item)
  LOOP
    v_account_id := (v_entry->>'account_id')::UUID;
    v_debit := COALESCE((v_entry->>'debit')::BIGINT,0);
    v_credit := COALESCE((v_entry->>'credit')::BIGINT,0);

    IF (v_debit > 0 AND v_credit <> 0)
       OR (v_credit > 0 AND v_debit <> 0)
       OR (v_debit = 0 AND v_credit = 0) THEN
      RAISE EXCEPTION 'Each ledger line must contain either a debit or a credit';
    END IF;

    SELECT owner_user_id INTO v_account_owner
      FROM ledger_accounts WHERE id = v_account_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Ledger account not found'; END IF;
    IF v_account_owner IS NOT NULL AND v_account_owner <> p_user_id THEN
      RAISE EXCEPTION 'Ledger account does not belong to this user';
    END IF;

    INSERT INTO ledger_entries(id,journal_id,account_id,debit,credit)
    VALUES (gen_random_uuid(),v_journal_id,v_account_id,v_debit,v_credit);
  END LOOP;

  RETURN v_journal_id;
END;
$$;

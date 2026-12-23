-- AMD Quantum withdrawal reservation and settlement ledger.
-- Apply after migrations 0001 through 0005 and before deploying the matching API code.
-- A withdrawal reserves available wallet funds immediately, releases on rejection,
-- and consumes the reserved liability only after Admin confirms transfer completion.

ALTER TABLE cash_movement_requests
  ADD COLUMN IF NOT EXISTS reserved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reservation_journal_id UUID REFERENCES ledger_journals(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS release_journal_id UUID REFERENCES ledger_journals(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS settlement_journal_id UUID REFERENCES ledger_journals(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS cash_movement_withdrawal_queue_idx
  ON cash_movement_requests(status, created_at DESC)
  WHERE direction = 'withdrawal';

-- This is safe because the live database audit found zero existing withdrawal requests.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname='cash_withdrawal_reservation_required'
      AND conrelid='cash_movement_requests'::regclass
  ) THEN
    ALTER TABLE cash_movement_requests
      ADD CONSTRAINT cash_withdrawal_reservation_required
      CHECK (direction <> 'withdrawal' OR reservation_journal_id IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname='cash_withdrawal_rejection_release_required'
      AND conrelid='cash_movement_requests'::regclass
  ) THEN
    ALTER TABLE cash_movement_requests
      ADD CONSTRAINT cash_withdrawal_rejection_release_required
      CHECK (direction <> 'withdrawal' OR status <> 'rejected' OR release_journal_id IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname='cash_withdrawal_settlement_journal_required'
      AND conrelid='cash_movement_requests'::regclass
  ) THEN
    ALTER TABLE cash_movement_requests
      ADD CONSTRAINT cash_withdrawal_settlement_journal_required
      CHECK (direction <> 'withdrawal' OR status <> 'settled' OR settlement_journal_id IS NOT NULL);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION create_withdrawal_request(
  p_request_id UUID,
  p_user_id UUID,
  p_idempotency_key UUID,
  p_amount BIGINT,
  p_destination_bank VARCHAR(80),
  p_destination_account_name VARCHAR(120),
  p_destination_account_number VARCHAR(80),
  p_reference_note VARCHAR(255)
) RETURNS TABLE(
  request_id UUID,
  request_status TEXT,
  duplicate BOOLEAN,
  available_balance BIGINT
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_existing cash_movement_requests%ROWTYPE;
  v_wallet_available UUID;
  v_wallet_reserved UUID;
  v_available BIGINT;
  v_reservation_journal UUID;
BEGIN
  IF p_request_id IS NULL OR p_user_id IS NULL OR p_idempotency_key IS NULL
     OR p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000000000 THEN
    RAISE EXCEPTION 'WITHDRAWAL_INVALID_REQUEST';
  END IF;

  IF length(trim(COALESCE(p_destination_bank,''))) NOT BETWEEN 2 AND 80
     OR length(trim(COALESCE(p_destination_account_name,''))) NOT BETWEEN 2 AND 120
     OR length(trim(COALESCE(p_destination_account_number,''))) NOT BETWEEN 4 AND 80
     OR length(COALESCE(p_reference_note,'')) > 255 THEN
    RAISE EXCEPTION 'WITHDRAWAL_INVALID_DESTINATION';
  END IF;

  -- Idempotent replay locks the request row first, matching Admin review order.
  -- Do not hold the wallet account lock while waiting for an existing request row.
  SELECT w.* INTO v_existing
  FROM cash_movement_requests w
  WHERE w.user_id = p_user_id
    AND w.idempotency_key = p_idempotency_key
    AND w.direction = 'withdrawal'
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing.amount <> p_amount
       OR v_existing.destination_bank IS DISTINCT FROM p_destination_bank
       OR v_existing.destination_account_name IS DISTINCT FROM p_destination_account_name
       OR v_existing.destination_account_number IS DISTINCT FROM p_destination_account_number THEN
      RAISE EXCEPTION 'WITHDRAWAL_IDEMPOTENCY_CONFLICT';
    END IF;

    SELECT id INTO v_wallet_available
    FROM ledger_accounts
    WHERE owner_user_id = p_user_id AND code = 'wallet_available'
    LIMIT 1;

    SELECT COALESCE(SUM(e.credit - e.debit),0)::BIGINT INTO v_available
    FROM ledger_entries e
    JOIN ledger_journals j ON j.id=e.journal_id AND j.status='posted'
    WHERE e.account_id=v_wallet_available;

    RETURN QUERY SELECT v_existing.id, v_existing.status, TRUE, v_available;
    RETURN;
  END IF;

  -- Serialize new withdrawal reservations on the user's available wallet.
  SELECT id INTO v_wallet_available
  FROM ledger_accounts
  WHERE owner_user_id = p_user_id AND code = 'wallet_available'
  FOR UPDATE;

  IF v_wallet_available IS NULL THEN
    RETURN QUERY SELECT NULL::UUID, 'insufficient_funds'::TEXT, FALSE, 0::BIGINT;
    RETURN;
  END IF;

  -- Recheck after acquiring the wallet lock. This is a plain read deliberately:
  -- it must not wait for an Admin-held request row while this function owns wallet lock.
  SELECT w.* INTO v_existing
  FROM cash_movement_requests w
  WHERE w.user_id = p_user_id
    AND w.idempotency_key = p_idempotency_key
    AND w.direction = 'withdrawal'
  LIMIT 1;

  IF FOUND THEN
    IF v_existing.amount <> p_amount
       OR v_existing.destination_bank IS DISTINCT FROM p_destination_bank
       OR v_existing.destination_account_name IS DISTINCT FROM p_destination_account_name
       OR v_existing.destination_account_number IS DISTINCT FROM p_destination_account_number THEN
      RAISE EXCEPTION 'WITHDRAWAL_IDEMPOTENCY_CONFLICT';
    END IF;

    SELECT COALESCE(SUM(e.credit - e.debit),0)::BIGINT INTO v_available
    FROM ledger_entries e
    JOIN ledger_journals j ON j.id=e.journal_id AND j.status='posted'
    WHERE e.account_id=v_wallet_available;

    RETURN QUERY SELECT v_existing.id, v_existing.status, TRUE, v_available;
    RETURN;
  END IF;

  SELECT COALESCE(SUM(e.credit - e.debit),0)::BIGINT INTO v_available
  FROM ledger_entries e
  JOIN ledger_journals j ON j.id=e.journal_id AND j.status='posted'
  WHERE e.account_id=v_wallet_available;

  IF v_available < p_amount THEN
    RETURN QUERY SELECT NULL::UUID, 'insufficient_funds'::TEXT, FALSE, v_available;
    RETURN;
  END IF;

  INSERT INTO ledger_accounts(
    id,owner_user_id,code,name,account_type,currency,is_system
  )
  VALUES(
    gen_random_uuid(),p_user_id,'wallet_reserved','Saldo penarikan dicadangkan',
    'liability','IDR',FALSE
  )
  ON CONFLICT (owner_user_id,code) WHERE owner_user_id IS NOT NULL DO NOTHING;

  SELECT id INTO v_wallet_reserved
  FROM ledger_accounts
  WHERE owner_user_id=p_user_id AND code='wallet_reserved'
  FOR UPDATE;

  IF v_wallet_reserved IS NULL THEN
    RAISE EXCEPTION 'WITHDRAWAL_RESERVE_ACCOUNT_SETUP_FAILED';
  END IF;

  v_reservation_journal := post_ledger_journal(
    p_user_id,
    'AMD-WITHDRAWAL-RESERVE-' || p_request_id::TEXT,
    'withdrawal_reservation',
    p_request_id,
    p_request_id,
    'Dana dicadangkan untuk permintaan penarikan',
    p_user_id,
    jsonb_build_array(
      jsonb_build_object('account_id',v_wallet_available::TEXT,'debit',p_amount::TEXT,'credit','0'),
      jsonb_build_object('account_id',v_wallet_reserved::TEXT,'debit','0','credit',p_amount::TEXT)
    )
  );

  INSERT INTO cash_movement_requests(
    id,user_id,idempotency_key,direction,amount,
    destination_bank,destination_account_name,destination_account_number,
    reference_note,status,reserved_at,reservation_journal_id
  )
  VALUES(
    p_request_id,p_user_id,p_idempotency_key,'withdrawal',p_amount,
    trim(p_destination_bank),trim(p_destination_account_name),trim(p_destination_account_number),
    NULLIF(trim(COALESCE(p_reference_note,'')),''),'pending_review',NOW(),v_reservation_journal
  );

  SELECT COALESCE(SUM(e.credit - e.debit),0)::BIGINT INTO v_available
  FROM ledger_entries e
  JOIN ledger_journals j ON j.id=e.journal_id AND j.status='posted'
  WHERE e.account_id=v_wallet_available;

  RETURN QUERY SELECT p_request_id,'pending_review'::TEXT,FALSE,v_available;
END;
$$;
CREATE OR REPLACE FUNCTION review_withdrawal_request(
  p_request_id UUID,
  p_admin_id UUID,
  p_action TEXT,
  p_note TEXT DEFAULT NULL,
  p_payout_reference VARCHAR(160) DEFAULT NULL
) RETURNS TABLE(
  request_id UUID,
  request_status TEXT,
  target_user_id UUID,
  duplicate BOOLEAN
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_request cash_movement_requests%ROWTYPE;
  v_wallet_available UUID;
  v_wallet_reserved UUID;
  v_payout_clearing UUID;
  v_reserved_balance BIGINT;
  v_journal_id UUID;
  v_note TEXT;
  v_reference TEXT;
BEGIN
  IF p_action NOT IN ('approve','reject','settle') THEN
    RAISE EXCEPTION 'WITHDRAWAL_ACTION_INVALID';
  END IF;
  IF length(COALESCE(p_note,'')) > 500 THEN
    RAISE EXCEPTION 'WITHDRAWAL_NOTE_TOO_LONG';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM app_users
    WHERE id=p_admin_id AND role='admin' AND is_active=TRUE
  ) THEN
    RAISE EXCEPTION 'WITHDRAWAL_ADMIN_NOT_AUTHORIZED';
  END IF;

  SELECT w.* INTO v_request
  FROM cash_movement_requests w
  WHERE w.id=p_request_id AND w.direction='withdrawal'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'WITHDRAWAL_REQUEST_NOT_FOUND';
  END IF;

  v_note := NULLIF(trim(COALESCE(p_note,'')),'');
  v_reference := NULLIF(trim(COALESCE(p_payout_reference,'')),'');

  -- Repeated Admin calls return the already completed state without another journal.
  IF p_action='approve' AND v_request.status='approved' THEN
    RETURN QUERY SELECT v_request.id,v_request.status,v_request.user_id,TRUE;
    RETURN;
  ELSIF p_action='reject' AND v_request.status='rejected' THEN
    RETURN QUERY SELECT v_request.id,v_request.status,v_request.user_id,TRUE;
    RETURN;
  ELSIF p_action='settle' AND v_request.status='settled' THEN
    IF v_request.settlement_reference IS DISTINCT FROM v_reference THEN
      RAISE EXCEPTION 'WITHDRAWAL_SETTLEMENT_REFERENCE_CONFLICT';
    END IF;
    RETURN QUERY SELECT v_request.id,v_request.status,v_request.user_id,TRUE;
    RETURN;
  END IF;

  IF p_action='approve' THEN
    IF v_request.status <> 'pending_review' OR v_request.reservation_journal_id IS NULL THEN
      RAISE EXCEPTION 'WITHDRAWAL_NOT_APPROVABLE';
    END IF;

    UPDATE cash_movement_requests
    SET status='approved',
        reviewed_by=p_admin_id,
        reviewed_at=NOW(),
        review_note=v_note,
        updated_at=NOW()
    WHERE id=p_request_id;

  ELSIF p_action='reject' THEN
    IF v_request.status <> 'pending_review' OR v_request.reservation_journal_id IS NULL THEN
      RAISE EXCEPTION 'WITHDRAWAL_NOT_REJECTABLE';
    END IF;

    SELECT id INTO v_wallet_reserved
    FROM ledger_accounts
    WHERE owner_user_id=v_request.user_id AND code='wallet_reserved'
    FOR UPDATE;

    SELECT id INTO v_wallet_available
    FROM ledger_accounts
    WHERE owner_user_id=v_request.user_id AND code='wallet_available'
    FOR UPDATE;

    IF v_wallet_reserved IS NULL OR v_wallet_available IS NULL THEN
      RAISE EXCEPTION 'WITHDRAWAL_WALLET_ACCOUNT_MISSING';
    END IF;

    SELECT COALESCE(SUM(e.credit-e.debit),0)::BIGINT INTO v_reserved_balance
    FROM ledger_entries e
    JOIN ledger_journals j ON j.id=e.journal_id AND j.status='posted'
    WHERE e.account_id=v_wallet_reserved;

    IF v_reserved_balance < v_request.amount THEN
      RAISE EXCEPTION 'WITHDRAWAL_RESERVED_FUNDS_MISSING';
    END IF;

    v_journal_id := post_ledger_journal(
      v_request.user_id,
      'AMD-WITHDRAWAL-RELEASE-' || p_request_id::TEXT,
      'withdrawal_release',
      p_request_id,
      md5('amd-withdrawal-release:' || p_request_id::TEXT)::UUID,
      'Dana penarikan dikembalikan ke saldo tersedia',
      p_admin_id,
      jsonb_build_array(
        jsonb_build_object('account_id',v_wallet_reserved::TEXT,'debit',v_request.amount::TEXT,'credit','0'),
        jsonb_build_object('account_id',v_wallet_available::TEXT,'debit','0','credit',v_request.amount::TEXT)
      )
    );

    UPDATE cash_movement_requests
    SET status='rejected',
        reviewed_by=p_admin_id,
        reviewed_at=NOW(),
        review_note=COALESCE(v_note,'Ditolak oleh admin'),
        release_journal_id=v_journal_id,
        updated_at=NOW()
    WHERE id=p_request_id;

  ELSIF p_action='settle' THEN
    IF v_request.status <> 'approved' OR v_request.reservation_journal_id IS NULL THEN
      RAISE EXCEPTION 'WITHDRAWAL_NOT_SETTLEABLE';
    END IF;
    IF v_reference IS NULL OR length(v_reference) < 3 OR length(v_reference) > 160 THEN
      RAISE EXCEPTION 'WITHDRAWAL_PAYOUT_REFERENCE_REQUIRED';
    END IF;

    SELECT id INTO v_wallet_reserved
    FROM ledger_accounts
    WHERE owner_user_id=v_request.user_id AND code='wallet_reserved'
    FOR UPDATE;

    IF v_wallet_reserved IS NULL THEN
      RAISE EXCEPTION 'WITHDRAWAL_RESERVE_ACCOUNT_MISSING';
    END IF;

    SELECT COALESCE(SUM(e.credit-e.debit),0)::BIGINT INTO v_reserved_balance
    FROM ledger_entries e
    JOIN ledger_journals j ON j.id=e.journal_id AND j.status='posted'
    WHERE e.account_id=v_wallet_reserved;

    IF v_reserved_balance < v_request.amount THEN
      RAISE EXCEPTION 'WITHDRAWAL_RESERVED_FUNDS_MISSING';
    END IF;

    INSERT INTO ledger_accounts(
      id,owner_user_id,code,name,account_type,currency,is_system
    )
    VALUES(
      gen_random_uuid(),NULL,'withdrawal_payout_clearing',
      'Payout withdrawal bank clearing','asset','IDR',TRUE
    )
    ON CONFLICT (code) WHERE owner_user_id IS NULL DO NOTHING;

    SELECT id INTO v_payout_clearing
    FROM ledger_accounts
    WHERE owner_user_id IS NULL AND code='withdrawal_payout_clearing'
    FOR UPDATE;

    IF v_payout_clearing IS NULL THEN
      RAISE EXCEPTION 'WITHDRAWAL_PAYOUT_ACCOUNT_SETUP_FAILED';
    END IF;

    v_journal_id := post_ledger_journal(
      v_request.user_id,
      'AMD-WITHDRAWAL-SETTLEMENT-' || p_request_id::TEXT,
      'withdrawal_settlement',
      p_request_id,
      md5('amd-withdrawal-settlement:' || p_request_id::TEXT)::UUID,
      'Penarikan ditandai selesai setelah transfer dilakukan Admin',
      p_admin_id,
      jsonb_build_array(
        jsonb_build_object('account_id',v_wallet_reserved::TEXT,'debit',v_request.amount::TEXT,'credit','0'),
        jsonb_build_object('account_id',v_payout_clearing::TEXT,'debit','0','credit',v_request.amount::TEXT)
      )
    );

    UPDATE cash_movement_requests
    SET status='settled',
        settlement_reference=v_reference,
        settled_at=NOW(),
        settlement_journal_id=v_journal_id,
        updated_at=NOW()
    WHERE id=p_request_id;
  END IF;

  INSERT INTO admin_audit_logs(id,admin_user_id,action,target_type,target_id,details)
  VALUES(
    gen_random_uuid(),p_admin_id,p_action || '_withdrawal','withdrawal',p_request_id,
    jsonb_build_object(
      'note',v_note,
      'payoutReference',v_reference,
      'amount',v_request.amount::TEXT
    )
  );

  RETURN QUERY
  SELECT w.id,w.status,w.user_id,FALSE
  FROM cash_movement_requests w
  WHERE w.id=p_request_id;
END;
$$;

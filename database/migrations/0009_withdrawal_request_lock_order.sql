-- Prevent deadlocks between retrying withdrawal requests and Admin review.
-- Lock order: existing request row first for replays; available wallet first only
-- after a replay is ruled out for genuinely new reservations.
-- Apply after migrations 0001 through 0008.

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


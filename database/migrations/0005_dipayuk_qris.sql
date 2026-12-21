-- Dipayuk QRIS checkout and atomic wallet credit settlement.
-- Payment callbacks only credit a real wallet after signature verification in the API route.

CREATE OR REPLACE FUNCTION process_dipayuk_invoice_paid(
  p_invoice_id VARCHAR(160),
  p_reference UUID,
  p_amount BIGINT,
  p_net BIGINT,
  p_fee BIGINT,
  p_payload JSONB,
  p_sandbox BOOLEAN DEFAULT FALSE
) RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_intent payment_intents%ROWTYPE;
  v_event_id UUID;
  v_clearing_account UUID;
  v_fee_account UUID;
  v_wallet_account UUID;
  v_clearing_debit BIGINT;
  v_fee_expense BIGINT;
  v_entries JSONB := '[]'::jsonb;
BEGIN
  IF p_invoice_id IS NULL OR length(trim(p_invoice_id)) = 0
     OR p_amount <= 0 OR p_net < 0 OR p_fee < 0 THEN
    RAISE EXCEPTION 'DIPAYUK_INVALID_PAYMENT_DATA';
  END IF;

  SELECT * INTO v_intent
  FROM payment_intents
  WHERE id = p_reference AND provider = 'dipayuk'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DIPAYUK_PAYMENT_INTENT_NOT_FOUND';
  END IF;

  IF v_intent.amount <> p_amount THEN
    RAISE EXCEPTION 'DIPAYUK_AMOUNT_MISMATCH';
  END IF;

  IF v_intent.provider_reference IS NOT NULL
     AND v_intent.provider_reference <> p_invoice_id THEN
    RAISE EXCEPTION 'DIPAYUK_INVOICE_REFERENCE_MISMATCH';
  END IF;

  INSERT INTO payment_gateway_events(
    id,provider,provider_event_id,payment_intent_id,event_type,payload
  )
  VALUES(
    gen_random_uuid(),'dipayuk',p_invoice_id || ':invoice.paid',
    v_intent.id,
    CASE WHEN p_sandbox THEN 'invoice.paid.sandbox' ELSE 'invoice.paid' END,
    COALESCE(p_payload,'{}'::jsonb)
  )
  ON CONFLICT(provider,provider_event_id) DO NOTHING
  RETURNING id INTO v_event_id;

  IF v_event_id IS NULL THEN
    RETURN 'duplicate';
  END IF;

  IF v_intent.status = 'paid' THEN
    UPDATE payment_gateway_events SET processed_at = NOW() WHERE id = v_event_id;
    RETURN 'duplicate';
  END IF;

  IF v_intent.status <> 'pending' THEN
    RAISE EXCEPTION 'DIPAYUK_PAYMENT_INTENT_NOT_PENDING';
  END IF;

  IF p_sandbox THEN
    UPDATE payment_intents
    SET status = 'failed',
        provider_reference = p_invoice_id,
        provider_payload = provider_payload || COALESCE(p_payload,'{}'::jsonb),
        updated_at = NOW()
    WHERE id = v_intent.id;

    UPDATE payment_gateway_events SET processed_at = NOW() WHERE id = v_event_id;
    RETURN 'sandbox_ignored';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM app_users
    WHERE id = v_intent.user_id AND is_active = TRUE
  ) THEN
    RAISE EXCEPTION 'DIPAYUK_USER_INACTIVE';
  END IF;

  -- The net amount plus merchant-borne fee must explain the requested deposit.
  IF p_net < p_amount AND p_net + p_fee <> p_amount THEN
    RAISE EXCEPTION 'DIPAYUK_NET_FEE_MISMATCH';
  END IF;

  INSERT INTO ledger_accounts(
    id,owner_user_id,code,name,account_type,currency,is_system
  )
  VALUES(
    gen_random_uuid(),NULL,'dipayuk_clearing','Dipayuk merchant clearing',
    'asset','IDR',TRUE
  )
  ON CONFLICT (code) WHERE owner_user_id IS NULL DO NOTHING;

  SELECT id INTO v_clearing_account
  FROM ledger_accounts
  WHERE owner_user_id IS NULL AND code = 'dipayuk_clearing'
  LIMIT 1;

  INSERT INTO ledger_accounts(
    id,owner_user_id,code,name,account_type,currency,is_system
  )
  VALUES(
    gen_random_uuid(),NULL,'dipayuk_gateway_fee','Dipayuk payment fees',
    'expense','IDR',TRUE
  )
  ON CONFLICT (code) WHERE owner_user_id IS NULL DO NOTHING;

  SELECT id INTO v_fee_account
  FROM ledger_accounts
  WHERE owner_user_id IS NULL AND code = 'dipayuk_gateway_fee'
  LIMIT 1;

  INSERT INTO ledger_accounts(
    id,owner_user_id,code,name,account_type,currency,is_system
  )
  VALUES(
    gen_random_uuid(),v_intent.user_id,'wallet_available','Saldo tersedia',
    'liability','IDR',FALSE
  )
  ON CONFLICT (owner_user_id,code) WHERE owner_user_id IS NOT NULL DO NOTHING;

  SELECT id INTO v_wallet_account
  FROM ledger_accounts
  WHERE owner_user_id = v_intent.user_id AND code = 'wallet_available'
  LIMIT 1;

  IF v_clearing_account IS NULL OR v_fee_account IS NULL OR v_wallet_account IS NULL THEN
    RAISE EXCEPTION 'DIPAYUK_LEDGER_ACCOUNT_SETUP_FAILED';
  END IF;

  v_clearing_debit := LEAST(p_net,p_amount);
  v_fee_expense := p_amount - v_clearing_debit;

  IF v_clearing_debit > 0 THEN
    v_entries := v_entries || jsonb_build_array(jsonb_build_object(
      'account_id',v_clearing_account::text,
      'debit',v_clearing_debit::text,'credit','0'
    ));
  END IF;

  IF v_fee_expense > 0 THEN
    v_entries := v_entries || jsonb_build_array(jsonb_build_object(
      'account_id',v_fee_account::text,
      'debit',v_fee_expense::text,'credit','0'
    ));
  END IF;

  v_entries := v_entries || jsonb_build_array(jsonb_build_object(
    'account_id',v_wallet_account::text,
    'debit','0','credit',p_amount::text
  ));

  PERFORM post_ledger_journal(
    v_intent.user_id,
    'DIPAYUK-' || p_invoice_id,
    'payment_gateway_deposit',
    v_intent.id,
    v_intent.id,
    'Deposit QRIS Dipayuk terkonfirmasi',
    NULL,
    v_entries
  );

  UPDATE payment_intents
  SET status = 'paid',
      provider_reference = p_invoice_id,
      paid_at = NOW(),
      provider_payload = provider_payload || COALESCE(p_payload,'{}'::jsonb),
      updated_at = NOW()
  WHERE id = v_intent.id;

  UPDATE payment_gateway_events SET processed_at = NOW() WHERE id = v_event_id;
  RETURN 'processed';
END;
$$;

CREATE INDEX IF NOT EXISTS payment_intents_provider_status_created_idx
  ON payment_intents(provider,status,created_at DESC);

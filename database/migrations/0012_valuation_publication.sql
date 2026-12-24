-- Admin-controlled publication of official AMD Quantum valuations.
-- Publishing an approved valuation is the only action that opens a draft offer.
CREATE OR REPLACE FUNCTION publish_investment_valuation(
  p_product_id UUID,
  p_admin_id UUID,
  p_valuation_date DATE,
  p_nav_per_unit NUMERIC,
  p_total_asset_value BIGINT,
  p_methodology VARCHAR,
  p_source_reference VARCHAR
) RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_role TEXT;
  v_product_code TEXT;
  v_product_status TEXT;
  v_valuation_id UUID := gen_random_uuid();
BEGIN
  IF p_nav_per_unit IS NULL OR p_nav_per_unit <= 0 THEN
    RAISE EXCEPTION 'VALUATION_NAV_INVALID';
  END IF;
  IF p_total_asset_value IS NULL OR p_total_asset_value < 0 THEN
    RAISE EXCEPTION 'VALUATION_ASSET_VALUE_INVALID';
  END IF;
  IF p_valuation_date IS NULL OR p_valuation_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'VALUATION_DATE_INVALID';
  END IF;
  IF p_methodology IS NULL OR LENGTH(BTRIM(p_methodology)) < 12 THEN
    RAISE EXCEPTION 'VALUATION_METHODOLOGY_REQUIRED';
  END IF;

  SELECT role INTO v_role
  FROM app_users
  WHERE id = p_admin_id AND is_active = TRUE
  FOR UPDATE;
  IF NOT FOUND OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'VALUATION_ADMIN_NOT_AUTHORIZED';
  END IF;

  SELECT code, status INTO v_product_code, v_product_status
  FROM investment_products
  WHERE id = p_product_id
    AND code IN ('QUANTUM_BASIC', 'QUANTUM_PRO', 'QUANTUM_VIP')
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'VALUATION_PRODUCT_NOT_FOUND';
  END IF;
  IF v_product_status NOT IN ('draft', 'open') THEN
    RAISE EXCEPTION 'VALUATION_PRODUCT_NOT_PUBLISHABLE';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM investment_valuations
    WHERE product_id = p_product_id
      AND valuation_date = p_valuation_date
  ) THEN
    RAISE EXCEPTION 'VALUATION_DATE_EXISTS';
  END IF;

  INSERT INTO investment_valuations (
    id, product_id, valuation_date, nav_per_unit, total_asset_value,
    currency, methodology, source_reference, status, approved_by, published_at
  ) VALUES (
    v_valuation_id, p_product_id, p_valuation_date, p_nav_per_unit,
    p_total_asset_value, 'IDR', BTRIM(p_methodology),
    NULLIF(BTRIM(p_source_reference), ''), 'published', p_admin_id, NOW()
  );

  UPDATE investment_valuations
  SET status = 'superseded'
  WHERE product_id = p_product_id
    AND status = 'published'
    AND id <> v_valuation_id;

  UPDATE investment_products
  SET
    catalog_visible = TRUE,
    status = CASE WHEN status = 'draft' THEN 'open' ELSE status END,
    opens_at = CASE WHEN status = 'draft' THEN COALESCE(opens_at, NOW()) ELSE opens_at END,
    updated_at = NOW()
  WHERE id = p_product_id;

  INSERT INTO admin_audit_logs (
    id, admin_user_id, action, target_type, target_id, details
  ) VALUES (
    gen_random_uuid(), p_admin_id, 'publish_valuation',
    'investment_product', p_product_id,
    jsonb_build_object(
      'productCode', v_product_code,
      'valuationId', v_valuation_id,
      'valuationDate', p_valuation_date,
      'navPerUnit', p_nav_per_unit,
      'totalAssetValue', p_total_asset_value,
      'sourceReference', NULLIF(BTRIM(p_source_reference), '')
    )
  );

  RETURN v_valuation_id;
END;
$$;

REVOKE ALL ON FUNCTION publish_investment_valuation(
  UUID, UUID, DATE, NUMERIC, BIGINT, VARCHAR, VARCHAR
) FROM PUBLIC;

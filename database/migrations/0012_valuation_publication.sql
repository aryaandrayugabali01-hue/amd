-- Admin-controlled publication of official AMD Quantum valuations.
-- Publishing an approved valuation is the only action that opens a draft offer.
-- One SQL statement keeps valuation, product activation, supersession and audit atomic.
CREATE OR REPLACE FUNCTION publish_investment_valuation(
  p_product_id UUID,
  p_admin_id UUID,
  p_valuation_date DATE,
  p_nav_per_unit NUMERIC,
  p_total_asset_value BIGINT,
  p_methodology VARCHAR,
  p_source_reference VARCHAR
) RETURNS UUID
LANGUAGE SQL
AS $function$
  WITH admin_authorized AS MATERIALIZED (
    SELECT id
    FROM app_users
    WHERE id = p_admin_id AND role = 'admin' AND is_active = TRUE
    FOR UPDATE
  ),
  target_product AS MATERIALIZED (
    SELECT p.id, p.code, p.status
    FROM investment_products p
    WHERE p.id = p_product_id
      AND p.code IN ('QUANTUM_BASIC', 'QUANTUM_PRO', 'QUANTUM_VIP')
      AND p.status IN ('draft', 'open')
      AND EXISTS (SELECT 1 FROM admin_authorized)
    FOR UPDATE
  ),
  new_valuation AS (
    INSERT INTO investment_valuations (
      id, product_id, valuation_date, nav_per_unit, total_asset_value,
      currency, methodology, source_reference, status, approved_by, published_at
    )
    SELECT
      gen_random_uuid(), target_product.id, p_valuation_date, p_nav_per_unit,
      p_total_asset_value, 'IDR', BTRIM(p_methodology),
      NULLIF(BTRIM(p_source_reference), ''), 'published', p_admin_id, NOW()
    FROM target_product
    WHERE NOT EXISTS (
      SELECT 1 FROM investment_valuations existing
      WHERE existing.product_id = target_product.id
        AND existing.valuation_date = p_valuation_date
    )
    ON CONFLICT (product_id, valuation_date) DO NOTHING
    RETURNING id, product_id
  ),
  superseded_valuations AS (
    UPDATE investment_valuations previous
    SET status = 'superseded'
    FROM new_valuation published
    WHERE previous.product_id = published.product_id
      AND previous.status = 'published'
      AND previous.id <> published.id
    RETURNING previous.id
  ),
  opened_product AS (
    UPDATE investment_products p
    SET
      catalog_visible = TRUE,
      status = CASE WHEN p.status = 'draft' THEN 'open' ELSE p.status END,
      opens_at = CASE WHEN p.status = 'draft' THEN COALESCE(p.opens_at, NOW()) ELSE p.opens_at END,
      updated_at = NOW()
    FROM new_valuation published
    WHERE p.id = published.product_id
    RETURNING p.id
  ),
  audit_record AS (
    INSERT INTO admin_audit_logs (
      id, admin_user_id, action, target_type, target_id, details
    )
    SELECT
      gen_random_uuid(), p_admin_id, 'publish_valuation',
      'investment_product', published.product_id,
      jsonb_build_object(
        'valuationId', published.id,
        'valuationDate', p_valuation_date,
        'navPerUnit', p_nav_per_unit,
        'totalAssetValue', p_total_asset_value,
        'sourceReference', NULLIF(BTRIM(p_source_reference), '')
      )
    FROM new_valuation published
    RETURNING id
  )
  SELECT id FROM new_valuation
$function$;
REVOKE ALL ON FUNCTION publish_investment_valuation(
  UUID, UUID, DATE, NUMERIC, BIGINT, VARCHAR, VARCHAR
) FROM PUBLIC;

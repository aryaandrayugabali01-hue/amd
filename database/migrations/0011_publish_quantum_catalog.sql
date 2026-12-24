-- Publish the three approved AMD Quantum catalogue products.
-- Publication visibility is separate from opening an investment offer.
-- Keep status='draft' until an approved official valuation and funding flow exist.
UPDATE investment_products
SET
  catalog_visible = TRUE,
  asset_class = 'Produk investasi AMD Quantum',
  risk_disclosure = 'Produk telah diterbitkan pada katalog AMD Quantum. Nilai investasi dapat naik atau turun dan modal tidak dijamin. Pelajari dokumen penawaran, biaya, likuiditas, metode valuasi, dan profil risiko sebelum bertransaksi.',
  updated_at = NOW()
WHERE code IN ('QUANTUM_BASIC', 'QUANTUM_PRO', 'QUANTUM_VIP');
